import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRoomRepository } from '../../bootstrap/RoomRepositoryProvider';
import { RequireActiveSession } from '../../features/auth/components/RequireActiveSession';
import { DishSetupFlow } from '../../features/context/screens/DishSetupFlow';
import { createLiveDishSetupGateway } from '../../features/context/services/liveDishSetupGateway';
import { leaveAfterFailure } from '../../features/support/leaveAfterFailure';
import { queueReady } from '../../features/rooms/services/readyQueue';
import { createDurableRequestId } from '../../features/rooms/services/roomRepository';
import type { SetupRoom } from '../../features/context/services/dishSetup';

/**
 * One setup flow for everyone.
 * - Host, new room: /room/setup → room settings → own preferences.
 * - Host, existing room: /room/setup?roomId=…&stage=setup (edit settings from the lobby).
 * - Member: /room/setup?roomId=…&stage=preferences → own preferences only.
 */
export default function DishSetupRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ roomId?: string; stage?: string; invite?: string }>();
  const invitees = useMemo(() => typeof params.invite === 'string' && params.invite ? params.invite.split(',') : [], [params.invite]);
  const roomId = typeof params.roomId === 'string' && params.roomId ? params.roomId : undefined;
  const initialStage = roomId && params.stage === 'preferences' ? 'preferences' : 'setup';
  const live = useRoomRepository();
  const guest = useRef(live.user?.isGuest === true);
  useEffect(() => { if (live.user) guest.current = live.user.isGuest === true; }, [live.user]);
  const back = () => router.dismissTo('/');
  // Friends picked during setup are invited from the lobby once the room exists.
  // Editing an existing room was opened from its lobby, which is still underneath: go back to it instead of stacking a second one.
  const toLobby = (room: SetupRoom, inviteeIds: string[]) => roomId
    ? router.dismissTo({ pathname: '/room/lobby', params: { roomId: room.id } })
    : router.replace({ pathname: '/room/lobby', params: inviteeIds.length && !roomId ? { roomId: room.id, invite: inviteeIds.join(',') } : { roomId: room.id } });
  const gateway = useMemo(() => createLiveDishSetupGateway(live.repository, roomId), [live.repository, roomId]);
  // While a member picks their taste they are "still choosing" (ADR-028); leaving the screen makes them ready again
  // (saving already did). The server only accepts this in the lobby.
  const repository = live.repository;
  useEffect(() => {
    if (!roomId || initialStage !== 'preferences') return;
    void queueReady(repository, roomId, false);
    return () => { void queueReady(repository, roomId, true); };
  }, [repository, roomId, initialStage]);
  const generateRequestId = useCallback(() => createDurableRequestId('setup'), []);
  return (
    <RequireActiveSession onHome={back}>
      <DishSetupFlow
        key={`${roomId ?? 'new'}-${initialStage}-${live.user?.id ?? 'unknown'}`}
        gateway={gateway}
        initialStage={initialStage}
        requestId={generateRequestId}
        onExit={back}
        onFailureExit={exit => leaveAfterFailure(router, exit, { screen: 'room/setup', scope: 'room', isGuest: guest.current })}
        onLobby={toLobby}
        initialInvitees={live.user?.isGuest ? undefined : invitees}
        canInviteFriends={!live.user?.isGuest}
      />
    </RequireActiveSession>
  );
}
