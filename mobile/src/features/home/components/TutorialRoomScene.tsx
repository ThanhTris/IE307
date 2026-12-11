import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon } from '../../../shared/ui/icons/AppIcon';
import { radii, spacing } from '../../../shared/theme/tokens';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** Picture of the two ways into a room; the heading and line above carry the meaning for TalkBack. */
export function TutorialRoomScene() {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.root}>
    <View style={styles.tiles}>
      <View style={[styles.tile, { backgroundColor: colors.primary }]}>
        <AppIcon name="plus" size={36} color={colors.onPrimary} />
        <Text style={[styles.label, { color: colors.onPrimary }, textStyle(700)]}>Tạo phòng</Text>
      </View>
      <View style={[styles.tile, { backgroundColor: colors.warm }]}>
        <AppIcon name="join" size={36} color={colors.text} />
        <Text style={[styles.label, { color: colors.text }, textStyle(700)]}>Tham gia phòng</Text>
      </View>
    </View>
    <View style={[styles.code, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <AppIcon name="qr" size={28} color={colors.text} />
      <Text style={[styles.digits, { color: colors.text }, textStyle(700)]}>ABC 123</Text>
      <AppIcon name="share" size={24} color={colors.muted} />
    </View>
  </View>;
}
const baseStyles = StyleSheet.create({
  root: { gap: spacing.lg },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, minHeight: 140, borderRadius: radii.xl, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  label: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  code: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.lg, borderWidth: 1, borderRadius: radii.xl, padding: spacing.lg },
  digits: { fontSize: 22, lineHeight: 30, letterSpacing: 2 },
});
