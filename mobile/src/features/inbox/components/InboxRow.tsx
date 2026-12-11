import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppIcon } from '../../../shared/ui';
import { useActionsBeside } from '../../../shared/lib/useActionsBeside';
import type { ThemeColors } from '../../../shared/theme/tokens';
import type { InboxItem } from '../../../data/api/contracts';
import { inboxRowContent, inboxTime } from '../services/inboxRow';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * One notification: avatar with a type badge, one sentence, the time on its own line. Actions sit to the right only when
 * the sentence still keeps `SENTENCE_WIDTH` beside them; otherwise they go under the sentence, aligned with it. With
 * large text they take a full line of their own, each button half of it.
 */
export function InboxRow({ item, colors, actions, problem }: { item: InboxItem; colors: ThemeColors; actions?: ReactNode; problem?: string }) {
  const styles = useScaledStyles(baseStyles);
  const content = inboxRowContent(item);
  const avatarColor = item.read ? colors.soft : colors.surface;
  const fit = useActionsBeside(SENTENCE_WIDTH, GAP);
  const { large, huge, v, h } = useTextScale();
  const beside = !large && !!actions && fit.beside;
  const buttons = actions ? <View testID="inbox-row-actions" style={[styles.actions, { gap: h(8) }, beside && styles.actionsBeside, large && styles.actionsFull, huge && styles.actionsStacked, large && { marginTop: v(4) }]} onLayout={fit.onActionsLayout}>{actions}</View> : null;
  return <View style={[styles.row, { gap: h(12), paddingHorizontal: h(12), paddingVertical: v(14) }, large && styles.rowLarge, large && { rowGap: v(10) }, !item.read && { backgroundColor: colors.warm }]}>
    <View style={styles.avatarWrap}>
      <View style={[styles.avatar, { backgroundColor: avatarColor, borderColor: colors.line }]}>
        {content.initial
          ? <Text style={[styles.initial, { color: colors.text }]}>{content.initial}</Text>
          : <AppIcon name="meal" size={22} color={colors.text} />}
      </View>
      <View style={[styles.badge, { backgroundColor: content.muted ? colors.muted : colors.primary, borderColor: colors.bg }]}>
        <AppIcon name={content.badge} size={11} scaleWith="box" color={colors.onPrimary} strokeWidth={3} />
      </View>
    </View>
    <View testID="inbox-row-body" style={[styles.body, beside && styles.bodyBeside]} onLayout={actions ? fit.onBodyLayout : undefined}>
      <View style={[styles.copy, { gap: v(4) }, beside && styles.copyBeside]}>
        <Text style={[styles.sentence, { color: colors.text }]}>
          {content.parts.map((part, index) => part.strong
            ? <Text key={index} style={styles.strong}>{part.text}</Text>
            : part.text)}
        </Text>
        <View style={styles.meta}>
          {!item.read ? <View accessible accessibilityLabel="Chưa đọc" style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
          <Text style={[styles.time, { color: colors.muted }]}>{inboxTime(item.createdAt)}</Text>
        </View>
        {problem ? <Text style={[styles.time, { color: colors.warning }]}>{problem}</Text> : null}
      </View>
      {large ? null : buttons}
    </View>
    {large ? buttons : null}
  </View>;
}

/** Narrowest width the sentence accepts before the buttons move below it. */
const SENTENCE_WIDTH = 220;
const GAP = 10;

const baseStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 12, paddingVertical: 14, borderRadius: 16 },
  avatarWrap: { width: 46, height: 46 },
  avatar: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: 'InterSemiBold', fontSize: 16, lineHeight: 22 },
  badge: { position: 'absolute', right: 0, bottom: 0, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: GAP },
  bodyBeside: { flexDirection: 'row', alignItems: 'center' },
  copy: { minWidth: 0, gap: 4 },
  copyBeside: { flex: 1 },
  sentence: { fontFamily: 'InterRegular', fontSize: 15, lineHeight: 21 },
  strong: { fontFamily: 'InterSemiBold' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  time: { fontFamily: 'InterRegular', fontSize: 12, lineHeight: 18 },
  actions: { alignSelf: 'flex-start', flexShrink: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionsBeside: { alignSelf: 'center' },
  rowLarge: { flexWrap: 'wrap' },
  actionsFull: { width: '100%', flexWrap: 'nowrap' },
  actionsStacked: { flexDirection: 'column' },
});
