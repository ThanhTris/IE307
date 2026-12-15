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

export async function rememberPendingRoom(userId: string, roomId: string): Promise<void> {
  try { await SecureStore.setItemAsync(KEY, JSON.stringify({ userId, roomId })); } catch { /* the inbox still has the result */ }
}

export async function forgetPendingRoom(): Promise<void> {
  try { await SecureStore.deleteItemAsync(KEY); } catch { /* it is checked again, and dropped, next time */ }
}

async function pendingRoomId(userId: string): Promise<string | undefined> {
  try {
    const value = JSON.parse(await SecureStore.getItemAsync(KEY) ?? 'null') as { userId?: unknown; roomId?: unknown } | null;
    return value?.userId === userId && typeof value.roomId === 'string' ? value.roomId : undefined;
  } catch { return undefined; }
}

/** The remembered room once it has closed with a result to announce. Its result screen forgets it, so it opens once. */
export async function takeClosedRoom(
  repository: { getRoomSnapshot(roomId: string): Promise<ReadResult<RoomSnapshot>> }, userId: string,
): Promise<RoomSnapshot | undefined> {
  const roomId = await pendingRoomId(userId);
  if (!roomId) return undefined;
  const read = await repository.getRoomSnapshot(roomId).catch(() => undefined);
  if (!read) return undefined;
  if (!read.ok) {
    if (GONE.has(read.error.messageKey)) await forgetPendingRoom();
    return undefined;
  }
  const { state } = read.data;
  if (state === 'DECIDED' || state === 'NO_CONSENSUS') return read.data;
  if (state === 'CANCELLED' || state === 'EXPIRED') await forgetPendingRoom();
  return undefined;
}
