import { useCallback, useState } from 'react';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { AppState } from 'react-native';
import { takeClosedRoom } from '../features/rooms/services/pendingRoom';
import { resumeHref } from '../features/home/services/resumeRoom';
import { HomeScreen } from '../features/home/screens/HomeScreen';
import { useRoomRepository } from '../bootstrap/RoomRepositoryProvider';
import { clearIncident } from '../shared/errors/incident';
import { isPermissionsOnboarded } from '../features/permissions/services/permissionsOnboarding';

export default function IndexRoute() {
  const router = useRouter();
  const live = useRoomRepository();
  const [roomRevision, setRoomRevision] = useState(0);
  useFocusEffect(useCallback(() => { setRoomRevision(value => value + 1); }, []));

  // Ask once on this installation. The user ID is only for migrating an old flag.
  const [onboarding, setOnboarding] = useState<{ userId: string; done: boolean }>();
  const userId = live.status === 'active' ? live.user?.id : undefined;
  // A room that closed while this person was away announces its result as soon as Home is in front.
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let active = true, reading = false;
    // One read at a time: a focus and an AppState event close together must not push the result twice.
    const check = () => {
      if (reading) return;
      reading = true;
      void takeClosedRoom(live.repository, userId).then(room => { if (active && room) router.push(resumeHref(room)); }).finally(() => { reading = false; });
    };
    check();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { active = false; subscription.remove(); };
  }, [userId, live.repository, router]));
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let active = true;
    void isPermissionsOnboarded(userId).then(done => { if (active) setOnboarding({ userId, done }); });
    return () => { active = false; };
  }, [userId]));
  if (userId && onboarding?.userId === userId && !onboarding.done) return <Redirect href="/welcome-permissions" />;

  if (!live.isInitializing && live.status === 'empty' && live.issue === 'no-session' && !live.user) return <Redirect href="/welcome" />;

  return (
    <HomeScreen
      repository={live.repository}
      liveSession={live}
      roomRevision={roomRevision}
      onCreate={() => { clearIncident(); router.push('/room/create'); }}
      onJoin={() => { clearIncident(); router.push('/room/join'); }}
      onResume={() => router.push('/continue-session')}
      onReturnToRoom={room => router.replace(resumeHref(room))}
      onFriends={() => router.push('/friends')}
      onQuickInvite={friendUserId => router.push({ pathname: '/room/setup', params: { invite: friendUserId } })}
      onHistory={() => router.push('/history')}
      onInbox={() => router.push('/inbox')}
      onProfile={() => router.push('/profile')}
      onSignIn={() => {
        void live.logout().then(() => router.replace({ pathname: '/account/[flow]', params: { flow: 'sign-in' } }));
      }}
      onGuestSignIn={() => router.push('/account/sign-in')}
      onTutorial={() => router.push('/tutorial')}
    />
  );
}
