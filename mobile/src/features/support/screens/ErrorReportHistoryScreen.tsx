import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppHeader, CollectionState, StatusNotice } from '../../../shared/ui';
import { CONTAINER_GUTTER, CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { radii, spacing, typography } from '../../../shared/theme/tokens';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { describeError } from '../../../shared/errors/describeError';
import { isValidErrorCode } from '../../../data/api/client/helpers';
import { loadReportHistory, refreshReportHistory, type ReportHistoryItem } from '../../../shared/errors/errorReportHistory';
import { ReportStatusBar, reportStatusLabel } from '../components/ReportStatusBar';

const pad = (value: number) => String(value).padStart(2, '0');
export function formatReportTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** What the person reported, in their words: the kind they chose, or the failure the app described. */
function reportTitle(item: ReportHistoryItem): string {
  if (item.errorCode === 'USER_REPORT') return 'Báo cáo người dùng';
  if (item.errorCode === 'USER_FEEDBACK') return 'Góp ý hoặc báo lỗi';
  return isValidErrorCode(item.errorCode) ? describeError({ messageKey: item.errorCode }).title : 'Báo lỗi';
}

type Props = {
  onBack: () => void;
  /** Injected in tests; the app asks the server through `refreshReportHistory`. */
  refresh?: typeof refreshReportHistory;
  load?: typeof loadReportHistory;
};

/** "Lịch sử báo lỗi": every report this phone sent in the last 30 days, with where it stands and the team's reply. */
export function ErrorReportHistoryScreen({ onBack, refresh = refreshReportHistory, load = loadReportHistory }: Props) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const [items, setItems] = useState<ReportHistoryItem[]>();
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(true);

  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const result = await refresh();
      setItems(result.items); setOffline(result.offline);
    } finally {
      setRefreshing(false);
    }
  }, [refresh]);

  useEffect(() => {
    let active = true;
    // What the phone already knows appears at once; the server's answer replaces it a moment later.
    void load().then(local => { if (active) setItems(current => current ?? local); });
    void refresh().then(result => {
      if (!active) return;
      setItems(result.items); setOffline(result.offline); setRefreshing(false);
    });
    return () => { active = false; };
  }, [load, refresh]);

  return <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
    <AppHeader variant="back" title="Lịch sử báo lỗi" centeredTitle hideDivider onPressBack={onBack} colors={colors} />
    {items === undefined ? <CollectionState state="loading" title="Đang tải lịch sử báo lỗi" colors={colors} />
      : <FlatList testID="report-history-list" data={items} keyExtractor={item => item.clientReportId}
        contentContainerStyle={styles.content} refreshing={refreshing} onRefresh={() => { void reload(); }}
        ListHeaderComponent={<View style={styles.intro}>
          <Text style={[typography.body, { color: colors.muted }]}>Các báo lỗi bạn đã gửi từ máy này, lưu 30 ngày. Kéo xuống để cập nhật trạng thái.</Text>
          {offline ? <StatusNotice title="Chưa cập nhật được trạng thái" message="Đang hiện trạng thái đã biết gần nhất. Kiểm tra mạng rồi thử lại." tone="warning" actionLabel="Thử lại" onAction={() => { void reload(); }} colors={colors} /> : null}
        </View>}
        ListEmptyComponent={<CollectionState state="empty" title="Chưa có báo lỗi nào"
          message="Khi bạn báo lỗi từ Trợ giúp, báo lỗi sẽ hiện ở đây cùng trạng thái xử lý." colors={colors} />}
        renderItem={({ item }) => <View testID={`report-${item.clientReportId}`} accessible accessibilityLabel={`${reportTitle(item)}, ${reportStatusLabel(item.status)}`}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.lineStrong }]}>
          <View style={styles.cardTop}>
            <Text accessibilityRole="header" style={[typography.bodyBold, styles.fill, { color: colors.text }]}>{reportTitle(item)}</Text>
            <Text style={[typography.caption, { color: colors.muted }]}>{formatReportTime(item.createdAt)}</Text>
          </View>
          {item.reportCode ? <Text selectable style={[typography.caption, { color: colors.muted }]}>{`Mã ${item.reportCode}`}</Text> : null}
          {item.note ? <Text style={[typography.body, { color: colors.text }]}>{item.note}</Text> : null}
          <ReportStatusBar status={item.status} colors={colors} />
          {item.status === 'queued' ? <Text style={[typography.caption, { color: colors.muted }]}>Báo lỗi sẽ tự gửi khi có mạng.</Text> : null}
          {item.status === 'unsent' ? <Text style={[typography.caption, { color: colors.warning }]}>Báo lỗi này chưa gửi được. Hãy gửi lại từ Trợ giúp hoặc gửi qua email.</Text> : null}
          {item.reply ? <View testID="report-reply" style={[styles.reply, { backgroundColor: colors.warm, borderColor: colors.line }]}>
            <Text style={[typography.caption, { color: colors.muted }]}>Phản hồi của nhóm</Text>
            <Text style={[typography.body, { color: colors.text }]}>{item.reply}</Text>
          </View> : null}
        </View>} />}
  </SafeAreaView>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  content: { flexGrow: 1, padding: CONTAINER_GUTTER, gap: spacing.md, ...CONTAINER_STYLE },
  intro: { gap: spacing.md, paddingBottom: spacing.xs },
  card: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.lg, gap: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  reply: { borderWidth: 1, borderRadius: radii.md, padding: spacing.md, gap: spacing.xs },
});
