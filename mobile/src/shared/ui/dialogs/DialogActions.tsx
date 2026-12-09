import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTextScale } from '../../lib/textScale';

/**
 * The buttons of a confirm dialog. Side by side they share the width; with very large text they stack at full width,
 * the main action (the last button) on top, as Android does when two buttons no longer fit on one line. Each button
 * keeps its label on as few lines as the width allows instead of breaking it inside a half-width button.
 */
export function DialogActions({ children }: { children: ReactNode }) {
  const { huge, v, h } = useTextScale();
  return <View testID="dialog-actions" style={[styles.row, huge && styles.stacked, { gap: huge ? v(10) : h(10) }]}>
    {Children.map(children, child => isValidElement<{ style?: StyleProp<ViewStyle> }>(child)
      ? cloneElement(child as ReactElement<{ style?: StyleProp<ViewStyle> }>, { style: huge ? styles.full : styles.half })
      : child)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  stacked: { flexDirection: 'column-reverse' },
  half: { flex: 1 },
  full: { alignSelf: 'stretch' },
});
