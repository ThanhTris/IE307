import { Stack } from 'expo-router';
import { Text } from 'react-native';
import { renderRouter } from 'expo-router/testing-library';
import { screen, waitFor } from '@testing-library/react-native';
import type { RoomRepositoryContextValue } from '../../src/bootstrap/RoomRepositoryProvider';
import Join from '../../src/app/room/join';
import { createMockApiClient } from '../mocks/api/mockApiClient';

let mockSession: RoomRepositoryContextValue;
jest.mock('../../src/bootstrap/RoomRepositoryProvider', () => ({ useRoomRepository: () => mockSession }));

const routes = { _layout: () => <Stack screenOptions={{ headerShown: false }} />, 'room/join': Join, 'room/final-round': () => <Text>Màn vòng 2</Text> };
const user = { id: 'synthetic-member', displayName: 'Minh', isGuest: true, createdAt: '2026-10-31T00:00:00Z' };

function session(ownCode: string) {
  const repository = createMockApiClient({ mode: 'default', delayMs: 0 }) as unknown as RoomRepositoryContextValue['repository'];
  repository.previewJoin = jest.fn(async () => ({ ok: false as const, error: { messageKey: 'ROOM_LOCKED' as const } }));
  repository.getActiveRoom = jest.fn(async () => ({ ok: true as const, data: { roomId: 'room-1', code: ownCode, state: 'ROUND_2' as const, version: 3 } }));
  mockSession = {
    repository, status: 'active', issue: 'none', user, mode: 'real', isInitializing: false,
    ensureSession: jest.fn().mockResolvedValue(true), restoreSession: jest.fn().mockResolvedValue(true), logout: jest.fn(),
  };
}

test('a member who opens their own room code in round 2 goes straight back in', async () => {
  session('ABC234');
  await renderRouter(routes, { initialUrl: '/room/join?code=ABC234' });
  await waitFor(() => expect(screen).toHavePathname('/room/final-round'));
});

test('another started room stays locked', async () => {
  session('XYZ789');
  await renderRouter(routes, { initialUrl: '/room/join?code=ABC234' });
  expect(await screen.findByText('Phòng đã bắt đầu')).toBeOnTheScreen();
  expect(screen).toHavePathname('/room/join');
});
