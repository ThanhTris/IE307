import { createLiveDishSetupGateway } from '../../src/features/context/services/liveDishSetupGateway';
import { emptyPreferences } from '../../src/features/context/services/dishSetup';
import type { RoomRepository } from '../../src/features/rooms/services/roomRepository';

const userId = '11111111-1111-4111-8111-111111111111';
const room = { id: '22222222-2222-4222-8222-222222222222', code: 'GCD234', version: 3, state: 'LOBBY' as const };
const cuisine = '33333333-3333-4333-8333-333333333333';

jest.mock('../../src/data/api/responseGuards', () => ({
  ...jest.requireActual('../../src/data/api/responseGuards'),
  isCanonicalRoomSnapshot: () => true,
}));

function harness(defaultsWrite: unknown) {
  let saved: Record<string, unknown> = {};
  const dispatch = jest.fn(async (command: string, payload: Record<string, unknown>) => {
    if (command === 'updatePreferences') {
      saved = payload.preferences as Record<string, unknown>;
      return { ok: true, data: { accepted: true } };
    }
    return defaultsWrite;
  });
  const repository = {
    getCurrentUser: () => ({ id: userId }),
    getRoomSnapshot: async () => ({ ok: true, data: { roomId: room.id, code: room.code, state: 'LOBBY', version: room.version, ownPreferences: saved } }),
    getHistoryConsent: async () => ({ ok: true, data: { personal: false, group: false } }),
    getDefaultPreferences: async () => ({ ok: true, data: { revision: 4, preferences: {} } }),
    dispatchDishSession: dispatch,
  } as unknown as RoomRepository;
  const write = () => createLiveDishSetupGateway(repository).write({
    kind: 'preferences',
    requestId: 'taste-1',
    room,
    preferences: { ...emptyPreferences(false), cuisineIds: [cuisine] },
    changedFields: ['cuisineIds'],
  });
  return { dispatch, write };
}

test('a saved taste becomes the account default, at the revision the server has', async () => {
  const { dispatch, write } = harness({ ok: true, data: { accepted: true } });
  await expect(write()).resolves.toMatchObject({ ok: true });
  const [, payload] = dispatch.mock.calls.find(([command]) => command === 'updateDefaultPreferences')!;
  expect(payload.expectedRevision).toBe(4);
  expect(Object.keys(payload.preferences as object).sort())
    .toEqual(['avoidRecent', 'budget', 'categoryIds', 'cuisineIds', 'flavor', 'temperature']);
});

test('a refused default write does not fail the room save', async () => {
  const { write } = harness({ ok: false, error: { messageKey: 'VERSION_CONFLICT' } });
  await expect(write()).resolves.toMatchObject({ ok: true });
});
