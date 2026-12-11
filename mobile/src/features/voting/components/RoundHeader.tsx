import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * Header shared by the round screens and their skeletons: the title centred, round buttons on the right. One place for
 * its height, title style and button column, so a skeleton and the real screen never differ.
 */
export function RoundHeader({ title, colors, children }: { title: string; colors: { text: string }; children?: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  // With large text the balancing column is dropped and the title takes its space, so it never breaks mid-title.
  const largeText = useTextScale().large;
  return <View style={styles.header}>
    {largeText ? null : <View style={styles.side} />}
    <Text accessibilityRole="header" style={[styles.title, largeText && styles.titleLarge, { color: colors.text }]}>{title}</Text>
    <View style={[!largeText && styles.side, styles.actions]}>{children}</View>
  </View>;
}

const baseStyles = StyleSheet.create({
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center' },
  side: { width: 96 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 4 },
  title: { flex: 1, textAlign: 'center', fontFamily: 'InterBold', fontSize: 20, lineHeight: 28 },
  titleLarge: { textAlign: 'left' },
});
