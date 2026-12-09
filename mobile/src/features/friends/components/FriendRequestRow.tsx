import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useActionsBeside } from '../../../shared/lib/useActionsBeside';
import type { ThemeColors } from '../../../shared/theme/tokens';
import { useTextScale } from '../../../shared/lib/textScale';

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
  const fit = useActionsBeside(TEXT_WIDTH, GAP);
  const { large } = useTextScale();
  const beside = !large && fit.beside;
  const buttons = <View testID="friend-request-actions" style={[styles.actions, beside && styles.actionsBeside, large && styles.actionsFull]} onLayout={fit.onActionsLayout}>{actions}</View>;
  return <View style={[styles.row, large && styles.rowLarge]}>
    {avatar}
    <View testID="friend-request-body" style={[styles.body, beside && styles.bodyBeside]} onLayout={fit.onBodyLayout}>
      <View style={[styles.copy, beside && styles.copyBeside]}>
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

const styles = StyleSheet.create({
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
