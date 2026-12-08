import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { RoomRepositoryContextValue } from '../../src/bootstrap/RoomRepositoryProvider';
import Index from '../../src/app/index';
import Profile from '../../src/app/profile';
import Welcome from '../../src/app/welcome';
import { createMockApiClient } from '../mocks/api/mockApiClient';

let mockSession: RoomRepositoryContextValue;
jest.mock('../../src/features/permissions/services/permissionsOnboarding', () => ({ isPermissionsOnboarded: async () => true, markPermissionsOnboarded: async () => undefined }));
jest.mock('../../src/bootstrap/RoomRepositoryProvider', () => ({ useRoomRepository: () => mockSession }));

const member = { id: 'logout-stack-member', displayName: 'Minh', isGuest: false, createdAt: '2026-12-09T00:00:00Z' };

beforeEach(() => {
  mockSession = {
    repository: createMockApiClient({ mode: 'default', delayMs: 0 }) as unknown as RoomRepositoryContextValue['repository'],
    status: 'active', issue: 'none', user: member, mode: 'real', isInitializing: false,
    ensureSession: jest.fn().mockResolvedValue(false), restoreSession: jest.fn().mockResolvedValue(false),
    logout: jest.fn().mockImplementation(async () => {
      // The real logout does I/O, so the screen renders its busy state before the session is gone.
      await new Promise(resolve => setTimeout(resolve, 10));
      mockSession = { ...mockSession, status: 'empty', issue: 'no-session', user: null };
      return true;
    }),
  };
});

test('after logging out, Android Back cannot return to the pages of the old session', async () => {
  await renderRouter({ _layout: () => <Stack screenOptions={{ headerShown: false }} />, index: Index, profile: Profile, welcome: Welcome }, { initialUrl: '/' });
  await screen.findByRole('button', { name: 'Tạo phòng' });
  await act(async () => { router.push('/profile'); });
  expect(router.canGoBack()).toBe(true);
  await fireEvent.press(await screen.findByRole('button', { name: 'Đăng xuất' }));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Đăng xuất' }).at(-1)!);
  await waitFor(() => expect(screen).toHavePathname('/welcome'));
  expect(router.canGoBack()).toBe(false);
  expect(screen.queryByText('Chưa có phiên', { includeHiddenElements: true })).toBeNull();
});
