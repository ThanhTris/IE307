import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon } from '../../../shared/ui/icons/AppIcon';
import { radii, spacing } from '../../../shared/theme/tokens';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

const links = ['Google Maps', 'TikTok', 'YouTube'];

/** Picture of the result screen; the real links appear only after the group has a winning dish. */
export function TutorialResultScene() {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.card, { backgroundColor: colors.warm }]}>
    <View style={[styles.circle, { backgroundColor: colors.surface }]}><AppIcon name="bowl" size={64} color={colors.text} strokeWidth={1.5} /></View>
    <Text style={[styles.name, { color: colors.text }, textStyle(700)]}>Phở bò</Text>
    <View style={styles.links}>
      {links.map(link => <View key={link} style={[styles.link, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <AppIcon name="external" size={16} color={colors.primary} />
        <Text style={[styles.label, { color: colors.text }, textStyle(600)]}>{link}</Text>
      </View>)}
    </View>
  </View>;
}
const baseStyles = StyleSheet.create({
  card: { borderRadius: radii.xl, padding: spacing.xl, alignItems: 'center', gap: spacing.md },
  circle: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 22, lineHeight: 30 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  label: { fontSize: 13, lineHeight: 19 },
});
