import { useState } from 'react';
import { getAppEnvironment } from '../../../shared/lib/appEnv';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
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
  return <AppButton testID="preview-crash-test-btn" label="Gửi lỗi thử (bản preview)" variant="text" onPress={() => setCrash(true)} colors={colors} />;
}
