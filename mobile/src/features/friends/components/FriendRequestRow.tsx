import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useActionsBeside } from '../../../shared/lib/useActionsBeside';
import type { ThemeColors } from '../../../shared/theme/tokens';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * One incoming friend request, laid out like an inbox invitation: buttons under the name unless the name keeps enough
 * room beside them; with large text they take a full line, each button half of it.
 */
export function FriendRequestRow({ avatar, name, caption, actions, colors }: {
  avatar: ReactNode;
  name: string;
  caption: string;
  actions: ReactNode;
  colors: ThemeColors;
}) {
  const styles = useScaledStyles(baseStyles);
  const fit = useActionsBeside(TEXT_WIDTH, GAP);
  const { large, v, h } = useTextScale();
  const beside = !large && fit.beside;
  const buttons = <View testID="friend-request-actions" style={[styles.actions, { gap: h(8) }, beside && styles.actionsBeside, large && styles.actionsFull, large && { marginTop: v(4) }]} onLayout={fit.onActionsLayout}>{actions}</View>;
  return <View style={[styles.row, { gap: h(12), paddingVertical: v(12) }, large && styles.rowLarge, large && { rowGap: v(10) }]}>
    {avatar}
    <View testID="friend-request-body" style={[styles.body, beside && styles.bodyBeside]} onLayout={fit.onBodyLayout}>
      <View style={[styles.copy, { gap: v(4) }, beside && styles.copyBeside]}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        <Text style={[styles.caption, { color: colors.muted }]}>{caption}</Text>
      </View>
      {large ? null : buttons}
    </View>
    {large ? buttons : null}
  </View>;
}

/** Narrowest width the name accepts before the buttons move below it. */
const TEXT_WIDTH = 220;
const GAP = 10;

const baseStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10 },
  body: { flex: 1, minWidth: 0, gap: GAP },
  bodyBeside: { flexDirection: 'row', alignItems: 'center' },
  copy: { minWidth: 0, gap: 4 },
  copyBeside: { flex: 1 },
  name: { fontFamily: 'InterSemiBold', fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: 'InterRegular', fontSize: 12, lineHeight: 18 },
  actions: { alignSelf: 'flex-start', flexShrink: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionsBeside: { alignSelf: 'center' },
  rowLarge: { flexWrap: 'wrap' },
  actionsFull: { width: '100%', flexWrap: 'nowrap' },
});
