import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTextScale } from '../../lib/textScale';

/**
 * The buttons of a confirm dialog. Side by side they share the width; with large text they stack at full width,
 * the main action (the last button) on top, as Android does when two buttons no longer fit on one line. The stack moves
 * that button first in the tree rather than reversing the layout, so TalkBack also reaches it first. Each button keeps
 * its label on as few lines as the width allows instead of breaking it inside a half-width button.
 */
export function DialogActions({ children }: { children: ReactNode }) {
  // Large text already: two buttons side by side break their labels in half a line, so they stack.
  const { large: stack, v, h } = useTextScale();
  const buttons = Children.toArray(children).map(child => isValidElement<{ style?: StyleProp<ViewStyle> }>(child)
    ? cloneElement(child as ReactElement<{ style?: StyleProp<ViewStyle> }>, { style: stack ? styles.full : styles.half })
    : child);
  return <View testID="dialog-actions" style={[styles.row, stack && styles.stacked, { gap: stack ? v(10) : h(10) }]}>
    {stack ? buttons.reverse() : buttons}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  stacked: { flexDirection: 'column' },
  half: { flex: 1 },
  full: { alignSelf: 'stretch' },
});
