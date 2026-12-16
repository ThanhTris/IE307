import * as SecureStore from 'expo-secure-store';
import type { ReadResult, RoomSnapshot } from '../../../data/api/contracts';

/**
 * The room this installation was last inside and has not yet seen a result for (ADR-027, amended 2026-12-15). The
 * server's active-room lookup only returns open rooms, so without this a room that closes while the app is shut would
 * never be shown again.
 */
const KEY = 'gcd.room.pending.v1';
/** The room no longer exists for this person: nothing is left to show. Anything else may be temporary. */
const GONE = new Set(['NOT_MEMBER', 'ROOM_NOT_FOUND', 'ROOM_EXPIRED', 'ROOM_TERMINAL', 'CONTRACT_MISMATCH']);

/** Rooms announced in this run: a result that fails to load is not reopened on every return to Home. */
const announced = new Set<string>();

export async function rememberPendingRoom(userId: string, roomId: string): Promise<void> {
  announced.delete(`${userId}:${roomId}`);
  try { await SecureStore.setItemAsync(KEY, JSON.stringify({ userId, roomId })); } catch { /* the inbox still has the result */ }
}

/** With a room id, forgets only that room: opening an older result must not drop the room still in progress. */
export async function forgetPendingRoom(roomId?: string): Promise<void> {
  try {
    if (roomId && (await storedRoom())?.roomId !== roomId) return;
    await SecureStore.deleteItemAsync(KEY);
  } catch { /* it is checked again, and dropped, next time */ }
}

async function storedRoom(): Promise<{ userId?: unknown; roomId?: unknown } | null> {
  try { return JSON.parse(await SecureStore.getItemAsync(KEY) ?? 'null') as { userId?: unknown; roomId?: unknown } | null; } catch { return null; }
}

/** The remembered room once it has closed with a result to announce. It is forgotten when that result has loaded. */
export async function takeClosedRoom(
  repository: { getRoomSnapshot(roomId: string): Promise<ReadResult<RoomSnapshot>> }, userId: string,
): Promise<RoomSnapshot | undefined> {
  const stored = await storedRoom();
  const roomId = stored?.userId === userId && typeof stored.roomId === 'string' ? stored.roomId : undefined;
  if (!roomId) return undefined;
  const read = await repository.getRoomSnapshot(roomId).catch(() => undefined);
  if (!read) return undefined;
  if (!read.ok) {
    if (GONE.has(read.error.messageKey)) await forgetPendingRoom(roomId);
    return undefined;
  }
  const { state } = read.data;
  if (state === 'DECIDED' || state === 'NO_CONSENSUS') {
    const key = `${userId}:${roomId}`;
    if (announced.has(key)) return undefined;
    announced.add(key);
    return read.data;
  }
  if (state === 'CANCELLED' || state === 'EXPIRED') await forgetPendingRoom(roomId);
  return undefined;
}
