import { StyleSheet, View } from 'react-native';
import { Text } from '../forms/ScaledText';
import { useShellTheme } from '../../lib/useShellTheme';
import { spacing, typography } from '../../theme/tokens';
import { AppButton } from '../buttons/AppButton';
import { AppIcon } from '../icons/AppIcon';
import { IconBadge } from '../icons/IconBadge';
import type { ComponentThemeProps } from '../types';
import { HelpLink } from './ErrorRecovery';
import { ToastNotice, toastPalette } from './Toast';
import { useScaledStyles } from '../../lib/scaledStyles';
import { useTextScale } from '../../lib/textScale';

/**
 * A state of the page.
 * - `tone="error"` without `actionLabel`: transient red toast.
 * - `tone="error"` with `actionLabel`: friendly centered Empty-Error state on the page (no duplicate toast).
 * - anything else (empty, loading, closed, needs a step): plain centred text on the page, no card and no toast.
 */
export function StatusNotice({
  title,
  message,
  tone,
  actionLabel,
  onAction,
  onHelp,
  colors,
}: ComponentThemeProps & {
  title: string;
  message?: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
  onHelp?: () => void;
}) {
  const styles = useScaledStyles(baseStyles);
  const { large } = useTextScale();
  const { colors: themeColors } = useShellTheme();
  const activeColors = colors ?? themeColors;
  const button = actionLabel ? <AppButton label={actionLabel} variant="secondary" onPress={onAction} colors={activeColors} /> : null;
  if (tone === 'error') {
    if (!button) return <ToastNotice title={title} message={message} tone="error" />;
    return <View accessibilityRole="summary" accessibilityLiveRegion="polite" style={styles.emptyError}>
      <IconBadge size={58} iconSize={26} name="warning" color={activeColors.warning} backgroundColor={activeColors.warm} style={styles.badge} iconTestID="status-notice-icon" />
      <Text accessibilityRole="header" style={[typography.titleMedium, styles.title, { color: activeColors.text }]}>{title}</Text>
      {message ? <Text style={[typography.body, styles.message, !large && styles.messageNarrow, { color: activeColors.muted }]}>{message}</Text> : null}
      <View style={styles.action}>{button}</View>
      {onHelp ? <HelpLink onPress={onHelp} colors={activeColors} /> : null}
    </View>;
  }
  // Page states keep the app green for "info"; the blue belongs to the floating toast only.
  const accent = !tone ? activeColors.muted : tone === 'info' ? activeColors.primary : toastPalette[tone].accent;
  return <View accessibilityRole="summary" accessibilityLiveRegion="polite" style={styles.root}>
    {tone ? <AppIcon name={tone} size={22} color={accent} /> : null}
    <Text accessibilityRole="header" style={[styles.plainTitle, { color: activeColors.text }]}>{title}</Text>
    {message ? <Text style={[styles.plainMessage, { color: activeColors.muted }]}>{message}</Text> : null}
    {button ? <View style={styles.action}>{button}</View> : null}
  </View>;
}

const baseStyles = StyleSheet.create({
  root: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  emptyError: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl, paddingHorizontal: spacing.md },
  badge: { marginBottom: 4 },
  title: { textAlign: 'center' },
  message: { textAlign: 'center' },
  messageNarrow: { maxWidth: 320 },
  plainTitle: { fontFamily: 'InterSemiBold', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  plainMessage: { fontFamily: 'InterRegular', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  action: { alignSelf: 'stretch', marginTop: 6 },
});
