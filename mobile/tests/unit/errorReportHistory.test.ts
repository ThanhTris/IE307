import * as SecureStore from 'expo-secure-store';
import { buildErrorReport, flushErrorReports, sendErrorReport } from '../../src/shared/errors/errorReport';
import { loadReportHistory, markReportSent, recordReportHistory, refreshReportHistory } from '../../src/shared/errors/errorReportHistory';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => { store.set(key, value); }),
    deleteItemAsync: jest.fn(async (key: string) => { store.delete(key); }),
    store,
  };
});
const store = (SecureStore as unknown as { store: Map<string, string> }).store;
const fetchOf = (body: unknown, ok = true) => jest.fn(async () => ({ ok, json: async () => body })) as unknown as typeof fetch;
const offline = jest.fn(async () => { throw new TypeError('Network request failed'); }) as unknown as typeof fetch;
const context = { errorCode: 'UNKNOWN_ERROR' as const, screen: 'room/vote', action: 'submit_ballot' };

beforeEach(() => {
  store.clear();
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'public-key';
});

describe('report history on the phone', () => {
  it('keeps a sent report with its code and a queued one without', async () => {
    const sent = await buildErrorReport(context, 'không chọn món được');
    await sendErrorReport(sent, fetchOf({ ok: true, reportCode: 'GCD-AAAAAAAAAA' }));
    const waiting = await buildErrorReport(context, 'lần hai');
    await sendErrorReport(waiting, offline);
    const items = await loadReportHistory();
    expect(items).toHaveLength(2);
    expect(items.find(item => item.clientReportId === sent.clientReportId)).toMatchObject({ reportCode: 'GCD-AAAAAAAAAA', status: 'new', note: 'không chọn món được' });
    const queued = items.find(item => item.clientReportId === waiting.clientReportId)!;
    expect(queued.status).toBe('queued');
    expect(queued.reportCode).toBeUndefined();
  });

  it('gives a queued report its code once the retry reaches the server', async () => {
    const waiting = await buildErrorReport(context, 'x');
    await sendErrorReport(waiting, offline);
    await flushErrorReports(fetchOf({ ok: true, reportCode: 'GCD-BBBBBBBBBB' }));
    expect((await loadReportHistory())[0]).toMatchObject({ reportCode: 'GCD-BBBBBBBBBB', status: 'new' });
  });

  it('does not remember a report the server refused', async () => {
    await sendErrorReport(await buildErrorReport(context, 'x'), fetchOf({ ok: false, messageKey: 'RATE_LIMITED' }));
    expect(await loadReportHistory()).toEqual([]);
  });

  it('stores only what the history screen shows: a short note, no ids of the person, no token', async () => {
    const report = await buildErrorReport(context, 'a'.repeat(400));
    await recordReportHistory(report, 'GCD-CCCCCCCCCC');
    const item = JSON.parse(store.get(`gcd.error_reports.history.v2.${report.clientReportId}`)!) as Record<string, unknown>;
    expect(Object.keys(item!).sort()).toEqual(['clientReportId', 'createdAt', 'errorCode', 'note', 'reportCode', 'screen', 'status']);
    expect((item!.note as string).length).toBe(120);
  });

  it('keeps the newest 5 and drops anything older than 30 days', async () => {
    const day = 24 * 60 * 60 * 1000;
    for (let index = 0; index < 7; index += 1) {
      await recordReportHistory({ clientReportId: `id-${index}`, errorCode: 'NETWORK_ERROR', screen: 's', occurredAt: new Date(Date.now() - index * 1000).toISOString() }, `GCD-${index}`);
    }
    expect(await loadReportHistory()).toHaveLength(5);
    await recordReportHistory({ clientReportId: 'old', errorCode: 'NETWORK_ERROR', screen: 's', occurredAt: new Date(Date.now() - 31 * day).toISOString() }, 'GCD-OLD');
    expect((await loadReportHistory()).some(item => item.clientReportId === 'old')).toBe(false);
  });
});

describe('fitting in SecureStore', () => {
  it('cuts a long team reply in the stored copy only, and keeps every value under 2048 bytes', async () => {
    const report = await buildErrorReport(context, 'ữ'.repeat(120));
    await recordReportHistory(report, 'GCD-AAAAAAAAAA');
    const reply = 'Đã sửa lỗi này rồi ạ. '.repeat(30).slice(0, 500);
    const result = await refreshReportHistory(fetchOf({ ok: true, reports: [{ clientReportId: report.clientReportId, reportCode: 'GCD-AAAAAAAAAA', status: 'fixed', reply: 'ữ'.repeat(500) + reply }] }));
    expect(result.items[0]!.reply!.length).toBeGreaterThan(500);
    for (const value of store.values()) expect(Buffer.byteLength(value)).toBeLessThanOrEqual(2048);
    expect((await loadReportHistory())[0]).toMatchObject({ status: 'fixed' });
  });

  it('removes the entry of a report that falls off the list', async () => {
    for (let index = 0; index < 6; index += 1) {
      await recordReportHistory({ clientReportId: `id-${index}`, errorCode: 'NETWORK_ERROR', screen: 's', occurredAt: new Date(Date.now() - index * 1000).toISOString() }, `GCD-${index}`);
    }
    expect(store.has('gcd.error_reports.history.v2.id-5')).toBe(false);
    expect(store.has('gcd.error_reports.history.v2.id-0')).toBe(true);
  });
});

describe('a report filed while the waiting list is being retried', () => {
  it('stays in the list', async () => {
    const first = await buildErrorReport(context, 'a'), second = await buildErrorReport(context, 'b');
    await sendErrorReport(first, offline);
    const during = jest.fn(async () => {
      await sendErrorReport(second, offline);
      return { ok: true, json: async () => ({ ok: true, reportCode: 'GCD-AAAAAAAAAA' }) };
    }) as unknown as typeof fetch;
    await flushErrorReports(during);
    const queue = JSON.parse(store.get('gcd.error_reports.queue.v1')!) as { clientReportId: string }[];
    expect(queue.map(item => item.clientReportId)).toEqual([second.clientReportId]);
  });
});

describe('reports the phone gives up on', () => {
  it('marks the oldest as not sent when the waiting list is full', async () => {
    const ids: string[] = [];
    for (let index = 0; index < 4; index += 1) {
      const report = await buildErrorReport(context, `lần ${index}`);
      ids.push(report.clientReportId);
      await sendErrorReport(report, offline);
    }
    const items = await loadReportHistory();
    expect(items.find(item => item.clientReportId === ids[0])!.status).toBe('unsent');
    expect(items.filter(item => item.status === 'queued')).toHaveLength(3);
  });

  it('marks a waiting report as not sent when the server refuses it on the retry', async () => {
    const report = await buildErrorReport(context, 'x');
    await sendErrorReport(report, offline);
    await flushErrorReports(fetchOf({ ok: false, messageKey: 'RATE_LIMITED' }));
    expect((await loadReportHistory())[0]!.status).toBe('unsent');
  });

  it('keeps every change when a send and a retry write at the same time', async () => {
    const a = await buildErrorReport(context, 'a');
    const b = await buildErrorReport(context, 'b');
    await recordReportHistory(a);
    await Promise.all([markReportSent(a.clientReportId, 'GCD-AAAAAAAAAA'), recordReportHistory(b, 'GCD-BBBBBBBBBB')]);
    const items = await loadReportHistory();
    expect(items).toHaveLength(2);
    expect(items.find(item => item.clientReportId === a.clientReportId)).toMatchObject({ reportCode: 'GCD-AAAAAAAAAA', status: 'new' });
  });
});

describe('asking the server how each report is doing', () => {
  it('shows the team answer and keeps it for next time', async () => {
    const report = await buildErrorReport(context, 'x');
    await recordReportHistory(report, 'GCD-DDDDDDDDDD');
    const fetcher = fetchOf({ ok: true, reports: [{ clientReportId: report.clientReportId, reportCode: 'GCD-DDDDDDDDDD', status: 'fixed', reply: 'Đã sửa ở bản 1.0.1', statusUpdatedAt: '2026-12-13T01:00:00Z' }] });
    const result = await refreshReportHistory(fetcher);
    expect(result.offline).toBe(false);
    expect(result.items[0]).toMatchObject({ status: 'fixed', reply: 'Đã sửa ở bản 1.0.1' });
    expect((fetcher as jest.Mock).mock.calls[0][0]).toContain('/rest/v1/rpc/error_report_status');
    expect(JSON.parse((fetcher as jest.Mock).mock.calls[0][1].body)).toEqual({ client_report_ids: [report.clientReportId] });
    // Offline later: the last known answer stays on screen, marked as not refreshed.
    const again = await refreshReportHistory(offline);
    expect(again.offline).toBe(true);
    expect(again.items[0]).toMatchObject({ status: 'fixed', reply: 'Đã sửa ở bản 1.0.1' });
  });

  it('ignores answers with an unknown status and never asks when there is nothing to ask', async () => {
    const none = fetchOf({ ok: true, reports: [] });
    expect((await refreshReportHistory(none)).items).toEqual([]);
    expect(none).not.toHaveBeenCalled();
    const report = await buildErrorReport(context, 'x');
    await recordReportHistory(report, 'GCD-EEEEEEEEEE');
    const result = await refreshReportHistory(fetchOf({ ok: true, reports: [{ clientReportId: report.clientReportId, reportCode: 'GCD-EEEEEEEEEE', status: 'weird' }] }));
    expect(result.items[0]!.status).toBe('new');
  });
});

describe('a write that fails halfway', () => {
  it('still remembers the newest report when an older entry cannot be written again', async () => {
    const older = await buildErrorReport(context, 'cũ');
    await recordReportHistory(older, 'GCD-OLDER00000');
    const write = SecureStore.setItemAsync as jest.Mock;
    const original = write.getMockImplementation()!;
    write.mockImplementation(async (key: string, value: string) => {
      if (key.endsWith(older.clientReportId)) throw new Error('disk full');
      return original(key, value);
    });
    const newer = await buildErrorReport(context, 'mới');
    await recordReportHistory(newer, 'GCD-NEWER00000');
    write.mockImplementation(original);
    expect((await loadReportHistory()).map(item => item.clientReportId).sort()).toEqual([older.clientReportId, newer.clientReportId].sort());
  });
});
