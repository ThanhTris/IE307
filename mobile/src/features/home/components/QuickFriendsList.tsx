import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { NameWithAction } from '../../../shared/ui/layout/NameWithAction';
import { useTextScale } from '../../../shared/lib/textScale';
import { radii, spacing, type ThemeColors } from '../../../shared/theme/tokens';
import type { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export type QuickFriend = { id: string; label: string };
type TextStyleFor = ReturnType<typeof useAppFonts>['textStyle'];

const SHOWN = 3;

/** Kèo nhanh for large text: one friend per line with the full name, instead of a row of clipped avatars. */
export function QuickFriendsList({ friends, total, onSelect, onAll, onAdd, textStyle, colors }: {
  friends: QuickFriend[];
  total?: number;
  onSelect?: (id: string) => void;
  onAll: () => void;
  onAdd: () => void;
  textStyle: TextStyleFor;
  colors: ThemeColors;
}) {
  const styles = useScaledStyles(baseStyles);
  const { v, box } = useTextScale();
  return <View style={[styles.list, { gap: v(spacing.md) }]}>
    {friends.slice(0, SHOWN).map(friend => <Row key={friend.id} friend={friend} onSelect={onSelect} textStyle={textStyle} colors={colors} />)}
    <View style={styles.footer}>
      <Pressable accessibilityRole="button" accessibilityLabel="Tất cả bạn bè" onPress={onAll} style={[styles.link, box(48)]}>
        <Text style={[styles.linkText, { color: colors.link }, textStyle(600)]}>{total === undefined ? 'Xem tất cả' : `Xem tất cả (${total})`}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Thêm bạn" onPress={onAdd} style={[styles.link, box(48)]}>
        <Text style={[styles.linkText, { color: colors.link }, textStyle(600)]}>+ Thêm bạn</Text>
      </Pressable>
    </View>
  </View>;
}

function Row({ friend, onSelect, textStyle, colors }: {
  friend: QuickFriend;
  onSelect?: (id: string) => void;
  textStyle: TextStyleFor;
  colors: ThemeColors;
}) {
  const styles = useScaledStyles(baseStyles);
  const { scale, v, box } = useTextScale();
  const size = Math.round(40 * Math.min(scale, 1.35));
  return <View style={[styles.row, { paddingVertical: v(4) }]}>
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, borderColor: colors.line }]}>
      <Text style={[styles.initial, { color: colors.text }, textStyle(700)]}>{friend.label.slice(0, 1).toUpperCase()}</Text>
    </View>
    <NameWithAction action={onSelect ? <Pressable accessibilityRole="button" accessibilityLabel={`Rủ ${friend.label} ăn`} onPress={() => onSelect(friend.id)}
      style={({ pressed }) => [styles.pill, box(44), { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 }]}>
      <Text style={[styles.pillText, { color: colors.onPrimary }, textStyle(600)]}>Rủ ăn</Text>
    </Pressable> : null}>
      <Text style={[styles.name, { color: colors.text }, textStyle(600)]}>{friend.label}</Text>
    </NameWithAction>
  </View>;
}

const baseStyles = StyleSheet.create({
  list: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 18, lineHeight: 24 },
  name: { fontSize: 15, lineHeight: 21 },
  pill: { minHeight: 44, minWidth: 84, borderRadius: radii.pill, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontSize: 14, lineHeight: 20 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md },
  link: { minHeight: 48, justifyContent: 'center' },
  linkText: { fontSize: 14, lineHeight: 20 },
});
