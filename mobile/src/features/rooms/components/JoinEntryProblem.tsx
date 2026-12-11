import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { ErrorCode } from '../../../data/api/contracts';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, IconBadge, HelpLink, type AppIconName } from '../../../shared/ui';
import { describeError } from '../../../shared/errors/describeError';
import { useHelp } from '../../../shared/help/HelpContext';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { useTextScale } from '../../../shared/lib/textScale';

/** Only these can change on their own, so only these get a retry button. */
const RETRYABLE: ErrorCode[] = ['NETWORK_ERROR', 'TIMEOUT', 'RATE_LIMITED', 'UNKNOWN_ERROR', 'MALFORMED_RESPONSE', 'ROOM_FULL', 'INVALID_ROOM_STATE'];

function copyFor(error: ErrorCode): { title: string; body: string; icon: AppIconName } {
  const description = describeError({ messageKey: error });
  if (error === 'ROOM_FULL') return { title: 'Phòng đã đủ 20 người', body: 'Bạn chưa thể tham gia phòng này.', icon: 'friends' };
  if (error === 'ROOM_EXPIRED') return { title: 'Phòng đã hết hạn', body: 'Xin mã phòng mới từ người tạo phòng.', icon: 'hourglass' };
  if (error === 'ROOM_TERMINAL') return { title: 'Phòng đã kết thúc', body: 'Phòng này không còn nhận thành viên.', icon: 'close' };
  if (error === 'NETWORK_ERROR' || error === 'TIMEOUT') return { title: description.title, body: description.message, icon: 'warning' };
  return { title: description.title || 'Không vào được phòng', body: description.message, icon: 'warning' };
}

export function JoinEntryProblem({ code, error, busy, retryCount = 0, onRetry, onEdit, onHome }: {
  code: string; error: ErrorCode; busy: boolean; retryCount?: number; onRetry: () => void; onEdit: () => void; onHome: () => void;
}) {
  const styles = useScaledStyles(baseStyles);
  const { large } = useTextScale();
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  const help = useHelp();
  const copy = copyFor(error);
  const description = describeError({ messageKey: error });
  const retryable = RETRYABLE.includes(error);
  const showHelp = description.reportable && help && (retryCount >= 2 || error === 'MALFORMED_RESPONSE' || error === 'CONTRACT_MISMATCH');
  return <>
    <View accessibilityLiveRegion="polite" style={styles.message}>
      <IconBadge size={72} iconSize={32} name={copy.icon} color={colors.text} backgroundColor={colors.warm} style={styles.symbol} />
      <Text accessibilityRole="header" numberOfLines={large ? undefined : 2} style={[styles.title, { color: colors.text }, textStyle(700)]}>{copy.title}</Text>
      <Text style={[styles.body, !large && styles.bodyNarrow, { color: colors.muted }, textStyle(400)]}>{copy.body}</Text>
      {code ? <View style={[styles.codePill, { backgroundColor: colors.soft }]}>
        <Text style={[styles.codeLabel, { color: colors.muted }, textStyle(400)]}>Mã phòng</Text>
        <Text selectable style={[styles.codeValue, { color: colors.text }, textStyle(700)]}>{code}</Text>
      </View> : null}
    </View>
    <View style={styles.spacer} />
    <View style={styles.actions}>
      {retryable
        ? <AppButton label={error === 'ROOM_FULL' ? 'Kiểm tra lại' : 'Thử lại'} loading={busy} onPress={onRetry} colors={colors} singleLine />
        : null}
      <AppButton label="Nhập mã khác" variant={retryable ? 'text' : 'primary'} disabled={busy} onPress={onEdit} colors={colors} singleLine />
      {retryable ? null : <AppButton label="Về trang chủ" variant="text" disabled={busy} onPress={onHome} colors={colors} singleLine />}
      {showHelp ? <HelpLink onPress={() => help.open({ errorCode: error, screen: 'room/join', action: 'preview_room' })} colors={colors} /> : null}
    </View>
  </>;
}

const baseStyles = StyleSheet.create({
  message: { alignItems: 'center', paddingTop: 64, gap: 12 },
  symbol: { marginBottom: 8 },
  title: { fontSize: 22, lineHeight: 30, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  bodyNarrow: { maxWidth: 300 },
  codePill: { flexDirection: 'row', alignItems: 'baseline', gap: 8, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, marginTop: 8 },
  codeLabel: { fontSize: 13, lineHeight: 18 },
  codeValue: { fontSize: 16, lineHeight: 22, letterSpacing: 2 },
  spacer: { flexGrow: 1, minHeight: 32 },
  actions: { gap: 12 },
});
