import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { LiveDishResultScreen } from '../../src/features/result/screens/LiveDishResultScreen';
import { DishResultEntry } from '../../src/features/result/screens/DishResultEntry';
import { useRoomRepository } from '../../src/bootstrap/RoomRepositoryProvider';
import {
  LiveResultRepository,
  createMockResultRepository,
} from '../../src/features/result/services/resultRepository';
import type { ScoredResult } from '../../src/features/result/services/resultPresentation';
import { completeNativeAnimations } from '../helpers/completeNativeAnimations';

jest.mock('../../src/bootstrap/RoomRepositoryProvider', () => ({
  useRoomRepository: jest.fn(),
}));

jest.mock('../../src/features/auth/components/RequireActiveSession', () => ({
  RequireActiveSession: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

// Ensure React 19 act environment is recognized in Jest
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('LiveDishResultScreen & DishResultEntry Component Tests', () => {
  const decidedResult: ScoredResult = {
    resultId: '00000000-0000-4000-8000-000000000100',
    contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B-supplement',
    policyVersion: 'dish-decision-v4/ADR-019-30PCT-MIN1',
    status: 'DECIDED',
    round: 2,
    reasonCode: 'ACCEPTABLE_FINAL',
    finalizedAt: '2026-11-06T10:05:00Z',
    scoreVersion: 'want2-ok1-round1-v1',
    rankingVersion: 'score-desc-dense-rank-v1',
    round1BallotCount: 3,
    winner: {
      dishId: '00000000-0000-4000-8000-000000000010',
      roundDishId: '00000000-0000-4000-8000-000000000020',
      name: 'Phở bò tái nạm',
      description: 'Phở bò truyền thống',
      mealSlots: ['lunch', 'dinner'],
    cuisineIds: [], cuisineLabels: [], categoryIds: [], categoryLabels: [], temperature: null, flavor: null,
      artwork: null,
      priceReference: {
        amount: 65000,
        currency: 'VND',
        unit: 'portion',
        servingSize: null,
        sourceRef: 'Menu',
        checkedAt: '2026-11-06T10:00:00Z',
      },
    } as any,
    topDishes: [
      {
        dish: {
          dishId: '00000000-0000-4000-8000-000000000010',
          roundDishId: '00000000-0000-4000-8000-000000000020',
          name: 'Phở bò tái nạm',
          description: 'Phở bò truyền thống',
          mealSlots: ['lunch', 'dinner'],
    cuisineIds: [], cuisineLabels: [], categoryIds: [], categoryLabels: [], temperature: null, flavor: null,
          artwork: null,
          priceReference: {
            amount: 65000,
            currency: 'VND',
            unit: 'portion',
            servingSize: null,
            sourceRef: 'Menu',
            checkedAt: '2026-11-06T10:00:00Z',
          },
        } as any,
        score: 6,
        rank: 1,
        isWinner: true,
      },
      {
        dish: {
          dishId: '00000000-0000-4000-8000-000000000011',
          roundDishId: '00000000-0000-4000-8000-000000000021',
          name: 'Cơm tấm sườn bì',
          description: null,
          mealSlots: ['lunch'],
    cuisineIds: [], cuisineLabels: [], categoryIds: [], categoryLabels: [], temperature: null, flavor: null,
          artwork: null,
          priceReference: null,
        } as any,
        score: 5,
        rank: 2,
        isWinner: false,
      },
    ],
  };

  const noConsensusR1: ScoredResult = {
    resultId: '00000000-0000-4000-8000-000000000101',
    contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B-supplement',
    policyVersion: 'dish-decision-v4/ADR-019-30PCT-MIN1',
    status: 'NO_CONSENSUS',
    round: 1,
    reasonCode: 'EMPTY_INTERSECTION',
    finalizedAt: '2026-11-06T10:05:00Z',
    scoreVersion: null,
    rankingVersion: null,
    round1BallotCount: 3,
    winner: null,
    topDishes: [],
  };

  const noConsensusR2: ScoredResult = {
    resultId: '00000000-0000-4000-8000-000000000102',
    contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B-supplement',
    policyVersion: 'dish-decision-v4/ADR-019-30PCT-MIN1',
    status: 'NO_CONSENSUS',
    round: 2,
    reasonCode: 'ALL_REMOVED',
    finalizedAt: '2026-11-06T10:05:00Z',
    scoreVersion: null,
    rankingVersion: null,
    round1BallotCount: 3,
    winner: null,
    topDishes: [],
  };

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    completeNativeAnimations();
    jest.mocked(useRoomRepository).mockReturnValue({
      mode: 'real',
      user: { id: 'user_1', displayName: 'Tuấn' },
    } as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test('renders DECIDED result with Top 3 podium and winner, without a price line', async () => {
    const repo = createMockResultRepository({
      initialResult: decidedResult,
    });

    await render(
      <LiveDishResultScreen
        roomId="room_123"
        repository={repo}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    // Dismiss celebration modal if visible
    const dismiss = screen.queryByText('Chạm để bỏ qua');
    if (dismiss) {
      fireEvent.press(dismiss);
    }

    expect(within(screen.getByTestId('podium-group-1')).getByLabelText(/Phở bò tái nạm.* · Món chiến thắng$/)).toBeOnTheScreen();
    expect(screen.getByText('Cơm tấm sườn bì')).toBeOnTheScreen();
    expect(screen.getAllByText('6 điểm').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('5 điểm')).toBeOnTheScreen();
    // The fixture winner carries a price reference; the result screen must not print it or its source id.
    expect(screen.queryByText(/VND|Menu/)).toBeNull();
  });

  test('renders NO_CONSENSUS round 1 (EMPTY_INTERSECTION)', async () => {
    const repo = createMockResultRepository({
      initialResult: noConsensusR1,
    });

    await render(
      <LiveDishResultScreen
        roomId="room_123"
        repository={repo}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    expect(screen.getByText('Không thể chốt được món ăn')).toBeOnTheScreen();
    expect(screen.getByText(/Không còn món phù hợp sau lượt chọn Vòng/)).toBeOnTheScreen();
  });

  test('renders NO_CONSENSUS round 2 (ALL_REMOVED)', async () => {
    const repo = createMockResultRepository({
      initialResult: noConsensusR2,
    });

    await render(
      <LiveDishResultScreen
        roomId="room_123"
        repository={repo}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    expect(screen.getByText('Chưa chọn được món')).toBeOnTheScreen();
    expect(screen.getByText('Không còn món phù hợp sau Vòng 2.')).toBeOnTheScreen();
  });

  test('renders error state with retry button on failure', async () => {
    let shouldFail = true;
    const repo = {
      getResult: jest.fn().mockImplementation(async () => {
        if (shouldFail) {
          return { ok: false, error: { messageKey: 'NETWORK_ERROR' } };
        }
        return { ok: true, data: { capability: 'scored-v4' as const, result: decidedResult } };
      }),
      getScoredResult: jest.fn(),
    };

    await render(
      <LiveDishResultScreen
        roomId="room_123"
        repository={repo as any}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    expect(screen.getByText('Chưa tải được kết quả')).toBeOnTheScreen();
    const retryBtn = screen.getByRole('button', { name: 'Thử lại' });
    expect(retryBtn).toBeOnTheScreen();

    // Click retry
    shouldFail = false;
    fireEvent.press(retryBtn);

    const dismiss = await screen.findByText('Chạm để bỏ qua');
    fireEvent.press(dismiss);

    expect(within(screen.getByTestId('podium-group-1')).getByLabelText(/Phở bò tái nạm.* · Món chiến thắng$/)).toBeOnTheScreen();
  });

  test('polls NOT_READY and transitions to DECIDED when server finalizes', async () => {
    let attempts = 0;
    const repo = {
      getResult: jest.fn().mockImplementation(async () => {
        attempts++;
        if (attempts === 1) {
          return { ok: false, error: { messageKey: 'NOT_READY' } };
        }
        return { ok: true, data: { capability: 'scored-v4' as const, result: decidedResult } };
      }),
    };

    await render(
      <LiveDishResultScreen
        roomId="room_poll"
        repository={repo as any}
        pollIntervalMs={30}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    expect(screen.getByLabelText('Đang chốt kết quả')).toBeOnTheScreen();
    expect(repo.getResult).toHaveBeenCalledTimes(1);

    // Wait for the short poll to tick (a fixed sleep failed on a loaded machine)
    await waitFor(() => expect(repo.getResult).toHaveBeenCalledTimes(2), { timeout: 3000 });

    const dismiss = await screen.findByText('Chạm để bỏ qua');
    fireEvent.press(dismiss);
    expect(within(screen.getByTestId('podium-group-1')).getByLabelText(/Phở bò tái nạm.* · Món chiến thắng$/)).toBeOnTheScreen();
  });

  test('cancels NOT_READY poll timer upon unmount', async () => {
    const repo = {
      getResult: jest.fn().mockResolvedValue({ ok: false, error: { messageKey: 'NOT_READY' } }),
    };

    const { unmount } = await render(
      <LiveDishResultScreen
        roomId="room_poll_unmount"
        repository={repo as any}
        pollIntervalMs={50}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    expect(screen.getByLabelText('Đang chốt kết quả')).toBeOnTheScreen();
    expect(repo.getResult).toHaveBeenCalled();
    const callsBeforeUnmount = repo.getResult.mock.calls.length;

    await unmount();

    await new Promise(r => setTimeout(r, 120));
    expect(repo.getResult).toHaveBeenCalledTimes(callsBeforeUnmount);
  });

  test('room switch immediately resets UI and does not leak room A winner into room B', async () => {
    let resolveA: (val: any) => void;
    const promiseA = new Promise(resolve => {
      resolveA = resolve;
    });

    let resolveB: (val: any) => void;
    const promiseB = new Promise(resolve => {
      resolveB = resolve;
    });

    const repo = {
      getResult: jest.fn().mockImplementation((roomId: string) => {
        if (roomId === 'room_A') return promiseA;
        if (roomId === 'room_B') return promiseB;
        return Promise.reject(new Error('Unknown room'));
      }),
    };

    function TestHost({ roomId }: { roomId: string }) {
      return (
        <LiveDishResultScreen
          key={roomId}
          roomId={roomId}
          repository={repo as any}
          onHome={jest.fn()}
          onNewSession={jest.fn()}
        />
      );
    }

    const { rerender } = await render(<TestHost roomId="room_A" />);

    // Initially loading room A
    expect(screen.getByLabelText('Đang tải kết quả')).toBeOnTheScreen();

    // Switch to room B before room A resolves
    await rerender(<TestHost roomId="room_B" />);

    // Room B is immediately in loading state
    expect(screen.getByLabelText('Đang tải kết quả')).toBeOnTheScreen();

    // Late response for room A arrives
    resolveA!({
      ok: true,
      data: { capability: 'scored-v4' as const, result: decidedResult },
    });

    // Room A response must be ignored; room A winner must NOT leak into room B
    expect(screen.queryByText('Phở bò tái nạm')).toBeNull();
    expect(screen.getByLabelText('Đang tải kết quả')).toBeOnTheScreen();

    // Now resolve room B
    resolveB!({
      ok: true,
      data: {
        capability: 'scored-v4' as const,
        result: {
          ...decidedResult,
          resultId: 'res_B',
          winner: { ...decidedResult.winner!, name: 'Bún chả Hà Nội' },
          topDishes: [{ ...decidedResult.topDishes[0]!, dish: { ...decidedResult.topDishes[0]!.dish, name: 'Bún chả Hà Nội' } }],
        },
      },
    });

    const dismissB = await screen.findByText('Chạm để bỏ qua');
    fireEvent.press(dismissB);
    expect(screen.getAllByText('Bún chả Hà Nội').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Phở bò tái nạm')).toBeNull();
  });

  test('puts tied dishes on separate pedestals in server order', async () => {
    const tieResult: ScoredResult = {
      ...decidedResult,
      round1BallotCount: 4, // max score = 2 * 4 = 8
      topDishes: [
        {
          dish: decidedResult.winner!,
          score: 8,
          rank: 1,
          isWinner: true,
        },
        {
          dish: {
            dishId: '00000000-0000-4000-8000-000000000011',
            roundDishId: '00000000-0000-4000-8000-000000000021',
            name: 'Bún chả Hà Nội',
            description: null,
            artwork: null,
            priceReference: null,
          },
          score: 8,
          rank: 1,
          isWinner: false,
        },
        {
          dish: {
            dishId: '00000000-0000-4000-8000-000000000012',
            roundDishId: '00000000-0000-4000-8000-000000000022',
            name: 'Cơm tấm sườn bì',
            description: null,
            artwork: null,
            priceReference: null,
          },
          score: 6,
          rank: 2,
          isWinner: false,
        },
      ],
    };

    const repo = createMockResultRepository({ initialResult: tieResult });

    await render(
      <LiveDishResultScreen
        roomId="room_tie"
        repository={repo}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    const dismiss = await screen.findByText('Chạm để bỏ qua');
    fireEvent.press(dismiss);

    // Two dishes share 8 points: each still gets its own pedestal (positions 1 and 2), the third is 6 points.
    expect(within(screen.getByTestId('podium-bar-1')).getByText('8 điểm')).toBeOnTheScreen();
    expect(within(screen.getByTestId('podium-bar-2')).getByText('8 điểm')).toBeOnTheScreen();
    expect(within(screen.getByTestId('podium-bar-3')).getByText('6 điểm')).toBeOnTheScreen();
    expect(within(screen.getByTestId('podium-group-1')).getByText(tieResult.topDishes[0]!.dish.name)).toBeOnTheScreen();
    expect(within(screen.getByTestId('podium-group-2')).getByText('Bún chả Hà Nội')).toBeOnTheScreen();
    expect(screen.getByText(/và Bún chả Hà Nội cùng 8 điểm./)).toBeOnTheScreen();
  });

  test('a successful external action stays silent', async () => {
    const repo = createMockResultRepository({ initialResult: decidedResult });

    await render(
      <LiveDishResultScreen
        roomId="room_ext"
        repository={repo}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    const dismiss = await screen.findByText('Chạm để bỏ qua');
    fireEvent.press(dismiss);

    const mapsBtn = await screen.findByText('Mở Google Maps');
    fireEvent.press(mapsBtn);

    // A successful action says nothing; only a failure is reported (as an error toast).
    expect(screen.queryByText(/Đã nhận yêu cầu của bạn/)).toBeNull();
  });

  test('renders result when resultId matches server response (GM-28 navigation)', async () => {
    const repo = createMockResultRepository({ initialResult: decidedResult });
    await render(
      <LiveDishResultScreen
        roomId="room_res_match"
        resultId={decidedResult.resultId}
        repository={repo}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );
    const dismiss = await screen.findByText('Chạm để bỏ qua');
    fireEvent.press(dismiss);
    expect(screen.getAllByText('Phở bò tái nạm').length).toBeGreaterThan(0);
  });

  test('transitions to error notice when resultId does not match server response', async () => {
    const repo = createMockResultRepository({ initialResult: decidedResult });
    await render(
      <LiveDishResultScreen
        roomId="room_res_mismatch"
        resultId="00000000-0000-4000-8000-999999999999"
        repository={repo}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );
    expect(await screen.findByText('Thử lại')).toBeOnTheScreen();
    expect(screen.queryByText('Phở bò tái nạm')).toBeNull();
  });

  test('transitions to error notice when resultId does not match legacy-unscored-v1 response', async () => {
    const legacyResult = {
      resultId: '00000000-0000-4000-8000-000000000001',
      roomId: 'room_legacy_mismatch',
      round: 1 as const,
      winnerRoundDishId: '00000000-0000-4000-8000-000000000020',
      winnerDish: decidedResult.winner as any,
      reasonCode: 'UNANIMOUS_WANT' as const,
      matchTier: 'EXACT' as const,
      finalizedAt: '2026-11-06T10:05:00Z',
      policyVersion: 'decision-v2' as const,
    };
    const repo = {
      getResult: jest.fn().mockResolvedValue({
        ok: true,
        data: { capability: 'legacy-unscored-v1' as const, result: legacyResult },
      }),
      getScoredResult: jest.fn(),
    };
    await render(
      <LiveDishResultScreen
        roomId="room_legacy_mismatch"
        resultId="00000000-0000-4000-8000-999999999999"
        repository={repo as any}
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );
    expect(await screen.findByRole('button', { name: 'Th\u1eed l\u1ea1i' })).toBeOnTheScreen();
    expect(screen.queryByText('Phơ bò tái nạm')).toBeNull();
  });

  test('default composition wiring uses user identity from roomRepository', async () => {
    const mockRpc = jest.fn().mockResolvedValue({
      ok: true,
      data: {
        resultId: '00000000-0000-4000-8000-000000000100',
        contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B-supplement',
        policyVersion: 'dish-decision-v4/ADR-019-30PCT-MIN1',
        status: 'DECIDED',
        round: 2,
        reasonCode: 'ACCEPTABLE_FINAL',
        finalizedAt: '2026-11-06T10:05:00Z',
        scoreVersion: 'want2-ok1-round1-v1',
        rankingVersion: 'score-desc-dense-rank-v1',
        round1BallotCount: 3,
        winner: decidedResult.winner,
        topDishes: decidedResult.topDishes,
      },
    });

    jest.mocked(useRoomRepository).mockReturnValue({
      mode: 'real',
      user: { id: 'user_live_real' },
      repository: {
        getCurrentUser: () => ({ id: 'user_live_real' }),
        getRpcCaller: () => mockRpc,
      },
    } as any);

    await render(
      <LiveDishResultScreen
        roomId="room_default_composition"
        onHome={jest.fn()}
        onNewSession={jest.fn()}
      />
    );

    const dismiss = await screen.findByText('Chạm để bỏ qua');
    fireEvent.press(dismiss);
    expect(screen.getAllByText('Phở bò tái nạm').length).toBeGreaterThan(0);
  });

  describe('DishResultEntry integration', () => {
    test('renders LiveDishResultScreen in real mode when roomId is provided', async () => {
      const repo = createMockResultRepository({
        initialResult: decidedResult,
      });

      await render(
        <DishResultEntry
          roomId="room_123"
          repository={repo}
          onHome={jest.fn()}
          onNewSession={jest.fn()}
          onOtherScreen={jest.fn()}
        />
      );

      const dismiss = await screen.findByText('Chạm để bỏ qua');
      fireEvent.press(dismiss);

      expect(within(screen.getByTestId('podium-group-1')).getByLabelText(/Phở bò tái nạm.* · Món chiến thắng$/)).toBeOnTheScreen();
    });

    test('renders StatusNotice in real mode when roomId is missing', async () => {
      await render(
        <DishResultEntry
          onHome={jest.fn()}
          onNewSession={jest.fn()}
          onOtherScreen={jest.fn()}
        />
      );

      expect(screen.getByText('Chưa thể mở kết quả')).toBeOnTheScreen();
      expect(screen.getByText('Hãy quay lại trang chủ để kiểm tra trạng thái phòng của bạn.')).toBeOnTheScreen();
    });

    test('DishResultEntry forwards resultId prop in real mode', async () => {
      const repo = createMockResultRepository({ initialResult: decidedResult });
      await render(
        <DishResultEntry
          roomId="room_entry_res_id"
          resultId={decidedResult.resultId}
          repository={repo}
          onHome={jest.fn()}
          onNewSession={jest.fn()}
          onOtherScreen={jest.fn()}
        />
      );

      const dismiss = await screen.findByText('Chạm để bỏ qua');
      fireEvent.press(dismiss);
      expect(screen.getAllByText('Phở bò tái nạm').length).toBeGreaterThan(0);
    });

    test('cleans up default repository session listener on unmount', async () => {
      const mockUnsubscribe = jest.fn();
      const mockSubscribe = jest.fn().mockReturnValue(mockUnsubscribe);
      const mockRoomRepo = {
        getCurrentUser: jest.fn().mockReturnValue({ id: 'user_1' }),
        subscribeSession: mockSubscribe,
        getRpcCaller: jest.fn().mockReturnValue(jest.fn().mockResolvedValue({ ok: true, data: decidedResult })),
      };

      jest.mocked(useRoomRepository).mockReturnValue({
        mode: 'real',
        user: { id: 'user_1', displayName: 'Tuấn' },
        repository: mockRoomRepo as any,
      } as any);

      const view = await render(
        <LiveDishResultScreen
          roomId="room_listener_test"
          onHome={jest.fn()}
          onNewSession={jest.fn()}
          onOtherScreen={jest.fn()}
        />
      );

      expect(mockSubscribe).toHaveBeenCalled();
      expect(mockUnsubscribe).not.toHaveBeenCalled();

      await act(async () => {
        view.unmount();
      });

      expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
    });

    test('does NOT dispose externally injected customRepository on unmount', async () => {
      const mockDispose = jest.fn();
      const customRepo = createMockResultRepository({ initialResult: decidedResult });
      customRepo.dispose = mockDispose;

      const view = await render(
        <LiveDishResultScreen
          roomId="room_custom_test"
          repository={customRepo}
          onHome={jest.fn()}
          onNewSession={jest.fn()}
          onOtherScreen={jest.fn()}
        />
      );

      await act(async () => {
        view.unmount();
      });

      expect(mockDispose).not.toHaveBeenCalled();
    });

    test('FetchTransport HTTP 409 RESULT_NOT_READY throw continues polling backoff', async () => {
      let callCount = 0;
      const mockRpc = jest.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject({
            status: 409,
            body: {
              ok: false,
              error: {
                messageKey: 'RESULT_NOT_READY',
              },
            },
          });
        }
        return Promise.resolve({
          ok: true,
          data: decidedResult,
        });
      });

      const repo = new LiveResultRepository({ rpcCaller: mockRpc });

      await render(
        <LiveDishResultScreen
          roomId="room_polling_409"
          repository={repo}
          pollIntervalMs={40}
          onHome={jest.fn()}
          onNewSession={jest.fn()}
          onOtherScreen={jest.fn()}
        />
      );

      // Advance timers / wait for next poll if not already completed
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      });

      // Verifies that polling retry succeeded (called twice) rather than stopping at 409 error
      expect(callCount).toBe(2);

      const dismiss = await screen.findByText('Chạm để bỏ qua');
      fireEvent.press(dismiss);
      expect(screen.getAllByText('Phở bò tái nạm').length).toBeGreaterThan(0);
    });

  });
});
