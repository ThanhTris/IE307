import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon } from '../../../shared/ui/icons/AppIcon';
import { radii, spacing } from '../../../shared/theme/tokens';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

const dishes = ['Phở bò', 'Cơm tấm sườn', 'Bún bò Huế'];

/** Practice list for round 2: one example dish can be ticked at a time. */
export function TutorialRoundTwoScene() {
  const styles = useScaledStyles(baseStyles);
  const { box } = useTextScale();
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  const [removed, setRemoved] = useState<string>();
  return <View style={styles.root}>
    {dishes.map(dish => {
      const ticked = removed === dish;
      return <Pressable key={dish} accessibilityRole="checkbox" accessibilityLabel={`Loại ${dish}`} accessibilityState={{ checked: ticked }}
        onPress={() => setRemoved(ticked ? undefined : dish)}
        style={[styles.row, box(60, 14), { backgroundColor: colors.surface, borderColor: ticked ? colors.danger : colors.line }]}>
        <View style={[styles.box, { borderColor: ticked ? colors.danger : colors.muted, backgroundColor: ticked ? colors.danger : 'transparent' }]}>
          {ticked ? <AppIcon name="check" size={18} scaleWith="box" color={colors.onPrimary} /> : null}
        </View>
        <Text style={[styles.name, { color: ticked ? colors.danger : colors.text }, ticked && styles.struck, textStyle(600)]}>{dish}</Text>
      </Pressable>;
    })}
  </View>;
}
const baseStyles = StyleSheet.create({
  root: { gap: spacing.sm },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1.5, borderRadius: radii.xl, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 16, lineHeight: 22 },
  struck: { textDecorationLine: 'line-through' },
});
