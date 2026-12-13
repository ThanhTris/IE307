import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useShellTheme } from '../../lib/useShellTheme';
import { useHelp } from '../../help/HelpContext';
import { recordLastFailure } from '../../errors/incident';
import { captureException } from '../../observability/crashReporting';
import { ErrorRecovery } from './ErrorRecovery';
import { spacing } from '../../theme/tokens';
import { useScaledStyles } from '../../lib/scaledStyles';

export type ErrorFallbackProps = {
  error: Error;
  retry: () => void | Promise<void>;
  /** Stable route/screen identifier for scrubbed crash context; never user text. */
  screen?: string;
};

/**
 * Route-level Error Boundary fallback (GM-62).
 * Reuses ErrorRecovery and the shared GM-65 Help/ReportErrorSheet entry without exposing raw stack traces.
 */
export function ErrorFallback({ error, retry, screen = 'root' }: ErrorFallbackProps) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme();
  const help = useHelp();

  useEffect(() => {
    captureException(error, { screen, action: 'render_boundary', errorCode: 'UNKNOWN_ERROR' });
    recordLastFailure({
      errorCode: 'UNKNOWN_ERROR',
      screen,
      action: 'render_boundary',
      occurredAt: new Date().toISOString(),
    });
  }, [error, screen]);

  return (
    <SafeAreaView testID="error-boundary-fallback" style={[styles.root, { backgroundColor: colors.background }]}>
      {/* The root boundary replaces the root layout, so it sets the status bar icons itself. */}
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={styles.body}>
        <ErrorRecovery
          variant="empty"
          heading="Màn hình gặp sự cố"
          note="Ứng dụng vừa gặp lỗi hiển thị. Bạn hãy thử tải lại màn hình này."
          actionLabel="Thử lại"
          onAction={() => { void retry(); }}
          onHelp={help ? () => help.open({ errorCode: 'UNKNOWN_ERROR', screen, action: 'render_boundary' }) : undefined}
          colors={colors}
        />
      </View>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg },
});
