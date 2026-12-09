import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppIcon, type AppIconName } from '../../../shared/ui';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { radii, spacing, typography } from '../../../shared/theme/tokens';
import { keepLastWordsTogether, useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** A titled card of settings rows with a thin line between them. */
export function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { v } = useTextScale();
  const rows = Children.toArray(children);
  if (!rows.length) return null;
  return <View style={[styles.section, { gap: v(spacing.sm) }]}>
    {title ? <Text accessibilityRole="header" style={[typography.titleMedium, { color: colors.text }]}>{title}</Text> : null}
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      {rows.map((child, index) => <View key={index} style={index > 0 && [styles.divided, { borderColor: colors.line }]}>{child}</View>)}
    </View>
  </View>;
}

type RowProps = {
  icon: AppIconName;
  label: string;
  value?: string;
  /** Short second line, only when the row has a consequence the person must know. */
  note?: string;
  onPress?: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** Replaces the chevron, e.g. with a switch. */
  control?: ReactNode;
  role?: 'button' | 'link';
  hint?: string;
  testID?: string;
};

export function SettingsRow({ icon, label, value, note, onPress, disabled, danger, control, role = 'button', hint, testID }: RowProps) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const { width } = useWindowDimensions();
  const { large, huge, v, h, iconSize } = useTextScale();
  const room = { minHeight: v(56), paddingVertical: v(14), paddingHorizontal: h(spacing.lg), gap: h(spacing.md) };
  const stackValue = width <= 360 || large;
  const color = danger ? colors.danger : colors.text;
  const below = note ?? (stackValue ? value : undefined);
  const content = <>
    <AppIcon name={icon} size={iconSize(20)} color={danger ? colors.danger : colors.muted} />
    <View style={[styles.label, { gap: v(2) }]}>
      <Text style={[typography.body, { color }]}>{keepLastWordsTogether(label)}</Text>
      {below ? <Text style={[typography.caption, { color: colors.muted }]}>{below}</Text> : null}
    </View>
    {value && !stackValue ? <Text style={[typography.caption, { color: colors.muted }]}>{value}</Text> : null}
    {control ?? (danger ? null : <AppIcon name={role === 'link' ? 'external' : 'next'} size={18} color={colors.muted} />)}
  </>;
  // Very large text: the switch goes under the words (as iOS does at its accessibility sizes) instead of squeezing them.
  if (control && huge) return <View testID={testID} style={[room, { gap: v(10) }]}>
    <View style={[styles.row, { minHeight: 0, paddingHorizontal: 0, paddingVertical: 0, gap: h(spacing.md) }]}>
      <AppIcon name={icon} size={iconSize(20)} color={danger ? colors.danger : colors.muted} />
      <View style={[styles.label, { gap: v(2) }]}>
        <Text style={[typography.body, { color }]}>{keepLastWordsTogether(label)}</Text>
        {below ? <Text style={[typography.caption, { color: colors.muted }]}>{below}</Text> : null}
      </View>
    </View>
    <View style={{ paddingLeft: iconSize(20) + h(spacing.md), alignItems: 'flex-start' }}>{control}</View>
  </View>;
  if (control) return <View testID={testID} style={[styles.row, room]}>{content}</View>;
  return <Pressable testID={testID} accessibilityRole={role} accessibilityLabel={label} accessibilityHint={hint ?? value}
    accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.row, room, { opacity: pressed ? 0.7 : 1 }]}>
    {content}
  </Pressable>;
}

const baseStyles = StyleSheet.create({
  section: { gap: spacing.sm },
  card: { borderRadius: radii.lg, borderWidth: 1 },
  divided: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  label: { flex: 1, gap: 2 },
});
