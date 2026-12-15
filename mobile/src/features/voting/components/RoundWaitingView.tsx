import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppButton, IconBadge, WaitingSummary, type Palette } from '../../../shared/ui';
import { CountdownRing } from './CountdownRing';
import { CONTAINER_GUTTER, CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { useTextScale } from '../../../shared/lib/textScale';
import { SkeletonBlock } from '../../../shared/ui/feedback/SkeletonBlock';

/**
 * Shown after the ballot is sent: who has voted, the 60 s window, and the host's early finish. `finished` covers the
 * moment between the room ending (a dish or no consensus) and the result opening, so it no longer says the others are
 * still choosing; the words stay neutral because the room may have ended without a dish.
 */
export function RoundWaitingView({ pending, waiting, needsRoundTwo, finished = false, countdown, acknowledged, total, isHost, canFinish, onFinish, onRoundTwo, colors }: {
  pending: boolean; waiting: boolean; needsRoundTwo: boolean; finished?: boolean; countdown?: number | null;
  acknowledged: number; total: number; isHost: boolean; canFinish: boolean;
  onFinish?: () => void; onRoundTwo?: () => void; colors: Palette;
}) {
  const styles = useScaledStyles(baseStyles);
  const { large } = useTextScale();
  const counting = waiting && !pending && !finished;
  // Scrolls only when the pieces are taller than the space (a rotated phone); otherwise they stay centred.
  return <ScrollView showsVerticalScrollIndicator={false} testID="round-waiting-screen" style={styles.scroll} contentContainerStyle={styles.root}>
    {counting
      ? <CountdownRing seconds={countdown ?? null} colors={colors} />
      : pending
        ? <SkeletonBlock width={72} height={72} radius={36} style={styles.badge} colors={colors} />
        : <IconBadge size={72} iconSize={30} name={finished ? 'check' : needsRoundTwo ? 'next' : 'hourglass'} color={colors.primary} backgroundColor={colors.warm} style={styles.badge} />}
    <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
      {pending ? 'Đang gửi phiếu…' : finished ? 'Đã có kết quả' : needsRoundTwo && !waiting ? 'Sang vòng 2' : 'Đã gửi phiếu'}
    </Text>
    <Text style={[styles.body, !large && styles.bodyNarrow, { color: colors.muted }]}>
      {pending
        ? 'Giữ ứng dụng mở trong giây lát.'
        : finished
          ? 'Đang mở kết quả…'
          : needsRoundTwo && !waiting
          ? 'Nhóm chưa chốt được món ở vòng 1. Cùng chọn lọc ở vòng 2 nhé.'
          : 'Đang chờ các thành viên khác chọn xong.'}
    </Text>
    {counting ? <>
      <View style={styles.summary}>
        <WaitingSummary acknowledged={acknowledged} total={total}
          statusLabel={`${acknowledged}/${total} thành viên đã gửi phiếu`} colors={colors} />
      </View>
      {isHost && onFinish ? <AppButton testID="round-waiting-finish-btn" label={canFinish ? 'Chốt ngay' : `Chốt ngay (${acknowledged}/${total})`} disabled={!canFinish} onPress={onFinish} colors={colors} style={styles.button} /> : null}
    </> : null}
    {needsRoundTwo && !waiting && onRoundTwo ? <AppButton testID="round-waiting-round2-btn" label="Vào vòng 2" onPress={onRoundTwo} colors={colors} style={styles.button} /> : null}
  </ScrollView>;
}

const baseStyles = StyleSheet.create({
  scroll: { flex: 1 },
  root: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: CONTAINER_GUTTER, paddingVertical: 12, gap: 12, ...CONTAINER_STYLE },
  badge: { marginBottom: 4 },
  title: { fontFamily: 'InterBold', fontSize: 22, lineHeight: 30, textAlign: 'center' },
  body: { fontFamily: 'InterRegular', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  bodyNarrow: { maxWidth: 320 },
  summary: { alignSelf: 'stretch', marginTop: 8 },
  hint: { fontFamily: 'InterRegular', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: 4 },
});
