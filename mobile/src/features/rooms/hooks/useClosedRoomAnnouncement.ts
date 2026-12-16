import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
import type { ReadResult, RoomSnapshot } from '../../../data/api/contracts';
import { takeClosedRoom } from '../services/pendingRoom';

/**
 * A room that closed while this person was away announces its result as soon as the screen is in front: on focus and
 * every time the app comes back to the foreground. One read runs at a time, so two events close together cannot open
 * the result twice.
 */
export function useClosedRoomAnnouncement(
  repository: { getRoomSnapshot(roomId: string): Promise<ReadResult<RoomSnapshot>> },
  userId: string | undefined,
  onClosed: (room: RoomSnapshot) => void,
): void {
  useFocusEffect(useCallback(() => {
    if (!userId) return undefined;
    let active = true, reading = false;
    const check = () => {
      if (reading) return;
      reading = true;
      void takeClosedRoom(repository, userId)
        .then(room => { if (active && room) onClosed(room); })
        .finally(() => { reading = false; });
    };
    check();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { active = false; subscription.remove(); };
  }, [userId, repository, onClosed]));
}
