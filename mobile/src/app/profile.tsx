import { useMemo, useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { useRoomRepository } from '../bootstrap/RoomRepositoryProvider';
import { ProfileScreen } from '../features/account';
import { createProfileHistorySettings } from '../features/account/services/profileHistorySettings';
import { RequireActiveSession } from '../features/auth/components/RequireActiveSession';
import { SignedOutRedirect } from '../features/auth/components/SignedOutRedirect';
import { createHistoryRepository } from '../features/history/services/historyRepository';
import { getDurableOutbox } from '../data/local/outbox';

export default function ProfileRoute() {
  const router = useRouter();
  const live = useRoomRepository();
  const [loggingOut, setLoggingOut] = useState(false);
  // Guests keep history too (ADR-034), so they also get the switch.
  const historySettings = useMemo(() => live.user
    ? createProfileHistorySettings(live.repository, createHistoryRepository(live.repository, undefined, getDurableOutbox()))
    : undefined,
  [live.repository, live.user]);
  const home = () => router.replace('/');

  // After local logout only the welcome screen is left in the stack.
  if (!live.isInitializing && live.status === 'empty' && live.issue === 'no-session') return <SignedOutRedirect />;
  if (loggingOut && !live.user) return null;

  return <RequireActiveSession
    onHome={home}
    onSignIn={() => {
      void live.logout().then(() => router.replace({ pathname: '/account/[flow]', params: { flow: 'sign-in' } }));
    }}
  >
    {live.user ? <ProfileScreen
      key={live.user.id + ':' + live.user.isGuest}
      user={live.user}
      account={live.account}
      canDeleteAccount={!!live.accountDeletion}
      historySettings={historySettings}
      onNavigate={path => { if (path !== '/profile') router.push(path as Href); }}
      onHome={home}
      onLogout={async () => {
        setLoggingOut(true);
        try { return await live.logout(); }
        finally { setLoggingOut(false); }
      }}
    /> : null}
  </RequireActiveSession>;
}
