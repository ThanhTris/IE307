import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useActionsBeside } from '../../../shared/lib/useActionsBeside';
import type { ThemeColors } from '../../../shared/theme/tokens';

/** One incoming friend request. The buttons go under the name unless the name keeps enough room beside them. */
export function FriendRequestRow({ avatar, name, caption, actions, colors }: {
  avatar: ReactNode;
  name: string;
  caption: string;
  actions: ReactNode;
  colors: ThemeColors;
}) {
  const { beside, onBodyLayout, onActionsLayout } = useActionsBeside(TEXT_WIDTH, GAP);
  return <View style={styles.row}>
    {avatar}
    <View testID="friend-request-body" style={[styles.body, beside && styles.bodyBeside]} onLayout={onBodyLayout}>
      <View style={[styles.copy, beside && styles.copyBeside]}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        <Text style={[styles.caption, { color: colors.muted }]}>{caption}</Text>
      </View>
      <View testID="friend-request-actions" style={[styles.actions, beside && styles.actionsBeside]} onLayout={onActionsLayout}>{actions}</View>
    </View>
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
});
