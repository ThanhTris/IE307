import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppButton, AppHeader, IconBadge } from '../../../shared/ui';
import { ApiFeatureFrame } from '../../../shared/ui/layout/ApiFeatureFrame';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { radii, spacing, typography } from '../../../shared/theme/tokens';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { useTextScale } from '../../../shared/lib/textScale';

const copy = {
  friends: { title: 'Bạn bè', message: 'Đăng nhập để kết bạn và rủ hội thân đi ăn dễ hơn.', action: 'Đăng nhập', path: '/account/sign-in' },
  // Guest meals are already kept (ADR-034); linking an email keeps the same account, so they show up here.
  history: { title: 'Lịch sử', message: 'Liên kết email để xem lại các bữa đã chốt.', action: 'Liên kết email', path: '/account/link' },
};

export function GuestFeatureNotice({ feature, onNavigate, onHome, onBack }: {
  feature: keyof typeof copy;
  onNavigate: (path: string) => void;
  onHome: () => void;
  onBack?: () => void;
}) {
  const styles = useScaledStyles(baseStyles);
  const { large } = useTextScale();
  const { colors } = useShellTheme();
  const { title, message, action, path } = copy[feature];
  const header = <AppHeader onPressBrand={onHome} showFriends={false} showInbox={false} showProfile={false}
    allowTitleWrap hideDivider colors={{ ...colors, surface: colors.background }} />;
  return <ApiFeatureFrame active={feature} title={title} onNavigate={onNavigate} onHome={onHome} onBack={onBack} topBar={header}>
    <View style={styles.content}>
      <IconBadge size={80} iconSize={36} radius={radii.xl} name={feature} color={colors.primary} backgroundColor={colors.warm} />
      <Text accessibilityRole="header" style={[typography.titleLarge, { color: colors.text }]}>{title}</Text>
      <Text style={[typography.body, styles.message, !large && styles.messageNarrow, { color: colors.muted }]}>{message}</Text>
      <AppButton label={action} onPress={() => onNavigate(path)} colors={colors} />
    </View>
  </ApiFeatureFrame>;
}

const baseStyles = StyleSheet.create({
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  message: { textAlign: 'center' },
  messageNarrow: { maxWidth: 300 },
});
