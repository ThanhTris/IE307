import { act, render, waitFor } from '@testing-library/react-native';
import type { NativePushDriver } from '../../src/features/inbox/services/nativePush';
import { PushLifecycle } from '../../src/features/inbox/components/PushLifecycle';
import { announceNotificationsAllowed } from '../../src/features/inbox/services/pushRegistrationSignals';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

let mockTapListener: ((eventId: string) => unknown) | undefined;
let mockPermission: 'granted' | 'unknown' = 'granted';
let mockDevice = 'device-1';
let mockToken: string | undefined;
const mockRequestPermission = jest.fn(async () => mockPermission);
const mockDriver: NativePushDriver = {
  availability: () => 'available',
  requestPermission: mockRequestPermission,
  getPermissionStatus: async () => mockPermission,
  getDeviceId: async () => mockDevice,
  getPushToken: async () => mockToken,
  onTokenRefresh: () => () => undefined,
  onNotificationTap: listener => { mockTapListener = listener; return () => { mockTapListener = undefined; }; },
};
jest.mock('../../src/features/inbox/services/expoPushDriver', () => ({ getActivePushDriver: () => mockDriver }));

const mockUserId = 'usr_push_1';
let mockGuest = false;
const mockPreferences = { notifications: true, ready: true };
jest.mock('../../src/shared/lib/AppPreferences', () => ({ useAppPreferences: () => mockPreferences }));
const mockRegister = jest.fn(async () => ({ ok: true, data: undefined }));
const mockUnregister = jest.fn(async () => ({ ok: true, data: undefined }));
const mockListPartnerInbox = jest.fn(async () => ({ ok: true, data: [] }));
const mockRestoreSession = jest.fn(async () => ({ ok: true, data: { id: mockUserId } }));
const mockRepository = {
  getCurrentUser: () => ({ id: mockUserId }),
  getSessionStatus: () => 'active',
  getIdentityRevision: () => 1,
  getApiClient: () => ({ listPartnerInbox: mockListPartnerInbox, registerPushDevice: mockRegister, unregisterPushDevice: mockUnregister }),
  restoreSession: mockRestoreSession,
};
jest.mock('../../src/bootstrap/RoomRepositoryProvider', () => ({
  useRoomRepository: () => ({ repository: mockRepository, user: { id: mockUserId, isGuest: mockGuest }, status: 'active' }),
}));

beforeEach(() => {
  mockReplace.mockClear();
  mockListPartnerInbox.mockClear();
  mockRestoreSession.mockClear();
  mockTapListener = undefined;
  mockPermission = 'granted';
  mockToken = undefined;
  mockGuest = false;
  mockPreferences.notifications = true;
  mockRegister.mockClear();
  mockUnregister.mockClear();
  mockRequestPermission.mockClear();
});

/** Registration state is kept per device for the life of the app, so each case uses its own phone. */
function phone(name: string) {
  mockDevice = name;
  mockToken = `ExponentPushToken[${name}]`;
}
const settle = () => act(async () => { await new Promise(resolve => setImmediate(resolve)); });

test('tapping a notification refreshes the session and inbox, then opens the in-app Inbox', async () => {
  await render(<PushLifecycle />);
  await waitFor(() => expect(mockTapListener).toBeDefined());
  await mockTapListener!('9b2f6f0e-5c1d-4d7a-9a51-3f0e2c1b7a10');
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/inbox?openEventId=9b2f6f0e-5c1d-4d7a-9a51-3f0e2c1b7a10'));
  expect(mockRestoreSession).toHaveBeenCalledTimes(1);
  expect(mockListPartnerInbox).toHaveBeenCalledTimes(1);
});

test('a tap carrying a malformed event id is ignored', async () => {
  await render(<PushLifecycle />);
  await waitFor(() => expect(mockTapListener).toBeDefined());
  await mockTapListener!('not-an-event-id');
  expect(mockRestoreSession).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('unmounting stops listening for taps', async () => {
  const view = await render(<PushLifecycle />);
  await waitFor(() => expect(mockTapListener).toBeDefined());
  await view.unmount();
  expect(mockTapListener).toBeUndefined();
});

test('a signed-in phone that already allows notifications is registered without another button', async () => {
  phone('phone-allowed');
  await render(<PushLifecycle />);
  await waitFor(() => expect(mockRegister).toHaveBeenCalledWith({ deviceId: 'phone-allowed', token: 'ExponentPushToken[phone-allowed]', permission: 'granted' }));
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(1);
});

test('allowing notifications later registers the phone, and nothing asks before that', async () => {
  phone('phone-later');
  mockPermission = 'unknown';
  await render(<PushLifecycle />);
  await settle();
  expect(mockRequestPermission).not.toHaveBeenCalled();
  expect(mockRegister).not.toHaveBeenCalled();
  mockPermission = 'granted';
  await act(async () => announceNotificationsAllowed());
  await waitFor(() => expect(mockRegister).toHaveBeenCalledTimes(1));
});

test('turning the profile switch off unregisters the phone, and it stays off', async () => {
  phone('phone-off');
  const view = await render(<PushLifecycle />);
  await waitFor(() => expect(mockRegister).toHaveBeenCalledTimes(1));
  await settle();
  mockPreferences.notifications = false;
  await view.rerender(<PushLifecycle />);
  await waitFor(() => expect(mockUnregister).toHaveBeenCalledTimes(1));
  await act(async () => announceNotificationsAllowed());
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(1);
});

test('a guest is never registered', async () => {
  phone('phone-guest');
  mockGuest = true;
  await render(<PushLifecycle />);
  await settle();
  expect(mockRegister).not.toHaveBeenCalled();
});
