import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppIcon } from '../../../shared/ui';
import { spacing, typography } from '../../../shared/theme/tokens';
import type { ThemeColors } from '../../../shared/theme/tokens';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** Short answers that match the app's current rules. Update them when a rule changes. */
export const HELP_TOPICS: readonly (readonly [question: string, answer: string])[] = [
  ['Làm sao vào phòng của bạn bè?', 'Ở Trang chủ chọn Tham gia phòng, rồi nhập mã mời hoặc quét mã QR chủ phòng gửi.'],
  ['Sao chủ phòng chưa bắt đầu được?', 'Phòng cần ít nhất 2 người và mọi người đã chọn xong khẩu vị.'],
  ['Bình chọn thế nào?', 'Vòng 1, mỗi món chọn Muốn ăn, Ăn được hoặc Không ăn; món có người chọn Không ăn không thể thắng. Nếu chưa chốt được, vòng 2 bạn chọn bỏ bớt món không muốn.'],
  ['Quên mật khẩu thì làm sao?', 'Ở màn Đăng nhập bấm Quên mật khẩu?, nhập email rồi nhập mã được gửi tới email đó.'],
  ['Tìm quán bán món vừa chốt ở đâu?', 'Ở màn Kết quả bấm Mở Google Maps để tìm quán cho món thắng. App không dùng vị trí của bạn.'],
];

export function HelpTopics({ colors }: { colors: ThemeColors }) {
  const styles = useScaledStyles(baseStyles);
  const { box } = useTextScale();
  const [open, setOpen] = useState<string>();
  return <View>
    {HELP_TOPICS.map(([question, answer], index) => {
      const expanded = open === question;
      return <View key={question} style={[index > 0 && styles.topic, { borderColor: colors.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={question} accessibilityState={{ expanded }}
          onPress={() => setOpen(expanded ? undefined : question)} style={[styles.question, box(48)]}>
          <Text style={[typography.body, styles.questionText, { color: colors.text }]}>{question}</Text>
          <View style={expanded ? styles.chevronOpen : undefined}>
            <AppIcon name="down" size={18} color={colors.muted} />
          </View>
        </Pressable>
        {expanded ? <Text style={[typography.body, styles.answer, { color: colors.muted }]}>{answer}</Text> : null}
      </View>;
    })}
  </View>;
}

const baseStyles = StyleSheet.create({
  topic: { borderTopWidth: StyleSheet.hairlineWidth },
  question: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  questionText: { flex: 1 },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  answer: { paddingBottom: spacing.md },
});
