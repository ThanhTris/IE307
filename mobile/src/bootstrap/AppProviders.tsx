import { useEffect, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { flushErrorReports } from '../shared/errors/errorReport';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NotificationProvider } from '../shared/ui/feedback/NotificationBanner';
import { ToastProvider } from '../shared/ui/feedback/Toast';
import { AppFontProvider } from './AppFontProvider';
import { InboxBadgeProvider } from './InboxBadgeProvider';
import { RoomRepositoryProvider } from './RoomRepositoryProvider';
import { AppPreferencesProvider } from '../shared/lib/AppPreferences';

// GM-07/GM-25 mounts repository contracts here; the shell needs no auth/API configuration.
export function AppProviders({ children }: PropsWithChildren) {
  // Error reports that could not reach the server wait on the phone (ADR-030).
  // At launch and every time the app comes back to the front, so a report written offline goes out once the network is back.
  useEffect(() => {
    void flushErrorReports();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void flushErrorReports(); });
    return () => subscription.remove();
  }, []);
  return (
    <SafeAreaProvider>
      <AppFontProvider>
        <AppPreferencesProvider>
          <RoomRepositoryProvider>
            <ToastProvider><NotificationProvider><InboxBadgeProvider>{children}</InboxBadgeProvider></NotificationProvider></ToastProvider>
          </RoomRepositoryProvider>
        </AppPreferencesProvider>
      </AppFontProvider>
    </SafeAreaProvider>
  );
}
