import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { radii, spacing } from '../../../shared/theme/tokens';
import { AppIcon } from '../../../shared/ui';
import { resultPanel } from './resultPanel';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** How well the group agreed on the winner, and why this dish was chosen. */
export function MatchTierNote({ label, reason }: { label: string; reason: string }) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme(), { textStyle } = useAppFonts();
  return <View testID="match-tier-note" accessible accessibilityLabel={`Mức đồng thuận: ${label}. ${reason}`} style={[styles.note, { backgroundColor: colors.soft, borderColor: resultPanel(colors, dark).border }]}>
    <AppIcon name="friends" size={20} color={colors.link} />
    <View style={styles.body}>
      <Text style={[styles.label, { color: colors.text }, textStyle(700)]}>{label}</Text>
      <Text style={[styles.reason, { color: colors.text }, textStyle(400)]}>{reason}</Text>
    </View>
  </View>;
}
const baseStyles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderWidth: 1, borderRadius: radii.lg, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  body: { flex: 1, gap: 2 },
  label: { fontSize: 16, lineHeight: 24 },
  reason: { fontSize: 13, lineHeight: 19 },
});
