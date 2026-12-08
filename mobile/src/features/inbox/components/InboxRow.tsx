import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppIcon } from '../../../shared/ui';
import type { ThemeColors } from '../../../shared/theme/tokens';
import type { InboxItem } from '../../../data/api/contracts';
import { inboxRowContent, inboxTime } from '../services/inboxRow';

/**
 * One notification: avatar with a type badge, one sentence, the time on its own line. Actions sit to the right while the
 * sentence keeps at least `SENTENCE_WIDTH`; otherwise flex wrap moves them under the sentence.
 */
export function InboxRow({ item, colors, actions, problem }: { item: InboxItem; colors: ThemeColors; actions?: ReactNode; problem?: string }) {
  const content = inboxRowContent(item);
  const avatarColor = item.read ? colors.soft : colors.surface;
  return <View style={[styles.row, !item.read && { backgroundColor: colors.warm }]}>
    <View style={styles.avatarWrap}>
      <View style={[styles.avatar, { backgroundColor: avatarColor, borderColor: colors.line }]}>
        {content.initial
          ? <Text allowFontScaling={false} style={[styles.initial, { color: colors.text }]}>{content.initial}</Text>
          : <AppIcon name="meal" size={22} color={colors.text} />}
      </View>
      <View style={[styles.badge, { backgroundColor: content.muted ? colors.muted : colors.primary, borderColor: colors.bg }]}>
        <AppIcon name={content.badge} size={11} color={colors.onPrimary} strokeWidth={3} />
      </View>
    </View>
    <View style={styles.body}>
      <View style={styles.copy}>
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
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  </View>;
}

/** Narrowest width the sentence accepts before the buttons move below it. */
const SENTENCE_WIDTH = 220;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 12, paddingVertical: 14, borderRadius: 16 },
  avatarWrap: { width: 46, height: 46 },
  avatar: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: 'InterSemiBold', fontSize: 16, lineHeight: 22 },
  badge: { position: 'absolute', right: 0, bottom: 0, width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  copy: { flexGrow: 1, flexShrink: 1, flexBasis: SENTENCE_WIDTH, minWidth: 0, gap: 4 },
  sentence: { fontFamily: 'InterRegular', fontSize: 15, lineHeight: 21 },
  strong: { fontFamily: 'InterSemiBold' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  time: { fontFamily: 'InterRegular', fontSize: 12, lineHeight: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
