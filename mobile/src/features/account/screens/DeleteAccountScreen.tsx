import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePreventRemove } from 'expo-router';
import { Controller, useForm, useWatch, type FieldErrors, type Resolver } from 'react-hook-form';
import { z } from 'zod';
import type { ApiError, SessionUser } from '../../../data/api/contracts';
import { openGoogleBrowser } from '../../../data/auth/googleBrowser';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { radii, spacing, typography } from '../../../shared/theme/tokens';
import { AppButton, AppIcon, FormField } from '../../../shared/ui';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AccountFormFrame } from '../components/AccountFormFrame';
import { PasswordField } from '../components/PasswordField';
import type { AccountDeletion } from '../services/accountDeletion';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { useTextScale } from '../../../shared/lib/textScale';

const confirmationPhrase = 'XÓA';
const effects = [
  { icon: 'profile', text: 'Xóa hồ sơ, bạn bè và lời mời' },
  { icon: 'heart', text: 'Xóa khẩu vị và lịch sử cá nhân' },
  { icon: 'history', text: 'Kết quả nhóm vẫn còn, tên bạn được ẩn' },
] as const;
/** Marks are ignored, so XÓA, XOÁ (other tone placement) and XOA from a keyboard without Vietnamese all confirm. */
const confirms = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase() === 'XOA';
const initialValues = { confirmation: '', password: '' };
type Fields = typeof initialValues;

function confirmationSchema(needsPassword: boolean) {
  return z.object({
    confirmation: z.string().refine(confirms, { message: 'Nhập XÓA hoặc XOA để xác nhận.' }),
    password: needsPassword ? z.string().min(1, 'Nhập mật khẩu hiện tại.') : z.string(),
  });
}

function resolveWith(schema: ReturnType<typeof confirmationSchema>): Resolver<Fields> {
  return values => {
    const result = schema.safeParse(values);
    if (result.success) return { values: result.data, errors: {} };
    const errors: FieldErrors<Fields> = {};
    for (const issue of result.error.issues) {
      const field = issue.path[0];
      if (field === 'confirmation' || field === 'password') errors[field] = { type: 'validate', message: issue.message };
    }
    return { values: {}, errors };
  };
}

function errorMessage(error: ApiError): string {
  switch (error.details?.reason ?? error.messageKey) {
    case 'AUTH_REQUIRED': return 'Phiên đã hết hạn. Hãy đăng nhập lại hoặc bắt đầu phiên khách mới từ màn hình chào mừng.';
    case 'FORBIDDEN': return 'Phiên này không có quyền xóa tài khoản.';
    case 'WRONG_GOOGLE_ACCOUNT': return 'Đó không phải tài khoản Google đang đăng nhập. Hãy chọn đúng tài khoản rồi thử lại.';
    case 'ACTIVE_ROOM': return 'Hãy rời hoặc hủy phòng chờ, hoặc đợi vòng chơi kết thúc rồi thử lại.';
    case 'DELETION_IN_PROGRESS': return 'Yêu cầu xóa đang được xử lý. Hãy chờ rồi thử lại.';
    case 'CONFLICT': return 'Trạng thái tài khoản đã thay đổi. Hãy kiểm tra rồi thử lại.';
    case 'RATE_LIMITED': return 'Có quá nhiều yêu cầu. Hãy chờ trước khi thử lại.';
    case 'SERVER_RETRY': return 'Máy chủ chưa xác nhận yêu cầu. Hãy chờ rồi thử lại.';
    case 'NETWORK_ERROR':
    case 'TIMEOUT': return 'Chưa nhận được phản hồi. Kiểm tra kết nối rồi thử lại.';
    case 'MALFORMED_RESPONSE': return 'Chưa xác nhận được kết quả xóa. Hãy thử lại để kiểm tra.';
    default: return 'Chưa thể xử lý yêu cầu xóa tài khoản. Hãy thử lại.';
  }
}

type Props = {
  user: SessionUser;
  deletion: AccountDeletion;
  onBack: () => void;
  onSignInAgain: () => Promise<boolean>;
  onRecovery: () => void;
};

export function DeleteAccountScreen({ user, deletion, onBack, onSignInAgain, onRecovery }: Props) {
  const styles = useScaledStyles(baseStyles);
  const { v } = useTextScale();
  const { colors, dark } = useShellTheme();
  const [error, setError] = useState<ApiError>();
  const [leaving, setLeaving] = useState(false);
  const loginRequired = error?.messageKey === 'AUTH_REQUIRED';
  const [clock, setClock] = useState(Date.now);
  const resume = deletion.canResume(user.id);
  const cooldown = deletion.retryAt(user.id);
  const waiting = cooldown > clock;
  const [proof, setProof] = useState<'password' | 'google'>('password');
  const needsProof = !user.isGuest && !resume;
  const withGoogle = needsProof && proof === 'google';
  const needsPassword = needsProof && !withGoogle;
  const schema = useMemo(() => confirmationSchema(needsPassword), [needsPassword]);
  const resolver = useMemo(() => resolveWith(schema), [schema]);
  const form = useForm<Fields>({ defaultValues: initialValues, resolver, mode: 'onChange' });
  const values = useWatch({ control: form.control });
  const valid = schema.safeParse(values).success;
  const busy = form.formState.isSubmitting || leaving;
  usePreventRemove(busy);

  useEffect(() => {
    if (!needsProof) return;
    let alive = true;
    void deletion.proofKind(user.id).then(kind => { if (alive) setProof(kind); }, () => undefined);
    return () => { alive = false; };
  }, [deletion, user.id, needsProof]);

  const scope = useRef<AbortController | null>(null);
  const submitting = useRef(false);
  useEffect(() => {
    const lifetime = new AbortController();
    scope.current = lifetime;
    return () => { lifetime.abort(); scope.current = null; };
  }, []);
  useEffect(() => {
    if (cooldown <= clock) return;
    const delay = Math.max(0, Math.min(60_000, cooldown - Date.now()));
    const timer = setTimeout(() => setClock(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [cooldown, clock]);

  const submit = async () => {
    if (submitting.current || leaving || loginRequired || waiting) return;
    const lifetime = scope.current;
    if (!lifetime) return;
    submitting.current = true;
    try {
      await form.handleSubmit(async values => {
        setError(undefined);
        form.setValue('password', '');
        const result = await deletion.submit({
          userId: user.id, password: values.password, signal: lifetime.signal,
          // Always offered: the service uses it only for an account without a password, even if the lookup above failed.
          google: needsProof ? openGoogleBrowser : undefined,
        });
        if (result.ok || lifetime.signal.aborted) return;
        setClock(Date.now());
        // The lookup may have failed and left the password field up for a Google account: ask again.
        if (needsPassword) {
          void deletion.proofKind(user.id).then(kind => { if (kind === 'google' && !lifetime.signal.aborted) setProof(kind); }, () => undefined);
        }
        if (result.error.details?.reason === 'GOOGLE_CANCELLED') return;
        if (result.error.details?.reason === 'INVALID_PASSWORD') {
          form.setError('password', { type: 'server', message: 'Mật khẩu chưa đúng. Hãy nhập lại.' });
        } else setError(result.error);
      })();
    } finally { submitting.current = false; }
  };

  const signInAgain = async () => {
    if (busy) return;
    setLeaving(true);
    try {
      if (!await onSignInAgain()) setError({ messageKey: 'AUTH_REQUIRED', details: { reason: 'SIGN_OUT_FAILED' } });
    } finally { setLeaving(false); }
  };

  return <AccountFormFrame title="Xóa tài khoản" onBack={onBack} busy={busy}>
    <View testID="delete-account-screen" style={styles.head}>
      <View style={[styles.badge, { backgroundColor: dark ? colors.soft : '#FDECEC' }]}>
        <AppIcon name="trash" size={30} color={colors.danger} />
      </View>
      <Text accessibilityRole="header" style={[typography.titleMedium, styles.center, { color: colors.text }]}>Xóa vĩnh viễn tài khoản?</Text>
      <Text style={[typography.body, styles.center, { color: colors.muted }]}>Bạn không thể khôi phục sau khi xóa.</Text>
    </View>
    <View style={[styles.list, { backgroundColor: dark ? colors.soft : '#FFFFFF', borderColor: colors.line }]}>
      {effects.map(({ icon, text }) => <View key={text} style={styles.listRow}>
        <AppIcon name={icon} size={18} color={icon === 'history' ? colors.muted : colors.danger} />
        <Text style={[typography.body, styles.listText, { color: colors.text }]}>{text}</Text>
      </View>)}
    </View>
    <Controller control={form.control} name="confirmation" render={({ field, fieldState }) => (
      <FormField testID="delete-account-confirm-input" colors={colors} label="Nhập XÓA để xác nhận" placeholder={confirmationPhrase} value={field.value}
        onChangeText={field.onChange} autoCapitalize="characters" autoCorrect={false} maxLength={24}
        editable={!busy && !loginRequired} error={fieldState.error?.message}
        inputStyle={{ minHeight: v(54), backgroundColor: dark ? colors.soft : '#FFFFFF' }} />
    )} />
    {needsPassword ? <>
      <Controller control={form.control} name="password" render={({ field, fieldState }) => (
        <PasswordField label="Mật khẩu hiện tại" value={field.value} onChange={field.onChange}
          disabled={busy || loginRequired} error={fieldState.error?.message} />
      )} />
      <AppButton label="Quên mật khẩu?" variant="text" align="end" disabled={busy || loginRequired} colors={colors} onPress={() => {
        if (busy || submitting.current || loginRequired) return;
        form.resetField('password');
        onRecovery();
      }} />
      <Text style={[typography.caption, styles.center, { color: colors.muted }]}>
        Chưa đặt mật khẩu? Hãy đặt mật khẩu rồi đăng nhập lại để xóa tài khoản.
      </Text>
    </> : null}
    {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[typography.body, { color: colors.danger }]}>
      {error.details?.reason === 'SIGN_OUT_FAILED' ? 'Chưa dọn xong phiên trên thiết bị. Hãy thử lại.' : errorMessage(error)}
    </Text> : null}
    {waiting ? <Text style={[typography.caption, { color: colors.muted }]}>Nút thử lại sẽ mở khi hết thời gian chờ.</Text> : null}
    <View style={styles.actions}>
      {withGoogle && !loginRequired ? <View testID="delete-account-google-step" style={styles.googleHint}>
        <AppIcon name="google" size={16} />
        <Text style={[typography.caption, styles.center, styles.shrink, { color: colors.muted }]}>
          Bạn đăng nhập bằng Google nên chưa có mật khẩu: bấm xóa rồi chọn lại đúng tài khoản Google.
        </Text>
      </View> : null}
      {loginRequired
        ? <AppButton label={user.isGuest ? 'Về màn hình chào mừng' : 'Đăng nhập lại'} colors={colors} loading={leaving} onPress={() => { void signInAgain(); }} />
        : <AppButton testID="delete-account-submit-btn" label={error ? 'Thử lại' : 'Xóa tài khoản'} variant="danger" colors={colors}
          disabled={!valid || waiting} loading={busy} onPress={() => { void submit(); }} />}
    </View>
  </AccountFormFrame>;
}

const baseStyles = StyleSheet.create({
  head: { alignItems: 'center', gap: spacing.sm },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  list: { padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderRadius: radii.lg },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  listText: { flex: 1 },
  googleHint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  shrink: { flexShrink: 1 },
  actions: { gap: spacing.md, marginTop: 'auto' },
});
