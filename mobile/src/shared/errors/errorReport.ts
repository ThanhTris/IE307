import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { ErrorCode } from '../../data/api/contracts';
import { markReportSent, markReportsUnsent, recordReportHistory } from './errorReportHistory';

/** Same address as the public support page (GM-50). */
export const SUPPORT_EMAIL = 'uit.gicungduoc@gmail.com';

const QUEUE_KEY = 'gcd.error_reports.queue.v1';
const INSTALL_KEY = 'gcd.error_reports.install.v1';
const QUEUE_LIMIT = 3;
const TIMEOUT_MS = 10_000;

/**
 * The only fields that ever leave the phone (ADR-030). No token, email, password, code, vote, room code, location or
 * server response: callers cannot add fields, and the server rejects unknown keys.
 */
export type ErrorReport = {
  clientReportId: string;
  installId: string;
  errorCode: ReportCode;
  httpStatus?: number;
  screen: string;
  action?: string;
  requestId?: string;
  appVersion: string;
  platform: 'android' | 'ios' | 'web';
  osVersion?: string;
  occurredAt: string;
  note?: string;
  urgent: boolean;
};

/** Codes the person creates themselves, where the note is the report: general feedback, or a report about someone. */
export type ReportCode = ErrorCode | 'USER_FEEDBACK' | 'USER_REPORT';

export type ReportContext = {
  errorCode: ReportCode;
  httpStatus?: number;
  /** Stable screen id such as `guest_entry`; never user text. */
  screen: string;
  action?: string;
  requestId?: string;
  occurredAt?: string;
};

/** Extracts a valid HTTP status code (100..599) from an ApiError details bag when present. */
export function httpStatusOf(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const details = (error as { details?: unknown }).details;
  if (!details || typeof details !== 'object') return undefined;
  const status = (details as { httpStatus?: unknown }).httpStatus;
  return typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined;
}

export type SendResult =
  | { status: 'sent'; reportCode: string }
  | { status: 'queued' }
  | { status: 'rejected'; reason: 'RATE_LIMITED' | 'INVALID_INPUT' };

/** Random id in UUID v4 shape. Identifies a report or an install, not a person; not used for security. */
function randomId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : (value % 4) + 8).toString(16);
  });
}

const safeText = (value: string | undefined, pattern: RegExp) => (value && pattern.test(value) ? value : undefined);

async function installId(): Promise<string> {
  try {
    const saved = await SecureStore.getItemAsync(INSTALL_KEY);
    if (saved) return saved;
    const created = randomId();
    await SecureStore.setItemAsync(INSTALL_KEY, created);
    return created;
  } catch {
    return randomId();
  }
}

export async function buildErrorReport(context: ReportContext, note = '', urgent = false): Promise<ErrorReport> {
  const appVersion = safeText(Constants.expoConfig?.version, /^[A-Za-z0-9._+-]{1,32}$/) ?? 'unknown';
  const osVersion = safeText(String(Platform.Version ?? '').slice(0, 40), /^[A-Za-z0-9._ ()-]{1,40}$/);
  const requestId = safeText(context.requestId, /^[A-Za-z0-9._:-]{1,100}$/);
  const httpStatus = typeof context.httpStatus === 'number' && Number.isInteger(context.httpStatus)
    && context.httpStatus >= 100 && context.httpStatus <= 599 ? context.httpStatus : undefined;
  const text = [...note.trim()].slice(0, 500).join('');
  return {
    clientReportId: randomId(),
    installId: await installId(),
    errorCode: context.errorCode,
    ...(httpStatus !== undefined ? { httpStatus } : {}),
    screen: context.screen,
    ...(context.action ? { action: context.action } : {}),
    ...(requestId ? { requestId } : {}),
    appVersion,
    platform: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'web' ? 'web' : 'android',
    ...(osVersion ? { osVersion } : {}),
    occurredAt: context.occurredAt ?? new Date().toISOString(),
    ...(text ? { note: text } : {}),
    urgent,
  };
}

/** One request without any session token, so reporting still works when sign-in is the thing that failed. */
async function post(report: ErrorReport, fetcher: typeof fetch): Promise<SendResult> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { status: 'queued' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(`${url.replace(/\/$/, '')}/rest/v1/rpc/report_app_error`, {
      method: 'POST',
      headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ payload: report }),
      signal: controller.signal,
    });
    if (!response.ok) return { status: 'queued' };
    const body = await response.json() as { ok?: unknown; reportCode?: unknown; messageKey?: unknown };
    if (body?.ok === true && typeof body.reportCode === 'string') return { status: 'sent', reportCode: body.reportCode };
    if (body?.ok === false) return { status: 'rejected', reason: body.messageKey === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'INVALID_INPUT' };
    return { status: 'queued' };
  } catch {
    return { status: 'queued' };
  } finally {
    clearTimeout(timer);
  }
}

async function readQueue(): Promise<ErrorReport[]> {
  try {
    const value: unknown = JSON.parse(await SecureStore.getItemAsync(QUEUE_KEY) ?? '[]');
    return Array.isArray(value) ? value as ErrorReport[] : [];
  } catch {
    return [];
  }
}

async function writeQueue(reports: ErrorReport[]): Promise<void> {
  const kept = reports.slice(-QUEUE_LIMIT);
  try {
    if (kept.length) await SecureStore.setItemAsync(QUEUE_KEY, JSON.stringify(kept));
    else await SecureStore.deleteItemAsync(QUEUE_KEY);
  } catch { /* Losing a queued report must never break the app. */ }
  // The oldest ones fell off the end of the waiting list: "Lịch sử báo lỗi" must not keep promising to send them.
  await markReportsUnsent(reports.slice(0, reports.length - kept.length).map(report => report.clientReportId));
}

/** Changes to the waiting list run one after another, each on the list as it is then, so none overwrites another. */
let queueTurn: Promise<unknown> = Promise.resolve();
function changeQueue(change: (queue: ErrorReport[]) => ErrorReport[]): Promise<void> {
  const result = queueTurn.then(async () => writeQueue(change(await readQueue())));
  queueTurn = result.catch(() => undefined);
  return result;
}

/** Sends now; if the server cannot be reached the report waits on the phone. */
export async function sendErrorReport(report: ErrorReport, fetcher: typeof fetch = fetch): Promise<SendResult> {
  const result = await post(report, fetcher);
  // Kept for "Lịch sử báo lỗi": sent reports with their code, queued ones until they reach the server.
  if (result.status !== 'rejected') await recordReportHistory(report, result.status === 'sent' ? result.reportCode : undefined);
  if (result.status === 'queued') {
    await changeQueue(queue => [...queue.filter(item => item.clientReportId !== report.clientReportId), report]);
  }
  return result;
}

/** Retries waiting reports, oldest first. The server stores each `clientReportId` once. */
export async function flushErrorReports(fetcher: typeof fetch = fetch): Promise<number> {
  const queue = await readQueue();
  if (!queue.length) return 0;
  const handled = new Set<string>();
  let sent = 0;
  for (const report of queue) {
    const result = await post(report, fetcher);
    if (result.status === 'sent') { sent++; handled.add(report.clientReportId); await markReportSent(report.clientReportId, result.reportCode); }
    else if (result.status === 'rejected') { handled.add(report.clientReportId); await markReportsUnsent([report.clientReportId]); }
  }
  // Only what was dealt with leaves the list: a report filed while this was running stays.
  if (handled.size) await changeQueue(current => current.filter(item => !handled.has(item.clientReportId)));
  return sent;
}

/** Pre-filled email for urgent problems. The person sees and can edit everything before sending. */
export function supportMailUrl(report: ErrorReport, reportCode?: string): string {
  const lines = [
    'Mô tả sự cố (bạn viết thêm ở đây):',
    report.note ?? '',
    '',
    '--- Thông tin kỹ thuật ---',
    ...(reportCode ? [`Mã báo lỗi: ${reportCode}`] : []),
    `Mã lỗi: ${report.errorCode}`,
    `Màn: ${report.screen}${report.action ? ` / ${report.action}` : ''}`,
    `Thời điểm: ${report.occurredAt}`,
    `Phiên bản: ${report.appVersion} (${report.platform} ${report.osVersion ?? ''})`,
  ];
  const suffix = reportCode ? `: ${reportCode}` : '';
  const subject = report.errorCode === 'USER_FEEDBACK' ? `[Gì Cũng Được] Cần trợ giúp${suffix}`
    : report.errorCode === 'USER_REPORT' ? `[Gì Cũng Được] Báo cáo người dùng${suffix}`
    : `[Gì Cũng Được] Lỗi cần xử lý gấp: ${reportCode ?? report.errorCode}`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
}

/** Short text for the clipboard, for people who contact support another way. */
export function reportSummary(report: ErrorReport, reportCode?: string): string {
  return [reportCode, report.errorCode, report.screen, report.occurredAt, report.appVersion].filter(Boolean).join(' · ');
}
