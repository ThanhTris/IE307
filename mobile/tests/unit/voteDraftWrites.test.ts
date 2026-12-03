import {
  DRAFT_WRITE_DELAY_MS, clearVoteDraft, clearVoteSession, flushVoteDrafts, loadDurableVoteDraft, saveVoteDraft,
} from '../../src/features/voting/services/voteSessionState';

const mockCacheSnapshot = jest.fn(async (_snapshot: unknown) => undefined);
const mockClearSnapshotCache = jest.fn(async () => undefined);
const mockReadSnapshotCache = jest.fn(async () => undefined);
jest.mock('../../src/data/local/outbox', () => ({
  getDurableOutbox: () => ({ cacheSnapshot: mockCacheSnapshot, clearSnapshotCache: mockClearSnapshotCache, readSnapshotCache: mockReadSnapshotCache, clearIdentity: jest.fn(async () => undefined) }),
}));

const scope = { identityId: 'user-1', roomId: 'room-1', round: 1 as const, poolVersion: 1 };
const drain = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => { jest.useFakeTimers(); mockCacheSnapshot.mockClear(); mockClearSnapshotCache.mockClear(); });
afterEach(() => { clearVoteSession('user-1', false); jest.useRealTimers(); });

test('a burst of swipes writes the newest draft once after the delay', async () => {
  saveVoteDraft(scope, { a: 'WANT' });
  saveVoteDraft(scope, { a: 'WANT', b: 'OK' });
  saveVoteDraft(scope, { a: 'WANT', b: 'OK', c: 'NO' });
  await jest.advanceTimersByTimeAsync(DRAFT_WRITE_DELAY_MS - 1);
  expect(mockCacheSnapshot).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await drain();
  expect(mockCacheSnapshot).toHaveBeenCalledTimes(1);
  expect((mockCacheSnapshot.mock.calls[0] as unknown[])[0]).toMatchObject({ value: { votes: { a: 'WANT', b: 'OK', c: 'NO' } } });
});

test('flush writes the waiting draft immediately (app goes to background)', async () => {
  saveVoteDraft(scope, { a: 'OK' });
  await flushVoteDrafts();
  expect(mockCacheSnapshot).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(DRAFT_WRITE_DELAY_MS);
  await drain();
  expect(mockCacheSnapshot).toHaveBeenCalledTimes(1);
});

test('clearing the draft or the session cancels a waiting write', async () => {
  saveVoteDraft(scope, { a: 'OK' });
  clearVoteDraft(scope);
  saveVoteDraft({ ...scope, roomId: 'room-2' }, { a: 'NO' });
  clearVoteSession('user-1', false);
  await jest.advanceTimersByTimeAsync(DRAFT_WRITE_DELAY_MS * 2);
  await drain();
  expect(mockCacheSnapshot).not.toHaveBeenCalled();
});

test('reading the durable draft first writes any waiting draft', async () => {
  saveVoteDraft(scope, { a: 'WANT' });
  const read = loadDurableVoteDraft(scope);
  await drain();
  await read;
  expect(mockCacheSnapshot).toHaveBeenCalledTimes(1);
});
