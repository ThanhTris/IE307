import { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { AccountService } from '../../../data/auth';
import type { ApiError } from '../../../data/api/contracts';
import { normalizeEmail, validDisplayName, validEmail } from '../../../data/auth/validation';
import { AppButton, FormField } from '../../../shared/ui';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { recordLastFailure } from '../../../shared/errors/incident';
import { httpStatusOf } from '../../../shared/errors/errorReport';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { typography } from '../../../shared/theme/tokens';
import { AccountFormFrame } from '../components/AccountFormFrame';
import { PasswordField } from '../components/PasswordField';
import { useAccountAction } from '../hooks/useAccountAction';
import { accountErrorMessage, accountFieldReason, newPasswordError, type AccountFieldReason } from '../services/accountMessages';
import { maskContact } from '../services/maskContact';
import { openGoogleBrowser } from '../../../data/auth/googleBrowser';
import { clearHandedOverEmail, handedOverEmail, handOverEmail } from '../services/emailHandoff';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export type AccountAccessFlow = 'sign-in' | 'sign-up' | 'link' | 'recovery';
type Stage = 'details' | 'code' | 'password' | 'done';
type FieldErrors = Partial<Record<'name' | 'email' | 'password' | 'confirmation', string>>;
const titles = { 'sign-in': 'Đăng nhập', 'sign-up': 'Đăng ký', link: 'Liên kết email', recovery: 'Quên mật khẩu' };

export function AccountAccessScreen({ flow, account, isGuest, recoveryForCurrentAccount = false, onBack, onNavigate, onComplete }: {
  flow: AccountAccessFlow;
  account: AccountService;
  isGuest: boolean;
  recoveryForCurrentAccount?: boolean;
  onBack: () => void;
  onNavigate: (flow: AccountAccessFlow) => void;
  onComplete: () => void;
}) {
  const styles = useScaledStyles(baseStyles);
  const { box, v } = useTextScale();
  const { colors, dark } = useShellTheme();
  const [stage, setStage] = useState<Stage>('details');
  const [name, setName] = useState('');
  // Only the signed-out reset is prefilled; resetting the signed-in account's password asks for its own address.
  const [email, setEmail] = useState(() => flow === 'recovery' && !recoveryForCurrentAccount ? handedOverEmail() : '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [validation, setValidation] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [codeError, setCodeError] = useState<string>();
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const proof = useRef<AbortController | null>(null);
  const action = useAccountAction();
  const { pending, error, clearError, run } = action;
  const busy = !!pending;
  const recovery = flow === 'recovery';
  const linking = flow === 'link';
  const signingIn = flow === 'sign-in';
  const signingUp = flow === 'sign-up';
  const hasAccountConflict = error?.details?.reason === 'email_exists' || error?.details?.reason === 'user_already_exists';
  const inputStyle = { minHeight: v(54), backgroundColor: dark ? colors.soft : '#FFFFFF' };

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  useEffect(() => { if (flow === 'recovery') clearHandedOverEmail(); }, [flow]);

  useEffect(() => {
    if (!error) return;
    recordLastFailure({
      errorCode: error.messageKey,
      httpStatus: httpStatusOf(error),
      screen: `account/${flow}`,
      action: stage,
      occurredAt: new Date().toISOString(),
    });
  }, [error, flow, stage]);

  useEffect(() => () => {
    const active = proof.current;
    if (active) {
      active.abort();
      account.discardPasswordProof(active.signal);
      proof.current = null;
    }
  }, [account]);

  function resetPasswords() { setPassword(''); setConfirmation(''); }

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors(current => current[field] ? { ...current, [field]: undefined } : current);
  }

  function navigate(next: AccountAccessFlow) {
    if (next === 'recovery') handOverEmail(email);
    resetPasswords();
    setCode('');
    onNavigate(next);
  }

  function goTo(next: Stage) {
    setValidation('');
    setFieldErrors({});
    setCodeError(undefined);
    setNotice('');
    clearTimeout(noticeTimer.current);
    clearError();
    resetPasswords();
    setCode('');
    setStage(next);
  }

  function back() {
    if (stage === 'details' || stage === 'password' || stage === 'done') onBack();
    else goTo('details');
  }

  // This layout shows no back button, so Android Back is what returns from the code to the email.
  useEffect(() => {
    if (stage !== 'code') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) back();
      return true;
    });
    return () => subscription.remove();
  });

  function sendRecoveryCode(address: string) {
    return recoveryForCurrentAccount ? account.sendAccountRecoveryCode(address) : account.sendCode(address, 'recovery');
  }

  /** Where a rejection the person can fix is written; the field must be on the current step. */
  function fieldFor(reason: AccountFieldReason): 'email' | 'password' | 'code' {
    if (stage === 'code') return 'code';
    if (stage === 'password') return 'password';
    const aboutPassword = reason === 'credentials' || reason === 'current_password' || reason === 'new_password';
    return aboutPassword && (signingIn || signingUp) ? 'password' : 'email';
  }

  function showFieldError(error: ApiError): boolean {
    const reason = accountFieldReason(error);
    if (!reason) return false;
    const field = fieldFor(reason);
    if (field === 'code') setCodeError(accountErrorMessage(error));
    else setFieldErrors({ [field]: accountErrorMessage(error) });
    return true;
  }

  function showSignInError(error: ApiError) {
    resetPasswords();
    showFieldError(error);
  }

  function showSignupError(error: ApiError) {
    if (!showFieldError(error)) resetPasswords();
  }

  function showRequestError(error: ApiError) {
    resetPasswords();
    if (error.details?.reason !== 'recovery_email_mismatch') {
      showFieldError(error);
      return;
    }
    goTo('details');
    setFieldErrors({ email: 'Nhập email của tài khoản đang đăng nhập.' });
  }

  function submitDetails() {
    const address = normalizeEmail(email);
    const invalid: FieldErrors = {
      email: !address ? 'Nhập địa chỉ email.' : !validEmail(address) ? 'Nhập địa chỉ email hợp lệ.' : undefined,
    };
    if (signingUp) {
      invalid.name = !name.trim() ? 'Nhập tên hiển thị.' : !validDisplayName(name) ? 'Tên hiển thị cần từ 1 đến 24 ký tự hợp lệ.' : undefined;
      invalid.password = password ? newPasswordError(password) : 'Nhập mật khẩu.';
      invalid.confirmation = !confirmation ? 'Nhập lại mật khẩu.' : password !== confirmation ? 'Hai mật khẩu chưa khớp.' : undefined;
    }
    if (signingIn && !password) invalid.password = 'Nhập mật khẩu của bạn.';
    setFieldErrors(invalid);
    clearError();
    setValidation('');
    if (Object.values(invalid).some(Boolean)) return;
    if (signingIn) return void run('Đang đăng nhập…', () => account.signIn({ email: address, password }), onComplete, showSignInError);
    setEmail(address);
    if (signingUp) return void run('Đang gửi mã…', () => account.signUp({ email: address, password, displayName: name.trim() }),
      () => goTo('code'), showSignupError);
    const request = linking ? () => account.linkEmail(address) : () => sendRecoveryCode(address);
    void run('Đang gửi mã…', request, () => goTo('code'), showRequestError);
  }

  function continueWithGoogle() {
    clearError();
    setValidation('');
    setFieldErrors({});
    void run('Đang mở Google…', () => account.signInWithGoogle(openGoogleBrowser), result => { if (result === 'signed-in') onComplete(); });
  }

  function resend() {
    setValidation('');
    setNotice('');
    clearTimeout(noticeTimer.current);
    const address = normalizeEmail(email);
    if (!validEmail(address)) return setValidation('Nhập địa chỉ email hợp lệ.');
    const request = linking ? () => account.linkEmail(address)
      : recovery ? () => sendRecoveryCode(address) : () => account.sendCode(address, 'signup');
    void run('Đang gửi mã…', request, () => {
      goTo('code');
      setNotice('Kiểm tra hộp thư để lấy mã mới.');
      noticeTimer.current = setTimeout(() => setNotice(''), 5000);
    }, showRequestError);
  }

  function verify() {
    if (!/^\d{6}$/.test(code)) return setCodeError('Nhập đủ 6 chữ số');
    setCodeError(undefined);
    const controller = proof.current ??= new AbortController();
    void run('Đang xác minh…', () => account.verifyCode(email, code,
      linking ? 'email_change' : recovery ? 'recovery' : 'signup', controller.signal),
    recovery || linking ? () => goTo('password') : onComplete, error => { setCode(''); showFieldError(error); });
  }

  function savePassword() {
    const invalid: FieldErrors = {
      password: password ? newPasswordError(password) : 'Nhập mật khẩu mới.',
      confirmation: !confirmation ? 'Nhập lại mật khẩu mới.' : password !== confirmation ? 'Hai mật khẩu chưa khớp.' : undefined,
    };
    setFieldErrors(invalid);
    clearError();
    setValidation('');
    if (Object.values(invalid).some(Boolean)) return;
    if (!proof.current) return setValidation('Mã xác minh đã hết hạn. Hãy bắt đầu lại.');
    const { signal } = proof.current;
    void run('Đang lưu mật khẩu…', () => account.setPassword(password, signal), () => goTo('done'), error => {
      resetPasswords();
      showFieldError(error);
    });
  }

  const title = stage === 'code' ? recovery ? 'Mã đặt lại mật khẩu' : 'Xác minh email'
    : stage === 'password' ? 'Đặt mật khẩu mới' : stage === 'done' ? 'Đã lưu mật khẩu' : titles[flow];
  const detailLabel = signingIn ? 'Đăng nhập' : signingUp ? 'Tạo tài khoản' : 'Gửi mã xác minh';
  const showExistingAccount = signingIn || signingUp || linking;
  return <AccountFormFrame title={title} layout="auth" onBack={back} busy={busy}
    error={error && !accountFieldReason(error) ? error : undefined}>
    {validation ? <ToastNotice title={validation} tone="error" /> : null}
    {stage === 'details' ? <>
      {signingUp ? <FormField reserveMessage label="Tên hiển thị" value={name} onChangeText={value => { setName(value); clearFieldError('name'); }}
        error={fieldErrors.name} editable={!busy} placeholder="Nguyễn Văn A"
        autoCapitalize="words" colors={colors} inputStyle={inputStyle} /> : null}
      <FormField reserveMessage label="Email" value={email} onChangeText={value => { setEmail(value); clearFieldError('email'); }}
        error={fieldErrors.email} editable={!busy} keyboardType="email-address"
        autoCapitalize="none" autoCorrect={false} autoComplete="email" placeholder="ten@example.com" colors={colors} inputStyle={inputStyle} />
      {signingIn || signingUp ? <PasswordField reserveMessage label="Mật khẩu" value={password}
        onChange={value => { setPassword(value); clearFieldError('password'); }}
        error={fieldErrors.password} disabled={busy} isNew={signingUp} /> : null}
      {signingUp ? <PasswordField reserveMessage label="Nhập lại mật khẩu" value={confirmation}
        onChange={value => { setConfirmation(value); clearFieldError('confirmation'); }}
        error={fieldErrors.confirmation} disabled={busy} isNew /> : null}
      {signingIn ? <AppButton variant="text" align="end" label="Quên mật khẩu?" textStyle={styles.smallLink} disabled={busy} colors={colors} onPress={() => navigate('recovery')} /> : null}
      {signingIn && isGuest ? <Text style={[typography.caption, styles.center, { color: colors.muted }]}>Dữ liệu phiên khách không chuyển sang tài khoản này.</Text> : null}
      <AppButton label={pending ?? detailLabel} loading={busy} onPress={submitDetails} colors={colors} style={[styles.primary, box(56)]} />
      {signingIn ? <>
        <View style={styles.divider}>
          <View style={[styles.dividerLine, { backgroundColor: colors.lineStrong }]} />
          <Text style={[typography.bodyBold, { color: colors.muted }]}>hoặc</Text>
          <View style={[styles.dividerLine, { backgroundColor: colors.lineStrong }]} />
        </View>
        <AppButton variant="secondary" label="Đăng nhập với Google" icon="google" iconSize={22} disabled={busy} colors={colors}
          onPress={continueWithGoogle} style={[box(56), styles.googleButton]}
          accessibilityHint="Mở trình duyệt để đăng nhập bằng tài khoản Google" />
      </> : null}
      {signingIn && error?.details?.reason === 'email_not_confirmed' ?
        <AppButton label="Gửi lại mã xác minh" variant="text" disabled={busy} onPress={resend} colors={colors} /> : null}
      {showExistingAccount ? <AppButton variant="text" disabled={busy} colors={colors} textStyle={styles.smallLink}
        label={signingIn ? isGuest ? 'Liên kết email cho phiên khách' : 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
        onPress={() => navigate(signingIn ? isGuest ? 'link' : 'sign-up' : 'sign-in')} /> : null}
      {hasAccountConflict && linking ? <Text style={[typography.caption, styles.center, { color: colors.muted }]}>Dữ liệu của phiên khách vẫn được giữ trên thiết bị.</Text> : null}
    </> : null}
    {stage === 'code' ? <>
      <Text style={[typography.body, styles.center, { color: colors.muted }]}>Nhập mã 6 chữ số trong email gửi tới {maskContact(email)}.</Text>
      <FormField reserveMessage label="Mã xác minh" value={code} error={codeError} maxLength={6}
        onChangeText={text => { setCode(text.replace(/\D/g, '')); setCodeError(undefined); }}
        editable={!busy} keyboardType="number-pad" autoComplete="one-time-code" colors={colors} inputStyle={inputStyle} />
      {notice ? <Text accessibilityLiveRegion="polite" style={[typography.body, styles.center, { color: colors.muted }]}>{notice}</Text> : null}
      <AppButton label={pending ?? 'Xác minh mã'} loading={busy} colors={colors} onPress={verify} style={[styles.primary, box(56)]} />
      <AppButton label="Gửi lại mã" variant="text" disabled={busy} colors={colors} onPress={resend} />
    </> : null}
    {stage === 'password' ? <>
      <PasswordField reserveMessage label="Mật khẩu mới" value={password} onChange={value => { setPassword(value); clearFieldError('password'); }}
        error={fieldErrors.password} disabled={busy} isNew />
      <PasswordField reserveMessage label="Nhập lại mật khẩu mới" value={confirmation} onChange={value => { setConfirmation(value); clearFieldError('confirmation'); }}
        error={fieldErrors.confirmation} disabled={busy} isNew />
      <AppButton label={pending ?? 'Lưu mật khẩu'} loading={busy} onPress={savePassword} colors={colors} style={[styles.primary, box(56)]} />
    </> : null}
    {stage === 'done' ? <>
      <Text accessibilityLiveRegion="polite" style={[typography.body, styles.center, { color: colors.text }]}>
        {linking ? 'Email đã liên kết với hồ sơ của bạn.' : 'Bạn có thể dùng mật khẩu mới để đăng nhập.'}
      </Text>
      <AppButton label={linking ? 'Về Cá nhân' : 'Quay lại đăng nhập'} colors={colors}
        onPress={linking ? onComplete : () => navigate('sign-in')} style={[styles.primary, box(56)]} />
    </> : null}
  </AccountFormFrame>;
}

const baseStyles = StyleSheet.create({
  primary: { minHeight: 56 },
  // Two points under body text (15): quieter than the buttons, still readable.
  smallLink: { fontSize: 13, lineHeight: 18 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 4 },
  dividerLine: { flex: 1, height: 1.5, borderRadius: 1 },
  googleButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  center: { textAlign: 'center' },
});
