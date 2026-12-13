import { onNotificationsAllowed } from '../../src/features/inbox/services/pushRegistrationSignals';
import { createPermissionService } from '../../src/features/permissions/services/appPermissions';

let mockAnswer: 'granted' | 'denied' = 'granted';
jest.mock('../../src/features/inbox/services/expoPushDriver', () => ({
  getActivePushDriver: () => ({
    availability: () => 'available',
    getPermissionStatus: async () => 'unknown',
    requestPermission: async () => mockAnswer,
  }),
}));
jest.mock('../../src/features/rooms/services/joinLinks', () => ({ NativeQrScannerAdapter: class {} }));

test.each([['granted', 1], ['denied', 0]] as const)('allowing notifications is announced once, a %s answer %i time(s)', async (answer, calls) => {
  mockAnswer = answer;
  const listener = jest.fn();
  const stop = onNotificationsAllowed(listener);
  expect(await createPermissionService().ensure('notifications')).toBe(answer);
  expect(listener).toHaveBeenCalledTimes(calls);
  stop();
});
