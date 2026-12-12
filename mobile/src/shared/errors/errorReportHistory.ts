import * as SecureStore from 'expo-secure-store';
import type { ErrorReport } from './errorReport';

/**
 * "Lịch sử báo lỗi": what this phone reported and how the team answered. The phone keeps a short note of each report
 * (no token, email, vote or room code) and asks the server for the status of exactly those reports by their
 * `clientReportId`, a random id only this phone and the server know. Reports are kept 30 days, like on the server.
 */
/** `unsent`: the phone gave up on it (the waiting list was full, or the server refused it); it will not arrive on its own. */
export type ReportStatus = 'queued' | 'unsent' | 'new' | 'seen' | 'fixed' | 'ignored';

export type ReportHistoryItem = {
  clientReportId: string;
  /** Set once the server stored the report; a report still waiting for a connection has none. */
  reportCode?: string;
  errorCode: string;
  screen: string;
  note?: string;
  createdAt: string;
  status: ReportStatus;
  reply?: string;
  statusUpdatedAt?: string;
};

/** The list of ids; each report is kept under its own key, because SecureStore documents 2048 bytes per value on iOS. */
const HISTORY_KEY = 'gcd.error_reports.history.v2';
const VALUE_LIMIT = 2000;
const HISTORY_LIMIT = 5;
const NOTE_LIMIT = 120;
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 10_000;
const SERVER_STATUSES: readonly ReportStatus[] = ['new', 'seen', 'fixed', 'ignored'];

const isItem = (value: unknown): value is ReportHistoryItem => {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.clientReportId === 'string' && typeof item.errorCode === 'string' && typeof item.screen === 'string'
    && typeof item.createdAt === 'string' && (item.status === 'queued' || item.status === 'unsent' || SERVER_STATUSES.includes(item.status as ReportStatus));
};

const itemKey = (clientReportId: string) => `${HISTORY_KEY}.${clientReportId}`;
const byteLength = (value: string) => encodeURIComponent(value).replace(/%[0-9A-F]{2}/g, 'x').length;

/** The stored copy of one report: a long team reply is cut to fit (the server sends the whole one on every refresh). */
function serialise(item: ReportHistoryItem): string {
  let raw = JSON.stringify(item);
  let reply = [...item.reply ?? ''];
  while (byteLength(raw) > VALUE_LIMIT && reply.length) {
    reply = reply.slice(0, Math.floor(reply.length * 0.8));
    raw = JSON.stringify({ ...item, reply: `${reply.join('')}…` });
  }
  return raw;
}

async function storedIds(): Promise<string[]> {
  const value: unknown = JSON.parse(await SecureStore.getItemAsync(HISTORY_KEY) ?? '[]');
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

async function load(now = Date.now()): Promise<ReportHistoryItem[]> {
  try {
    const values = await Promise.all((await storedIds()).map(async id => {
      try {
        return JSON.parse(await SecureStore.getItemAsync(itemKey(id)) ?? 'null') as unknown;
      } catch {
        return null;
      }
    }));
    return values.filter(isItem).filter(item => now - Date.parse(item.createdAt) < RETENTION_MS);
  } catch {
    return [];
  }
}

/** Every change reads the whole list and writes it back, so changes wait for each other instead of overwriting one another. */
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = turn.then(work, work);
  turn = result.catch(() => undefined);
  return result;
}

async function save(items: ReportHistoryItem[]): Promise<void> {
  try {
    const kept = [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, HISTORY_LIMIT);
    const before = await storedIds().catch((): string[] => []);
    // One failed write loses at most that entry: the others and the list are still saved.
    const ids: string[] = [];
    for (const item of kept) {
      const id = item.clientReportId;
      try {
        await SecureStore.setItemAsync(itemKey(id), serialise(item));
        ids.push(id);
      } catch {
        if (before.includes(id)) ids.push(id); // the older copy is still there
      }
    }
    const dropped = before.filter(id => !kept.some(item => item.clientReportId === id));
    if (ids.length) await SecureStore.setItemAsync(HISTORY_KEY, JSON.stringify(ids));
    else await SecureStore.deleteItemAsync(HISTORY_KEY);
    for (const id of dropped) await SecureStore.deleteItemAsync(itemKey(id));
  } catch { /* A lost history entry must never break reporting. */ }
}

/** Remembers a report that was just sent (with its code) or queued (without one). */
export function recordReportHistory(report: Pick<ErrorReport, 'clientReportId' | 'errorCode' | 'screen' | 'note' | 'occurredAt'>, reportCode?: string): Promise<void> {
  return inTurn(() => record(report, reportCode));
}

async function record(report: Pick<ErrorReport, 'clientReportId' | 'errorCode' | 'screen' | 'note' | 'occurredAt'>, reportCode?: string): Promise<void> {
  const items = (await load()).filter(item => item.clientReportId !== report.clientReportId);
  const note = report.note ? [...report.note].slice(0, NOTE_LIMIT).join('') : undefined;
  items.push({
    clientReportId: report.clientReportId, errorCode: report.errorCode, screen: report.screen,
    ...(note ? { note } : {}), createdAt: report.occurredAt, status: reportCode ? 'new' : 'queued',
    ...(reportCode ? { reportCode } : {}),
  });
  await save(items);
}

/** A queued report reached the server later on. */
export function markReportSent(clientReportId: string, reportCode: string): Promise<void> {
  return inTurn(async () => {
    const items = await load();
    const found = items.find(item => item.clientReportId === clientReportId);
    if (!found) return;
    found.reportCode = reportCode;
    if (found.status === 'queued' || found.status === 'unsent') found.status = 'new';
    await save(items);
  });
}

/** Reports the phone stopped trying to send: the history says so instead of promising they will arrive. */
export function markReportsUnsent(clientReportIds: readonly string[]): Promise<void> {
  if (!clientReportIds.length) return Promise.resolve();
  return inTurn(async () => {
    const items = await load();
    let changed = false;
    for (const item of items) {
      if (item.status === 'queued' && clientReportIds.includes(item.clientReportId)) { item.status = 'unsent'; changed = true; }
    }
    if (changed) await save(items);
  });
}

/** What the phone knows without asking the server, newest first. */
export async function loadReportHistory(): Promise<ReportHistoryItem[]> {
  return (await load()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

type RemoteReport = { clientReportId: string; reportCode: string; status: ReportStatus; reply?: string; statusUpdatedAt?: string };

async function fetchStatuses(ids: string[], fetcher: typeof fetch): Promise<RemoteReport[] | undefined> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !ids.length) return undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(`${url.replace(/\/$/, '')}/rest/v1/rpc/error_report_status`, {
      method: 'POST',
      headers: { apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ client_report_ids: ids }),
      signal: controller.signal,
    });
    if (!response.ok) return undefined;
    const body = await response.json() as { ok?: unknown; reports?: unknown };
    if (body?.ok !== true || !Array.isArray(body.reports)) return undefined;
    const reports: RemoteReport[] = [];
    for (const entry of body.reports as Record<string, unknown>[]) {
      if (typeof entry?.clientReportId !== 'string' || typeof entry.reportCode !== 'string'
        || !SERVER_STATUSES.includes(entry.status as ReportStatus)) continue;
      reports.push({
        clientReportId: entry.clientReportId, reportCode: entry.reportCode, status: entry.status as ReportStatus,
        ...(typeof entry.reply === 'string' && entry.reply ? { reply: entry.reply } : {}),
        ...(typeof entry.statusUpdatedAt === 'string' ? { statusUpdatedAt: entry.statusUpdatedAt } : {}),
      });
    }
    return reports;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Asks the server how each report is doing and keeps the answer on the phone. Without a connection the last known
 * status is shown and `offline` is true, so the screen can say so.
 */
export async function refreshReportHistory(fetcher: typeof fetch = fetch): Promise<{ items: ReportHistoryItem[]; offline: boolean }> {
  const items = await loadReportHistory();
  if (!items.length) return { items, offline: false };
  const remote = await fetchStatuses(items.map(item => item.clientReportId), fetcher);
  if (!remote) return { items, offline: true };
  const byId = new Map(remote.map(report => [report.clientReportId, report]));
  const merged = await inTurn(async () => {
    // Read again inside the turn: something may have been sent or dropped while the server was answering.
    const current = await load();
    const next = current.map(item => {
      const report = byId.get(item.clientReportId);
      if (!report) return item;
      return { ...item, reportCode: report.reportCode, status: report.status, reply: report.reply, statusUpdatedAt: report.statusUpdatedAt };
    });
    await save(next);
    return next; // with the whole replies; only the copy on the phone is cut
  });
  return { items: merged.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), offline: false };
}
