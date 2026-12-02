import { act, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { VoteScreen } from '../../src/features/voting/screens/VoteScreen';
import { useRoundOneVoting } from '../../src/features/voting/hooks/useRoundOneVoting';
import { mapSnapshotPoolToPoolDishes } from '../../src/features/voting/services/voteRepository';
import { clearVoteSession } from '../../src/features/voting/services/voteSessionState';
import { isCanonicalRoomSnapshot } from '../../src/data/api/responseGuards';
import type { RoomSnapshot } from '../../src/data/api';

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (key: string) => store.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      store.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      store.delete(key);
    },
    store,
  };
});

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => undefined,
}));

const contract = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const policy = 'dish-decision-v4/ADR-019-30PCT-MIN1';
const roomId = '30000000-0000-4000-8000-000000000099';

function makeSnapshot(overrides: Record<string, unknown> = {}) {
  const snapshot = {
    contractVersion: contract,
    policyVersion: policy,
    catalogueVersion: 'review-synthetic-v1',
    catalogueSha: 'a'.repeat(64),
    roomId,
    code: 'GCDV29',
    state: 'ROUND_1',
    version: 7,
    round: 1,
    poolVersion: 1,
    dishCount: 10,
    pool: Array.from({ length: 10 }, (_, i) => ({
      roundDishId: `10000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      dishId: `20000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      name: `Món thử ${i + 1}`,
      description: null,
      mealSlots: ['lunch'],
      cuisineIds: [],
      cuisineLabels: [],
      categoryIds: [],
      categoryLabels: [],
      temperature: null,
      flavor: null,
      artwork: null,
      priceReference: null,
    })),
    members: Array.from({ length: 3 }, (_, i) => ({
      userId: `40000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
      displayName: `Người ${i + 1}`,
      role: i === 0 ? 'HOST' : 'MEMBER',
      submissionStatus: 'NOT_SUBMITTED',
    })),
    submittedCount: 0,
    memberCount: 3,
    ownBallot: [],
    ownWaiting: false,
    waitingStartedAt: null,
    deadline: null,
    serverTime: new Date().toISOString(),
    result: null,
    hostUserId: '40000000-0000-4000-8000-000000000001',
    settings: { dishCount: 10, mealSlot: 'lunch', desiredAt: null },
    ownPreferences: { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false },
    ownPreferenceRevision: null,
    preferenceRanking: 'UNSUPPORTED',
    removalCap: null,
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    canEndWaiting: false,
    ...overrides,
  };
  expect(isCanonicalRoomSnapshot(snapshot)).toBe(true);
  return snapshot as unknown as RoomSnapshot;
}

function makeRepository(initial: RoomSnapshot) {
  return {
    getSnapshot: jest.fn().mockResolvedValue({ ok: true, data: initial }),
    submitBallot: jest.fn(),
    enterWaiting: jest.fn(),
    finalize: jest.fn(),
  };
}

describe('V09 durable Round 1 partial vote draft persistence', () => {
  const userId = '40000000-0000-4000-8000-000000000002';

  beforeEach(() => {
    clearVoteSession(userId, true);
    clearVoteSession('anonymous', true);
  });

  afterEach(() => {
    clearVoteSession(userId, true);
    clearVoteSession('anonymous', true);
  });

  it('restores partial swiped Round 1 cards and resumes at the next unvoted card after force-stop', async () => {
    const snap = makeSnapshot();
    const repo = makeRepository(snap);
    const dishes = mapSnapshotPoolToPoolDishes(snap.pool);

    const first = await renderHook(() =>
      useRoundOneVoting({
        repository: repo,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );
    await waitFor(() => expect(first.result.current.pool.length).toBe(10));

    await act(async () => {
      first.result.current.handleSwipeVote(dishes[0]!.roundDishId, 'WANT');
      first.result.current.handleSwipeVote(dishes[1]!.roundDishId, 'OK');
      first.result.current.handleSwipeVote(dishes[2]!.roundDishId, 'NO');
    });
    expect(first.result.current.activeCardIndex).toBe(3);
    await first.unmount();

    // Simulate OS force-stop: wipe all RAM maps while preserving SQLite + SecureStore outbox
    clearVoteSession(userId, false);

    const reopenedRepo = makeRepository(snap);
    const resumed = await renderHook(() =>
      useRoundOneVoting({
        repository: reopenedRepo,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );

    await waitFor(() => {
      expect(resumed.result.current.votes[dishes[0]!.roundDishId]).toBe('WANT');
      expect(resumed.result.current.votes[dishes[1]!.roundDishId]).toBe('OK');
      expect(resumed.result.current.votes[dishes[2]!.roundDishId]).toBe('NO');
      expect(resumed.result.current.activeCardIndex).toBe(3);
    });
    expect(Object.keys(resumed.result.current.votes)).toHaveLength(3);
    await resumed.unmount();
  });

  it('does not leak durable draft votes across a poolVersion reroll or after logout', async () => {
    const snapV1 = makeSnapshot({ poolVersion: 1 });
    const repoV1 = makeRepository(snapV1);
    const dishes = mapSnapshotPoolToPoolDishes(snapV1.pool);

    const first = await renderHook(() =>
      useRoundOneVoting({
        repository: repoV1,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );
    await waitFor(() => expect(first.result.current.pool.length).toBe(10));
    await act(async () => {
      first.result.current.handleSwipeVote(dishes[0]!.roundDishId, 'WANT');
      first.result.current.handleSwipeVote(dishes[1]!.roundDishId, 'OK');
    });
    await first.unmount();

    // Simulate force-stop, then host rerolls pool to poolVersion = 2
    clearVoteSession(userId, false);
    const snapV2 = makeSnapshot({ poolVersion: 2, version: 8 });
    const repoV2 = makeRepository(snapV2);
    const rerolled = await renderHook(() =>
      useRoundOneVoting({
        repository: repoV2,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );
    await waitFor(() => expect(rerolled.result.current.pool.length).toBe(10));
    expect(rerolled.result.current.votes).toEqual({});
    expect(rerolled.result.current.activeCardIndex).toBe(0);
    await rerolled.unmount();

    // Full logout wipes durable storage for poolVersion = 1 as well
    clearVoteSession(userId, true);
    const repoAfterLogout = makeRepository(snapV1);
    const afterLogout = await renderHook(() =>
      useRoundOneVoting({
        repository: repoAfterLogout,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );
    await waitFor(() => expect(afterLogout.result.current.pool.length).toBe(10));
    expect(afterLogout.result.current.votes).toEqual({});
    expect(afterLogout.result.current.activeCardIndex).toBe(0);
    await afterLogout.unmount();
  });

  it('clears the durable draft once the complete Round 1 ballot is acknowledged', async () => {
    const snap = makeSnapshot();
    const repo = makeRepository(snap);
    const dishes = mapSnapshotPoolToPoolDishes(snap.pool);
    repo.submitBallot.mockResolvedValue({
      ok: true,
      requestId: 'req-v09-ack',
      state: 'WAITING_1',
      data: {
        allMembersSubmitted: false,
        receipt: {
          round: 1,
          intentId: 'intent-v09',
          requestId: 'req-v09-ack',
          submittedAt: new Date().toISOString(),
          voteCount: 10,
        },
      },
    });
    repo.enterWaiting.mockResolvedValue({
      ok: true,
      data: { deadline: new Date(Date.now() + 60000).toISOString() },
    });

    const session = await renderHook(() =>
      useRoundOneVoting({
        repository: repo,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );
    await waitFor(() => expect(session.result.current.pool.length).toBe(10));

    await act(async () => {
      for (const dish of dishes) {
        session.result.current.handleSwipeVote(dish.roundDishId, 'OK');
      }
    });
    await act(async () => {
      await session.result.current.handleSubmit();
    });
    expect(session.result.current.submissionState).toBe('ack');
    await session.unmount();

    // Force-stop after ACK; if server somehow returns fresh unsubmitted snapshot, old draft must be gone
    clearVoteSession(userId, false);
    const repoAfterAck = makeRepository(snap);
    const freshCheck = await renderHook(() =>
      useRoundOneVoting({
        repository: repoAfterAck,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );
    await waitFor(() => expect(freshCheck.result.current.pool.length).toBe(10));
    expect(freshCheck.result.current.votes).toEqual({});
    await freshCheck.unmount();
  });

  it('surfaces the Retry card on VoteScreen when all 10/10 cards were swiped before force-stop without server ACK', async () => {
    const snap = makeSnapshot();
    const repo = makeRepository(snap);
    const dishes = mapSnapshotPoolToPoolDishes(snap.pool);

    const first = await renderHook(() =>
      useRoundOneVoting({
        repository: repo,
        roomId,
        identityId: userId,
        initialViewMode: 'flashcard',
      })
    );
    await waitFor(() => expect(first.result.current.pool.length).toBe(10));

    await act(async () => {
      for (const dish of dishes) {
        first.result.current.handleSwipeVote(dish.roundDishId, 'OK');
      }
    });
    await first.unmount();

    // Force-stop before submitBallot received server ACK
    clearVoteSession(userId, false);

    const reopenedRepo = makeRepository(snap);
    const view = await render(
      <VoteScreen
        repository={reopenedRepo}
        roomId={roomId}
        identityId={userId}
        initialViewMode="flashcard"
      />
    );

    await waitFor(() => {
      expect(screen.getByText('10/10 món')).toBeTruthy();
      expect(screen.getByTestId('round-one-retry-btn')).toBeTruthy();
    });
    await view.unmount();
  });
});
