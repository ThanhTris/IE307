import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useActionsBeside } from '../../lib/useActionsBeside';
import { useTextScale } from '../../lib/textScale';

/** Narrowest width a name accepts before its button moves below it; a longer name wraps inside this. */
const NAME_WIDTH = 96;
const GAP = 8;

/**
 * A name with its one button: on the same line whenever the name keeps NAME_WIDTH (phones and tablets alike), under the
 * name only when it truly does not fit.
 */
export function NameWithAction({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const { v } = useTextScale();
  const { beside, onBodyLayout, onActionsLayout } = useActionsBeside(NAME_WIDTH, GAP);
  return <View testID="name-with-action" style={[styles.body, beside ? styles.bodyBeside : { gap: v(GAP) }]} onLayout={action ? onBodyLayout : undefined}>
    <View style={beside ? styles.textBeside : styles.text}>{children}</View>
    {action ? <View testID="name-with-action-button" style={[styles.action, beside && styles.actionBeside]} onLayout={onActionsLayout}>{action}</View> : null}
  </View>;
}

const styles = StyleSheet.create({
  body: { flex: 1, minWidth: 0 },
  bodyBeside: { flexDirection: 'row', alignItems: 'center', gap: GAP },
  text: { gap: 4 },
  textBeside: { flex: 1, minWidth: 0, gap: 4 },
  action: { alignSelf: 'flex-start', flexShrink: 0 },
  actionBeside: { alignSelf: 'center' },
});
