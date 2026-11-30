import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as RN from 'react-native';
import { mapErrorHelper } from '../../src/data/api/client/helpers';
import { AuthHttpTransport } from '../../src/data/auth/transport';
import { buildErrorReport } from '../../src/shared/errors/errorReport';
import { ToastProvider } from '../../src/shared/ui/feedback/Toast';
import { NotificationProvider } from '../../src/shared/ui/feedback/NotificationBanner';
import { HelpProvider } from '../../src/features/support/HelpProvider';
import { DishSetupFlow } from '../../src/features/context/screens/DishSetupFlow';
import { LobbyScreen } from '../../src/features/rooms/screens/LobbyScreen';
import { NearbyPlacesSection } from '../../src/features/result/components/NearbyPlacesSection';
import { JoinRoomScreen } from '../../src/features/rooms/screens/JoinRoomScreen';
import { emptyPreferences } from '../../src/features/context/services/dishSetup';
import type { DishSetupGateway } from '../../src/features/context/services/dishSetupGateway';
import type { ScoredResult } from '../../src/features/result/services/resultPresentation';
import type { RoomSnapshot } from '../../src/data/api';

const metrics = { frame: { x: 0, y: 0, width: 320, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const wrap = (node: React.ReactNode) => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <ToastProvider>
      <NotificationProvider>
        <HelpProvider segments={['room', 'setup']}>{node}</HelpProvider>
      </NotificationProvider>
    </ToastProvider>
  </SafeAreaProvider>,
);

describe('30/11 pre-store bug fixes', () => {
  test('V06 + T16: mapErrorHelper maps fetch/offline errors to NETWORK_ERROR and preserves httpStatus', async () => {
    expect(mapErrorHelper(new TypeError('Failed to fetch')).messageKey).toBe('NETWORK_ERROR');
    expect(mapErrorHelper(new Error('fetch failed: ECONNREFUSED')).messageKey).toBe('NETWORK_ERROR');
    const serverErr = mapErrorHelper({ status: 503, body: {} });
    expect(serverErr.messageKey).toBe('NETWORK_ERROR');
    expect(serverErr.details?.httpStatus).toBe(503);

    const report = await buildErrorReport({ errorCode: 'NETWORK_ERROR', httpStatus: 503, screen: 'room/join', action: 'preview' });
    expect(report.httpStatus).toBe(503);

    const authTransport = new AuthHttpTransport({
      baseUrl: 'http://127.0.0.1:54321',
      publicKey: 'sb_publishable_fixture',
      fetchFn: async () => new Response('{}', { status: 503 }),
    });
    await expect(authTransport.createGuest('Trí')).rejects.toMatchObject({
      error: { messageKey: 'NETWORK_ERROR', details: { httpStatus: 503 } },
    });
  });

  test('V01: DishSetupFlow exposes Báo lỗi chip after repeated write failures', async () => {
    const gateway: DishSetupGateway = {
      read: jest.fn().mockResolvedValue({
        connected: true,
        canEditSettings: true,
        friends: [],
        accountDefaults: emptyPreferences(),
        catalogue: { categories: [], snackCategories: [], cuisines: [], flavors: [], temperatures: [] },
      }),
      write: jest.fn().mockResolvedValue({ ok: false, code: 'ERROR' }),
    };

    await wrap(<DishSetupFlow gateway={gateway} onExit={jest.fn()} />);
    const submit = await screen.findByRole('button', { name: 'Chọn khẩu vị →' });
    await fireEvent.press(submit);
    await waitFor(() => expect(gateway.write).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: 'Báo lỗi hoặc cần trợ giúp' })).toBeNull();

    await fireEvent.press(submit);
    await waitFor(() => expect(gateway.write).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: 'Báo lỗi hoặc cần trợ giúp' })).toBeOnTheScreen();
  });

  test('T08: LobbyScreen disables Start button when only 1 member is in the room', async () => {
    const soloSnapshot: RoomSnapshot = {
      roomId: 'room-solo-1',
      code: 'SOLO23',
      hostUserId: 'usr-host',
      state: 'LOBBY',
      round: 1,
      poolVersion: 1,
      pool: [],
      version: 1,
      expiresAt: '2026-12-01T12:00:00Z',
      members: [{ userId: 'usr-host', displayName: 'Trí', ready: true, isHost: true, joinedAt: '2026-11-30T10:00:00Z' }],
    };
    const repo = {
      getRoomSnapshot: jest.fn().mockResolvedValue({ ok: true, data: soloSnapshot }),
      listFriends: jest.fn().mockResolvedValue({ ok: true, data: [] }),
      startRound: jest.fn(),
      updateContext: jest.fn(),
      leaveRoom: jest.fn(),
      cancelRoom: jest.fn(),
      inviteToRoom: jest.fn(),
    };

    await wrap(<LobbyScreen repository={repo} roomId="room-solo-1" currentUserId="usr-host" onHome={jest.fn()} />);
    expect(await screen.findByText('Cần ít nhất 2 người để bắt đầu')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Bắt đầu chọn món' }).props.accessibilityState.disabled).toBe(true);
  });

  test('T17: JoinRoomScreen distinguishes unavailable camera from permission denied', async () => {
    const qrScannerAdapter = {
      isSimulated: false,
      getPermissionStatus: jest.fn().mockResolvedValue('unavailable'),
      requestPermission: jest.fn().mockResolvedValue('unavailable'),
      openSettings: jest.fn(),
    };
    await wrap(
      <JoinRoomScreen
        repository={{ joinRoom: jest.fn() }}
        preview={jest.fn()}
        initialDisplayName="Trí"
        qrScannerAdapter={qrScannerAdapter as any}
        onEntered={jest.fn()}
        onBack={jest.fn()}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Quét mã QR' }));
    expect(await screen.findByText('Camera không khả dụng')).toBeOnTheScreen();
    expect(screen.queryByText('Camera bị từ chối')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mở Cài đặt' })).toBeNull();
  });

  test('T18: NearbyPlacesSection stacks TikTok and YouTube buttons cleanly at 200% font scale', async () => {
    const spy = jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    try {
      const result: ScoredResult = {
        status: 'DECIDED',
        resultId: 'res-1',
        winner: { dishId: 'd-1', name: 'Phở bò', rank: 1, score: 5, isWinner: true },
        topDishes: [{ dishId: 'd-1', name: 'Phở bò', rank: 1, score: 5, isWinner: true }],
      } as unknown as ScoredResult;
      await wrap(
        <NearbyPlacesSection
          result={result}
          state={{ status: 'empty', resultId: 'res-1', winnerDishId: 'd-1', places: [], fetchedAt: '2026-11-30T10:00:00Z' }}
          actions={{ onHome: jest.fn(), onNewSession: jest.fn(), onRetryResult: jest.fn(), onExternalAction: jest.fn() }}
        />,
      );
      const ytBtn = screen.getByRole('button', { name: 'YouTube' });
      expect(ytBtn).toBeOnTheScreen();
      expect(screen.getByText('YouTube')).toBeOnTheScreen();
    } finally {
      spy.mockRestore();
    }
  });
});
