import { useEffect } from 'react';
import { forgetPendingRoom, rememberPendingRoom } from '../services/pendingRoom';

const inside = new Set(['/room/lobby', '/room/vote', '/room/final-round']);
const finished = new Set(['/room/result', '/room/no-consensus']);

/** Follows the room screens: remembers the room while inside it, forgets it once its result screen is reached. */
export function usePendingRoomTracking(pathname: string, userId: string | undefined, roomId: string | undefined) {
  useEffect(() => {
    if (finished.has(pathname)) { if (roomId) void forgetPendingRoom(roomId); }
    else if (inside.has(pathname) && userId && roomId) void rememberPendingRoom(userId, roomId);
  }, [pathname, userId, roomId]);
}
