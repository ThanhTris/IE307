import { act, render } from '@testing-library/react-native';
import { RoomRepositoryProvider } from '../../src/bootstrap/RoomRepositoryProvider';
import type { RoomRepository } from '../../src/features/rooms/services/roomRepository';

afterEach(() => { jest.useRealTimers(); });

test('a session that could not be confirmed offline is retried while the app stays open', async () => {
  jest.useFakeTimers();
  const snapshot = { status: 'idle', issue: 'restore-unavailable', user: null };
  const restoreSession = jest.fn(async () => ({ ok: false }));
  const repository = {
    restoreSession,
    subscribeSession: () => () => undefined,
    getSessionSnapshot: () => snapshot,
  } as unknown as RoomRepository;

  const view = await render(<RoomRepositoryProvider repository={repository}><></></RoomRepositoryProvider>);
  expect(restoreSession).toHaveBeenCalledTimes(1);
  await act(async () => { await jest.advanceTimersByTimeAsync(20_000); });
  expect(restoreSession).toHaveBeenCalledTimes(3);

  await view.unmount();
  await jest.advanceTimersByTimeAsync(20_000);
  expect(restoreSession).toHaveBeenCalledTimes(3);
});
