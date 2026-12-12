import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Text } from '../forms/ScaledText';
import { radii, spacing, typography } from '../../theme/tokens';
import { AppIcon, type AppIconName } from '../icons/AppIcon';
import type { ComponentThemeProps } from '../types';
import { INLINE_ICON_MAX, MAX_TEXT_SCALE, maxTextScale, useTextScale } from '../../lib/textScale';
import { useScaledStyles } from '../../lib/scaledStyles';

export type AppButtonProps = ComponentThemeProps & {
  label: string;
  onPress?: () => void;
  /** `text` and `dangerText` are tappable words (no box) for secondary and destructive-secondary actions. */
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'text' | 'dangerText';
  /** Where a text variant sits in its row; boxed variants always stretch. */
  align?: 'start' | 'center' | 'end';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  icon?: AppIconName;
  iconTintColor?: string;
  iconLayout?: 'inline' | 'stacked';
  iconSize?: number;
  textStyle?: TextStyle;
  /** Cap on how far the label follows the system text size, for labels that must stay on one line. */
  labelMaxScale?: number;
  /** Keep the label on one line (shrinks slightly) at the normal sizes; with large text it wraps instead of shrinking. */
  singleLine?: boolean;
  testID?: string;
};

export function AppButton({
  label,
  singleLine,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  accessibilityHint,
  style,
  colors,
  icon,
  iconTintColor,
  iconLayout = 'inline',
  iconSize = 24,
  textStyle,
  labelMaxScale,
  align = 'center',
  testID,
}: AppButtonProps) {
  const styles = useScaledStyles(baseStyles);
  const asText = variant === 'text' || variant === 'dangerText';
  // Bigger words get a bigger button: height, room above and below the label, and the icon all grow with the text.
  const { box, large, scale } = useTextScale();
  // The icon grows exactly as much as its own label. A label bigger than body text stops growing near 30dp (Trang chủ's
  // 18dp "Tạo phòng"), so its icon stops with it instead of ending up far bigger than the words.
  const labelSize = StyleSheet.flatten([baseStyles.buttonText, textStyle])?.fontSize ?? typography.bodyBold.fontSize;
  const iconGrowth = Math.max(1, Math.min(MAX_TEXT_SCALE, scale, labelMaxScale ?? maxTextScale(labelSize)));
  const drawnIcon = iconSize > INLINE_ICON_MAX ? iconSize : Math.round(iconSize * iconGrowth);
  // Where the theme has its own grey for a button that cannot be pressed (or is busy), it is shown solid instead of faded.
  const inactive = Boolean(disabled || loading) && (variant === 'primary' || variant === 'danger')
    && colors !== undefined && colors.disabledFill !== colors.primary;
  const background = inactive
    ? colors?.disabledFill
    : variant === 'primary'
      ? colors?.primary
      : variant === 'danger'
        ? colors?.dangerStrong
        : variant === 'secondary'
          ? colors?.secondaryFill
          : colors?.soft;
  // A red button keeps a white label in both themes: `onPrimary` is dark green on the dark theme's bright green.
  const foreground = inactive ? colors?.onDisabled : variant === 'danger' ? '#FFFFFF' : variant === 'primary' ? colors?.onPrimary
    : variant === 'text' ? colors?.link : variant === 'dangerText' ? colors?.danger : colors?.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        box(asText ? 48 : 52),
        {
          backgroundColor:
            pressed && variant === 'primary'
              ? colors?.primaryPressed
              : pressed && variant === 'secondary'
                ? colors?.soft
                : background,
          borderColor: inactive ? colors?.lineStrong : variant === 'secondary' ? colors?.secondaryLine : colors?.line,
          opacity: inactive ? 1 : disabled || loading ? 0.55 : pressed && variant === 'danger' ? 0.65 : 1,
        },
        variant === 'secondary' && styles.buttonSecondary,
        asText && [styles.textButton, { alignSelf: TEXT_ALIGN[align], backgroundColor: 'transparent', opacity: disabled || loading ? 0.5 : pressed ? 0.6 : 1 }],
        icon && iconLayout === 'stacked' ? styles.iconButtonStacked : undefined,
        style,
      ]}
    >
      {icon && !loading ? <AppIcon testID="app-button-icon" name={icon} size={drawnIcon} scaleWith="none" color={iconTintColor ?? foreground} /> : null}
      <Text
        textBreakStrategy="balanced"
        maxFontSizeMultiplier={labelMaxScale}
        {...(singleLine && !large ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 } : null)}
        style={[
          styles.buttonText,
          asText && styles.textLabel,
          icon && iconLayout === 'stacked' ? styles.iconButtonText : undefined,
          { color: foreground },
          textStyle,
        ]}
      >
        {loading ? 'Đang xử lý…' : label}
      </Text>
    </Pressable>
  );
}

const TEXT_ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end' } as const;

const baseStyles = StyleSheet.create({
  // Still a 48dp target, only without the box.
  textButton: { minHeight: 48, borderWidth: 0, borderRadius: radii.sm },
  textLabel: { paddingHorizontal: spacing.sm },
  button: { minHeight: 52, borderRadius: radii.md, justifyContent: 'center', alignItems: 'stretch', borderWidth: 1 },
  buttonSecondary: { borderWidth: 1 },
  // The button itself keeps the minimum height and centres its label. A tall Text box with textAlignVertical only
  // works on Android: on iOS the label sat at the top of the box, so it looked pushed up.
  buttonText: {
    ...typography.bodyBold,
    paddingHorizontal: spacing.lg,
    textAlign: 'center',
  },
  iconButtonStacked: { alignItems: 'center', gap: spacing.md },
  iconButtonText: { minHeight: 0, paddingHorizontal: 0, paddingVertical: 0 },
});
