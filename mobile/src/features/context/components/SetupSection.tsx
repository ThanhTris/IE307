import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * A titled block of the setup screens. The title sits close to what it names and further from the block above (the
 * frame spaces the blocks), and both gaps grow with the text, so large text does not run together.
 */
export function SetupSection({ title, required = false, children }: { title: string; required?: boolean; children: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { large, v } = useTextScale();
  return <View style={{ gap: v(10) }}>
    <Text accessibilityRole="header" accessibilityLabel={title} style={[styles.heading, large && styles.headingLarge, { color: colors.text }, textStyle(700)]}>
      {title}{required ? <Text style={{ color: colors.danger }}> *</Text> : null}
    </Text>
    {children}
  </View>;
}

const baseStyles = StyleSheet.create({
  heading: { fontSize: 17, lineHeight: 24 },
  // Android grows a fixed line height less than the letters, which cuts stacked accents such as in "Ẩ".
  headingLarge: { lineHeight: undefined },
});
