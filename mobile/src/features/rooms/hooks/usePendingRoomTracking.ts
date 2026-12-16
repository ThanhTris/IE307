import { useEffect } from 'react';
import { rememberPendingRoom } from '../services/pendingRoom';

const inside = new Set(['/room/lobby', '/room/vote', '/room/final-round']);

/** Follows the room screens and remembers the room while inside it. The result screen forgets it once loaded. */
export function usePendingRoomTracking(pathname: string, userId: string | undefined, roomId: string | undefined) {
  useEffect(() => {
    if (inside.has(pathname) && userId && roomId) void rememberPendingRoom(userId, roomId);
  }, [pathname, userId, roomId]);
}
