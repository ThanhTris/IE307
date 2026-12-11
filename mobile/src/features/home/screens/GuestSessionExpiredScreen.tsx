import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, IconBadge } from '../../../shared/ui';
import { HomeFlowFrame } from '../components/HomeFlowFrame';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { useTextScale } from '../../../shared/lib/textScale';

export function GuestSessionExpiredScreen({ onReset, onHome }: { onReset: () => Promise<boolean>; onHome: () => void }) {
  const styles = useScaledStyles(baseStyles);
  const { large } = useTextScale();
  const { colors } = useShellTheme();
  const { textStyle } = useAppFonts();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const reset = async () => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(false);
    let success = false;
    try { success = await onReset(); } catch { /* Show the same recoverable state without exposing errors. */ }
    if (!mounted.current) return;
    if (!success) { locked.current = false; setBusy(false); setError(true); }
  };
  return <HomeFlowFrame title="Phiên khách" onHome={() => { if (!locked.current) onHome(); }} busy={busy}>
    <View style={styles.message}>
      <IconBadge size={92} iconSize={38} name="hourglass" color={colors.primary} backgroundColor={colors.warm} borderColor={colors.line} borderWidth={2} />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }, textStyle(700)]}>Phiên khách đã hết hạn</Text>
      <Text style={[styles.description, !large && styles.descriptionNarrow, { color: colors.muted }, textStyle(400)]}>Nhập tên để tiếp tục dùng ứng dụng.</Text>
    </View>
    {error ? <ToastNotice title="Chưa xóa được phiên cũ" message="Hãy thử lại trước khi nhập tên cho phiên mới." tone="error" /> : null}
    <View style={styles.spacer} />
    <AppButton label="Nhập tên" onPress={() => { void reset(); }} loading={busy} textStyle={textStyle(600)} colors={colors} />
  </HomeFlowFrame>;
}

const baseStyles = StyleSheet.create({
  message: { alignItems: 'center', paddingTop: 77 },
  title: { fontSize: 25, lineHeight: 32, textAlign: 'center', marginTop: 36 },
  description: { fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 20 },
  descriptionNarrow: { maxWidth: 336 },
  spacer: { flexGrow: 1, minHeight: 32 },
});
