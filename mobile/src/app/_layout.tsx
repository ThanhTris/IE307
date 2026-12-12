import { useEffect, useState } from 'react';
import { Stack, router, useSegments, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProviders } from '../bootstrap/AppProviders';
import { PushLifecycle } from '../features/inbox/components/PushLifecycle';
import { UpdateRequiredScreen } from '../features/release/screens/UpdateRequiredScreen';
import { checkMinimumVersionFromServer, type MinimumVersionDecision } from '../features/release/services/minimumVersion';
import { AppPreferencesProvider } from '../shared/lib/AppPreferences';
import { useShellTheme } from '../shared/lib/useShellTheme';
import { ToastProvider } from '../shared/ui/feedback/Toast';
import { EdgeSwipeBack } from '../shared/ui/layout/EdgeSwipeBack';
import { edgeSwipeBackEnabled } from '../bootstrap/edgeSwipeRoutes';
import { HelpProvider } from '../features/support/HelpProvider';
import { ErrorFallback } from '../shared/ui/feedback/ErrorFallback';
import { initCrashReporting } from '../shared/observability/crashReporting';

initCrashReporting();

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <AppPreferencesProvider>
        <ToastProvider>
          <HelpProvider segments={['root']} canOpenHistory={false}>
            <ErrorFallback error={error} retry={retry} screen="root" />
          </HelpProvider>
        </ToastProvider>
      </AppPreferencesProvider>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  return <AppProviders><RootNavigation /></AppProviders>;
}

function RootNavigation() {
  const { colors, dark } = useShellTheme();
  const segments = useSegments();
  const [updateGate, setUpdateGate] = useState<Extract<MinimumVersionDecision, { updateRequired: true }>>();

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void checkMinimumVersionFromServer({ signal: controller.signal }).then(decision => {
      if (active && decision.updateRequired) {
        setUpdateGate(decision);
      }
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  if (updateGate) {
    return (
      <>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <UpdateRequiredScreen
          currentVersion={updateGate.currentVersion}
          minimumVersion={updateGate.minimumVersion}
          updateUrl={updateGate.updateUrl}
          message={updateGate.message}
        />
      </>
    );
  }

  return (
    <HelpProvider segments={segments}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <PushLifecycle />
      {/* One swipe-back for every sub-page, from either edge (iOS's own left-edge swipe is off so the two never both fire). */}
      <EdgeSwipeBack enabled={edgeSwipeBackEnabled(segments)} onBack={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }}>
      <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false, animation: 'slide_from_right', animationDuration: 260, contentStyle: { backgroundColor: colors.background } }}>
        {/* Bottom-navigation tabs cross-fade; every other page slides in from the right. */}
        <Stack.Screen name="index" options={{ animation: 'fade', animationDuration: 200 }} />
        <Stack.Screen name="friends" options={{ animation: 'fade', animationDuration: 200 }} />
        <Stack.Screen name="history" options={{ animation: 'fade', animationDuration: 200 }} />
        <Stack.Screen name="profile" options={{ animation: 'fade', animationDuration: 200 }} />
        {/* The tutorial's practice card is swiped right for "Ăn được": iOS must not read that as going back. */}
        <Stack.Screen name="tutorial" options={{ gestureEnabled: false, fullScreenGestureEnabled: false }} />
      </Stack>
      </EdgeSwipeBack>
    </HelpProvider>
  );
}
