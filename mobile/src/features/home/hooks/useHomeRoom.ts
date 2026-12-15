import { useCallback } from 'react';
import type { RoomSnapshot } from '../../../data/api/contracts';
import { useRead } from '../../rooms/hooks/useRoomEntry';
import type { RoomEntryReceipt, RoomEntryRepository } from '../../rooms/services/roomEntry';

/** Every open state can be entered again by a member of the room (ADR-027, amended 2026-12-15). */
export const resumableRoom = (room: RoomSnapshot) =>
  ['LOBBY', 'ROUND_1', 'WAITING_1', 'VOTING', 'ROUND_2', 'WAITING_2'].includes(room.state);

export function useHomeRoom(repository: RoomEntryRepository, receipt: Pick<RoomEntryReceipt, 'roomId'> & Partial<RoomEntryReceipt> | null | undefined, userId?: string, enabled = true, revision = 0) {
  const roomId = receipt?.roomId;
  const code = receipt?.code;
  const version = receipt?.version;
  const load = useCallback(async () => {
    if (!enabled || !userId) return { ok: false as const, error: { messageKey: 'AUTH_REQUIRED' as const } };
    const result = await repository.getRoomSnapshot(roomId!);
    if (!result.ok) return result;
    const room = result.data;
    if (room.roomId !== roomId || (code !== undefined && room.code !== code) || room.version < (version ?? 0)) {
      return { ok: false as const, error: { messageKey: 'MALFORMED_RESPONSE' as const } };
    }
    if (!room.members.some(member => member.userId === userId)) {
      return { ok: false as const, error: { messageKey: 'NOT_MEMBER' as const } };
    }
    return result;
  }, [repository, roomId, code, version, userId, enabled]);
  const room = useRead(load, enabled && !!roomId && !!userId, revision);
  const active = !!room.data && resumableRoom(room.data);
  const unavailable = room.error === 'ROOM_NOT_FOUND' || room.error === 'ROOM_EXPIRED' || room.error === 'ROOM_TERMINAL' || room.error === 'NOT_MEMBER';
  return { ...room, active, unavailable, blocksEntry: !!receipt && (room.loading || active || (!!room.error && !unavailable)) };
}
