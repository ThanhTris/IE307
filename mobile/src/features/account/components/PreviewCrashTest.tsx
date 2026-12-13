import { useState } from 'react';
import { getAppEnvironment } from '../../../shared/lib/appEnv';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { triggerPreviewTestCrash } from '../../../shared/observability/crashReporting';
import { AppButton } from '../../../shared/ui';

/**
 * GM-62: makes one real render crash, so the recovery screen and the Sentry report (with source maps) can be checked on an
 * installed APK. Only the preview (staging) build shows it; the production builds handed over render nothing.
 */
export function PreviewCrashTest() {
  const { colors } = useShellTheme();
  const [crash, setCrash] = useState(false);
  if (getAppEnvironment() !== 'staging') return null;
  if (crash) throw new Error('GM-62 test crash from the preview build');
  return <>
    <AppButton testID="preview-crash-test-btn" label="Gửi lỗi thử (bản preview)" variant="text" onPress={() => setCrash(true)} colors={colors} />
    {/* The native crash kills the app; the report is sent on the next launch. Needs the preview profile's opt-in flag. */}
    {process.env.EXPO_PUBLIC_ALLOW_TEST_CRASH === '1' && <AppButton testID="preview-native-crash-btn" label="Crash native (bản preview)" variant="text" onPress={triggerPreviewTestCrash} colors={colors} />}
  </>;
}
