import { previewOrRejoin } from '../../src/features/rooms/services/rejoinByCode';

const locked = { ok: false as const, error: { messageKey: 'ROOM_LOCKED' as const } };
const mine = { ok: true as const, data: { roomId: 'r1', code: 'ABC123', state: 'ROUND_2' } };

const repo = (preview: unknown, active: unknown) => ({
  previewJoin: jest.fn().mockResolvedValue(preview),
  getActiveRoom: jest.fn().mockResolvedValue(active),
}) as never;

test('own room code after round 1 goes back in', async () => {
  const rejoin = jest.fn();
  const result = await previewOrRejoin(repo(locked, mine), 'ABC123', () => true, rejoin);
  expect(rejoin).toHaveBeenCalledWith(mine.data);
  expect(result).toBe(locked);
});

test('nothing happens once the person has left the join screen', async () => {
  const rejoin = jest.fn();
  await previewOrRejoin(repo(locked, mine), 'ABC123', () => false, rejoin);
  expect(rejoin).not.toHaveBeenCalled();
});

test('another started room, or any other answer, is left alone', async () => {
  const rejoin = jest.fn();
  await previewOrRejoin(repo(locked, mine), 'ZZZ999', () => true, rejoin);
  await previewOrRejoin(repo({ ok: true, data: {} }, mine), 'ABC123', () => true, rejoin);
  expect(rejoin).not.toHaveBeenCalled();
});
