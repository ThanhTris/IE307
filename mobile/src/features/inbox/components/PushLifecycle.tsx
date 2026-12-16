import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { useRoomRepository } from '../../../bootstrap/RoomRepositoryProvider';
import { useAppPreferences } from '../../../shared/lib/AppPreferences';
import { createNativePushService } from '../services/nativePush';
import { getActivePushDriver } from '../services/expoPushDriver';
import { onNotificationsAllowed } from '../services/pushRegistrationSignals';

/**
 * Mounted once in the root layout, for signed-in accounts (guests have no inbox).
 *
 * Registration follows the "Thông báo" switch in the profile: while it is on and the phone allows notifications, this
 * phone is registered; turning it off unregisters it (ADR-035). Tapping a push opens that item in the inbox; the
 * payload carries only its ID and nothing else in it is trusted.
 */
export function PushLifecycle() {
  const router = useRouter();
  const session = useRoomRepository();
  const { notifications, ready } = useAppPreferences();

  useEffect(() => {
    const repository = session.repository;
    const userId = repository.getCurrentUser()?.id;
    const identityRevision = (repository as typeof repository & { getIdentityRevision?: () => number }).getIdentityRevision?.() ?? 0;
    if (!userId || session.user?.isGuest || repository.getSessionStatus() !== 'active') return;
    let active = true;
    const isIdentityCurrent = () => repository.getSessionStatus() === 'active'
      && active
      && repository.getCurrentUser()?.id === userId
      && ((repository as typeof repository & { getIdentityRevision?: () => number }).getIdentityRevision?.() ?? 0) === identityRevision;
    const service = createNativePushService({
      driver: getActivePushDriver(),
      client: repository.getApiClient(),
      identityId: userId,
      isIdentityCurrent,
      refreshInbox: async eventId => {
        const restored = await repository.restoreSession();
        if (!isIdentityCurrent()) return false;
        const readable = restored.ok && (await repository.getApiClient().listPartnerInbox()).ok;
        if (!isIdentityCurrent()) return false;
        // A read that failed still opens the inbox, which says so and can be retried there: nothing else retries a tap.
        router.replace(`/inbox?openEventId=${eventId}${readable ? '' : '&notificationStatus=retry'}` as Href);
        return true;
      },
    });
    const unsubscribe = service.subscribe();
    return () => { active = false; unsubscribe(); };
  }, [router, session.repository, session.user?.id, session.user?.isGuest, session.status]);

  useEffect(() => {
    const repository = session.repository;
    const userId = repository.getCurrentUser()?.id;
    if (!ready || !userId || session.user?.isGuest || repository.getSessionStatus() !== 'active') return;
    let active = true;
    const service = createNativePushService({
      driver: getActivePushDriver(),
      client: repository.getApiClient(),
      identityId: userId,
      isIdentityCurrent: () => active && repository.getSessionStatus() === 'active' && repository.getCurrentUser()?.id === userId,
      refreshInbox: async () => undefined,
    });
    if (!notifications) {
      void service.stopIfRegistered();
      return () => { active = false; };
    }
    const register = () => { void service.registerIfAllowed(); };
    register();
    const stopAllowed = onNotificationsAllowed(register);
    // The person may have allowed notifications in the phone's Settings and come back.
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') register(); });
    return () => { active = false; stopAllowed(); foreground.remove(); };
  }, [notifications, ready, session.repository, session.user?.id, session.user?.isGuest, session.status]);

  return null;
}
