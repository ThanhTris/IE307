import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { spacing, typography } from '../../../shared/theme/tokens';
import type { ThemeColors } from '../../../shared/theme/tokens';
import type { ReportStatus } from '../../../shared/errors/errorReportHistory';

const STEPS = ['Đã gửi', 'Đang xem xét', 'Đã xử lý'] as const;

/** How far a report has come, as a number of the three steps filled. A waiting report has not reached the first yet. */
const reached: Record<ReportStatus, number> = { queued: 0, unsent: 0, new: 1, seen: 2, fixed: 3, ignored: 3 };

/** The words that name the state, also read aloud: the last step says whether it was fixed or closed. */
export function reportStatusLabel(status: ReportStatus): string {
  return status === 'queued' ? 'Chờ gửi' : status === 'unsent' ? 'Chưa gửi được' : status === 'new' ? 'Đã gửi' : status === 'seen' ? 'Đang xem xét' : status === 'fixed' ? 'Đã sửa' : 'Đã đóng';
}

/** Three-step progress: Đã gửi, Đang xem xét, Đã xử lý (green when fixed, grey when closed without a fix). */
export function ReportStatusBar({ status, colors }: { status: ReportStatus; colors: ThemeColors }) {
  const filled = reached[status];
  const doneColor = status === 'ignored' ? colors.muted : colors.green;
  const stepColor = (index: number) => index >= filled ? colors.line : index === 2 ? doneColor : colors.green;
  const lastLabel = status === 'fixed' ? 'Đã sửa' : status === 'ignored' ? 'Đã đóng' : STEPS[2];
  return <View accessible accessibilityRole="progressbar"
    accessibilityLabel={`Trạng thái: ${reportStatusLabel(status)}${filled ? `, bước ${filled} trên 3` : ''}`}
    accessibilityValue={{ min: 0, max: 3, now: filled }} style={styles.root}>
    <View accessible={false} style={styles.track}>
      {STEPS.map((step, index) => <View key={step} testID={`report-step-${index}`} style={[styles.segment, { backgroundColor: stepColor(index) }]} />)}
    </View>
    <View accessible={false} style={styles.labels}>
      {STEPS.map((step, index) => <Text key={step} numberOfLines={2}
        style={[typography.caption, styles.label, index === 1 && styles.center, index === 2 && styles.end, { color: index < filled ? colors.text : colors.muted }]}>
        {index === 2 ? lastLabel : step}
      </Text>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  track: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 6, borderRadius: 3 },
  labels: { flexDirection: 'row', gap: 6 },
  label: { flex: 1 },
  center: { textAlign: 'center' },
  end: { textAlign: 'right' },
});
