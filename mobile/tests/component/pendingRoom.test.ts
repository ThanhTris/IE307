import * as SecureStore from 'expo-secure-store';
import { forgetPendingRoom, rememberPendingRoom, takeClosedRoom } from '../../src/features/rooms/services/pendingRoom';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  jest.spyOn(SecureStore, 'getItemAsync').mockImplementation(async key => store.get(key) ?? null);
  jest.spyOn(SecureStore, 'setItemAsync').mockImplementation(async (key, value) => { store.set(key, value); });
  jest.spyOn(SecureStore, 'deleteItemAsync').mockImplementation(async key => { store.delete(key); });
});

const rooms = (answer: unknown) => ({ getRoomSnapshot: jest.fn(async () => answer as never) });
const inState = (state: string) => rooms({ ok: true, data: { roomId: 'room-1', state } });
const failing = (messageKey: string) => rooms({ ok: false, error: { messageKey } });

test.each(['DECIDED', 'NO_CONSENSUS'])('a room that closed as %s is announced until its result screen forgets it', async state => {
  await rememberPendingRoom('u1', 'room-1');
  await expect(takeClosedRoom(inState(state), 'u1')).resolves.toMatchObject({ roomId: 'room-1', state });
  await forgetPendingRoom();
  await expect(takeClosedRoom(inState(state), 'u1')).resolves.toBeUndefined();
});

test.each(['ROUND_1', 'ROUND_2', 'WAITING_2'])('an open room (%s) stays remembered and opens nothing', async state => {
  await rememberPendingRoom('u1', 'room-1');
  await expect(takeClosedRoom(inState(state), 'u1')).resolves.toBeUndefined();
  expect(store.size).toBe(1);
});

test.each([['CANCELLED', inState('CANCELLED')], ['NOT_MEMBER', failing('NOT_MEMBER')], ['ROOM_EXPIRED', failing('ROOM_EXPIRED')]])(
  '%s leaves nothing to announce', async (_name, repository) => {
    await rememberPendingRoom('u1', 'room-1');
    await expect(takeClosedRoom(repository, 'u1')).resolves.toBeUndefined();
    expect(store.size).toBe(0);
  });

test('a network error keeps the room for the next try', async () => {
  await rememberPendingRoom('u1', 'room-1');
  await expect(takeClosedRoom(failing('NETWORK_ERROR'), 'u1')).resolves.toBeUndefined();
  expect(store.size).toBe(1);
});

test('opening another room\'s result keeps the room still in progress', async () => {
  await rememberPendingRoom('u1', 'room-1');
  await forgetPendingRoom('room-older');
  expect(store.size).toBe(1);
  await forgetPendingRoom('room-1');
  expect(store.size).toBe(0);
});

test('another account never sees the remembered room', async () => {
  await rememberPendingRoom('u1', 'room-1');
  const repository = inState('DECIDED');
  await expect(takeClosedRoom(repository, 'u2')).resolves.toBeUndefined();
  expect(repository.getRoomSnapshot).not.toHaveBeenCalled();
});

test('a result that failed to load is not announced again in the same run', async () => {
  await rememberPendingRoom('u1', 'room-1');
  await expect(takeClosedRoom(inState('DECIDED'), 'u1')).resolves.toBeDefined();
  await expect(takeClosedRoom(inState('DECIDED'), 'u1')).resolves.toBeUndefined();
});
