import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppButton, AppIcon, FormField, IconBadge } from '../../../shared/ui';
import { PreferenceChoice } from '../../../shared/ui/forms/PreferenceChoice';
import { ToastHost, useToast } from '../../../shared/ui/feedback/Toast';
import { FOCUSED_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { overlayColors, radii, spacing, typography } from '../../../shared/theme/tokens';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import type { ComponentThemeProps } from '../../../shared/ui/types';
import { describeError } from '../../../shared/errors/describeError';
import { clearLastFailure } from '../../../shared/errors/incident';
import { HelpTopics } from './HelpTopics';
import { useTextScale } from '../../../shared/lib/textScale';
import {
  SUPPORT_EMAIL, buildErrorReport, reportSummary, sendErrorReport, supportMailUrl,
  type ErrorReport, type ReportContext, type SendResult,
} from '../../../shared/errors/errorReport';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { ScaledSwitch } from '../../../shared/ui/forms/ScaledSwitch';

/** `bug`: something broke. `user`: someone is being abusive (Google Play requires a way to report people). */
type Kind = 'bug' | 'user';
const KINDS = [{ id: 'bug', label: 'Báo lỗi' }, { id: 'user', label: 'Báo cáo người dùng' }];

type Props = ComponentThemeProps & {
  /** The failure to get help with; `undefined` keeps the screen closed. */
  context: ReportContext | undefined;
  /** Latest reportable failure recorded in memory when the person opens Help from Profile. */
  recentFailure?: ReportContext;
  onClose: () => void;
  /** Opens "Lịch sử báo lỗi"; the sheet closes itself first. */
  onOpenHistory?: () => void;
  send?: typeof sendErrorReport;
};

/** After a failure: the report form. Opened from Profile: short answers first, then the same form. */
export function ReportErrorSheet({ context, recentFailure, onClose, onOpenHistory, send = sendErrorReport }: Props) {
  const { dark } = useShellTheme();
  const styles = useScaledStyles(baseStyles);
  if (!context) return null;
  // A sheet over a veil, not a whole screen: tapping the veil above it closes it, like every other dialog.
  return <Modal testID="help-center" visible transparent animationType="slide" onRequestClose={onClose}>
    <SafeAreaProvider>
      <View style={[styles.veil, { backgroundColor: dark ? overlayColors.dark : overlayColors.light }]}>
        <Pressable testID="help-center-dismiss" accessibilityRole="button" accessibilityLabel="Đóng" importantForAccessibility="no" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={styles.panel}>
          <HelpCenter context={context} recentFailure={recentFailure} onClose={onClose} onOpenHistory={onOpenHistory} send={send} />
        </View>
      </View>
      <ToastHost />
    </SafeAreaProvider>
  </Modal>;
}

function HelpCenter({ context, recentFailure, onClose, onOpenHistory, send }: Props & { context: ReportContext; send: typeof sendErrorReport }) {
  const styles = useScaledStyles(baseStyles);
  const { box, large, huge } = useTextScale();
  const { colors } = useShellTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const openedByPerson = context.errorCode === 'USER_FEEDBACK';
  const failure = !openedByPerson ? context : recentFailure && recentFailure.errorCode !== 'USER_FEEDBACK' ? recentFailure : undefined;
  const [writing, setWriting] = useState(!openedByPerson);
  const [kind, setKind] = useState<Kind>('bug');
  const [attach, setAttach] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SendResult>();
  const report = useRef<ErrorReport | undefined>(undefined);

  const attached = kind === 'bug' && attach ? failure : undefined;
  const activeContext: ReportContext = attached
    ?? { errorCode: kind === 'user' ? 'USER_REPORT' : 'USER_FEEDBACK', screen: context.screen, occurredAt: context.occurredAt };
  const failureDesc = failure && failure.errorCode !== 'USER_FEEDBACK' && failure.errorCode !== 'USER_REPORT'
    ? describeError({ messageKey: failure.errorCode }) : undefined;
  const missingNote = !attached && !note.trim();
  const reportCode = result?.status === 'sent' ? result.reportCode : undefined;
  const delivered = result?.status === 'sent' || result?.status === 'queued';

  /** A different kind or attachment is a different report; otherwise the server would keep the first payload. */
  const change = (apply: () => void) => { report.current = undefined; apply(); };

  /** The same problem keeps one report id across retries, email and copy, so the server stores it once. */
  const current = async (urgent: boolean) => {
    const built = await buildErrorReport(activeContext, note, urgent);
    const previous = report.current;
    const next = previous ? { ...built, clientReportId: previous.clientReportId, urgent: urgent || previous.urgent } : built;
    report.current = next;
    return next;
  };

  const sendInApp = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const outcome = await send(await current(false));
      setResult(outcome);
      if (outcome.status === 'sent' || outcome.status === 'queued') {
        if (attached) clearLastFailure();
      } else {
        toast?.show({ title: outcome.reason === 'RATE_LIMITED' ? 'Bạn đã gửi nhiều lần, thử lại sau' : 'Chưa gửi được, hãy gửi qua email', tone: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  const openEmail = async () => {
    const url = supportMailUrl(await current(true), reportCode);
    try {
      await Linking.openURL(url);
    } catch {
      await Clipboard.setStringAsync(SUPPORT_EMAIL);
      toast?.show({ title: 'Máy chưa có ứng dụng email', message: `Đã chép địa chỉ ${SUPPORT_EMAIL}.`, tone: 'warning' });
    }
  };

  const copyCode = async () => {
    await Clipboard.setStringAsync(reportSummary(await current(false), reportCode));
    toast?.show({ title: 'Đã sao chép mã', tone: 'success' });
  };

  const title = writing ? 'Báo lỗi' : 'Trợ giúp';
  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.line }];
  return <View style={[styles.root, { backgroundColor: colors.background }]}>
    <View style={[styles.header, { borderBottomColor: colors.line }]}>
      <Text accessibilityRole="header" style={[typography.titleMedium, styles.fill, { color: colors.text }]}>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose}
        style={({ pressed }) => [styles.closeBtn, { backgroundColor: colors.soft, opacity: pressed ? 0.7 : 1 }]}>
        <AppIcon name="close" size={20} color={colors.text} scaleWith="title" />
      </Pressable>
    </View>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.fill}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom }]} keyboardShouldPersistTaps="handled">
        {delivered ? <View style={styles.success}>
          <IconBadge size={72} iconSize={32} name={result?.status === 'sent' ? 'success' : 'hourglass'} color={result?.status === 'sent' ? colors.primary : colors.warning} backgroundColor={colors.warm} />
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[typography.titleMedium, styles.center, { color: colors.text }]}>
            {result?.status === 'sent' ? 'Đã gửi, cảm ơn bạn' : 'Đã lưu, sẽ gửi khi có mạng'}
          </Text>
          {result?.status === 'queued' ? <Text style={[typography.body, styles.center, { color: colors.muted }]}>
            Báo lỗi sẽ tự động gửi ngay khi có kết nối mạng.
          </Text> : null}
          {reportCode ? <Pressable accessibilityRole="button" accessibilityLabel={`Sao chép mã báo lỗi ${reportCode}`}
            onPress={() => { void copyCode(); }} style={[styles.pill, box(44), { backgroundColor: colors.soft, borderColor: colors.line }]}>
            <Text style={[typography.bodyBold, { color: colors.text }]}>{reportCode}</Text>
            <AppIcon name="copy" size={16} color={colors.primary} />
          </Pressable> : null}
          <AppButton label="Xong" onPress={onClose} colors={colors} style={styles.fullWidth} />
          {onOpenHistory ? <AppButton label="Xem trạng thái báo lỗi" variant="text" onPress={onOpenHistory} colors={colors} /> : null}
          {result?.status === 'queued' ? <AppButton label="Gửi qua email nếu cần gấp" variant="text" onPress={() => { void openEmail(); }} colors={colors} /> : null}
        </View> : !writing ? <>
          <View style={card}><HelpTopics colors={colors} /></View>
          {onOpenHistory ? <AppButton label="Lịch sử báo lỗi" variant="secondary" onPress={onOpenHistory} colors={colors} /> : null}
          {/* dangerStrong: the dark theme's danger is too pale under a white label. */}
          <AppButton label="Báo lỗi" variant="danger" onPress={() => setWriting(true)} colors={{ ...colors, danger: colors.dangerStrong }} />
        </> : <>
          <PreferenceChoice options={KINDS} selectedId={kind} disabled={busy} layout={large ? 'stack' : 'wrap'}
            onSelect={id => change(() => setKind(id as Kind))} colors={colors} />
          {kind === 'bug' && failure ? <View style={[styles.attachRow, huge && styles.attachRowHuge, { backgroundColor: colors.warm, borderColor: colors.line }]}>
            {huge ? <>
              <View style={styles.attachTop}>
                <AppIcon name="warning" size={20} color={colors.warning} />
                <ScaledSwitch accessibilityLabel="Gửi kèm thông tin lỗi gần nhất" value={attach} disabled={busy}
                  onValueChange={next => change(() => setAttach(next))} trackColor={{ false: colors.line, true: colors.primary }} thumbColor={colors.switchThumb} />
              </View>
              <View style={styles.attachCopy}>
                <Text style={[typography.bodyBold, { color: colors.text }]}>Gửi kèm thông tin lỗi vừa gặp</Text>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {failureDesc ? `${failureDesc.title} — ${failureDesc.message}` : 'Đính kèm ngữ cảnh kỹ thuật của màn hình hiện tại.'}
                </Text>
              </View>
            </> : <>
              <View style={styles.fill}>
                <Text style={[typography.bodyBold, { color: colors.text }]}>Gửi kèm thông tin lỗi vừa gặp</Text>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {failureDesc ? `${failureDesc.title} — ${failureDesc.message}` : 'Đính kèm ngữ cảnh kỹ thuật của màn hình hiện tại.'}
                </Text>
              </View>
              <ScaledSwitch accessibilityLabel="Gửi kèm thông tin lỗi gần nhất" value={attach} disabled={busy}
                onValueChange={next => change(() => setAttach(next))} trackColor={{ false: colors.line, true: colors.primary }} thumbColor={colors.switchThumb} />
            </>}
          </View> : null}
          <FormField label="Mô tả vấn đề" value={note} onChangeText={setNote} maxLength={500} editable={!busy} multiline
            placeholder={kind === 'user' ? 'Tên người đó và việc đã xảy ra' : attached ? 'Bạn đang làm gì? (không bắt buộc)' : 'Chuyện gì đã xảy ra?'}
            colors={colors} />
          <AppButton label="Gửi" loading={busy} disabled={missingNote}
            accessibilityHint={missingNote ? 'Hãy mô tả vấn đề trước' : undefined}
            onPress={() => { void sendInApp(); }} colors={colors} />
          <AppButton label="Gửi qua email" variant="text" disabled={busy} onPress={() => { void openEmail(); }} colors={colors} />
          <Text style={[typography.caption, styles.center, { color: colors.muted }]}>Không gửi mật khẩu hay mã xác minh.</Text>
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </View>;
}

const baseStyles = StyleSheet.create({
  veil: { flex: 1, justifyContent: 'flex-end' },
  // 90% of the screen: the strip above it is the veil that closes the sheet.
  panel: { height: '90%', borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, overflow: 'hidden' },
  root: { flex: 1 },
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, ...FOCUSED_STYLE },
  closeBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.lg, gap: spacing.lg, ...FOCUSED_STYLE },
  card: { borderWidth: 1, borderRadius: radii.xl, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  center: { textAlign: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  success: { alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.xxxl },
  pill: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radii.pill, paddingHorizontal: spacing.lg },
  attachRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radii.lg, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  attachRowHuge: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.sm },
  attachTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  attachCopy: { gap: spacing.xs },
});
