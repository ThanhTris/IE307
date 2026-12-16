import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppPreferences, type AppearanceChoice, type TextSizeChoice } from '../../../shared/lib/AppPreferences';
import { useHelp } from '../../../shared/help/HelpContext';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { typography } from '../../../shared/theme/tokens';
import { AppButton, DialogActions, SheetDialog } from '../../../shared/ui';
import { PreferenceChoice } from '../../../shared/ui/forms/PreferenceChoice';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import type { PersonalHistorySettings } from '../services/profileHistorySettings';
import { createPermissionService } from '../../permissions/services/appPermissions';
import { useAccountAction } from '../hooks/useAccountAction';
import { accountToast } from '../services/accountMessages';
import { SettingsGroup, SettingsRow } from './SettingsGroup';
import { ScaledSwitch } from '../../../shared/ui/forms/ScaledSwitch';

const appearances: Record<AppearanceChoice, string> = { system: 'Theo hệ thống', light: 'Sáng', dark: 'Tối' };
const textSizes: Record<TextSizeChoice, string> = { small: 'Nhỏ', medium: 'Vừa', large: 'Lớn' };
const appearanceOptions = Object.entries(appearances).map(([id, label]) => ({ id, label }));
const textSizeOptions = Object.entries(textSizes).map(([id, label]) => ({ id, label }));
type Panel = 'appearance' | 'textSize' | 'delete';

type Props = {
  history?: PersonalHistorySettings;
  /** Guests have no inbox and no history list: no notification switch and no "delete history". */
  guest?: boolean;
  onChangePassword?: () => void;
  onDeleteGuest?: () => void;
  onTutorial?: () => void;
};

/** The "Tài khoản", "Cài đặt" and "Hỗ trợ" groups of the profile screen. */
export function ProfileSettings({ history, guest = false, onChangePassword, onDeleteGuest, onTutorial }: Props) {
  const { colors } = useShellTheme();
  const help = useHelp();
  const preferences = useAppPreferences();
  const [panel, setPanel] = useState<Panel>();
  const [consent, setConsent] = useState<boolean>();
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [historyDeleted, setHistoryDeleted] = useState(false);
  const { pending, error, clearError, run } = useAccountAction();
  const busy = Boolean(pending);
  const [phoneBlocks, setPhoneBlocks] = useState(false);
  const hasNotifications = Boolean(history) && !guest;

  useEffect(() => {
    if (!hasNotifications) return;
    let active = true;
    const check = () => {
      void createPermissionService().status('notifications').then(status => {
        if (active) setPhoneBlocks(status === 'denied' || status === 'undetermined');
      });
    };
    check();
    // Coming back from the phone's Settings must update the switch.
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { active = false; subscription.remove(); };
  }, [hasNotifications]);

  useEffect(() => {
    if (!history) return;
    let active = true;
    void history.readConsent().then(result => {
      if (!active) return;
      if (result.ok) setConsent(result.data.personal);
      else setLoadError(true);
    }, () => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [history, reload]);

  async function updatePreferences(patch: Parameters<typeof preferences.update>[0]) {
    setSaveError(false);
    if (!await preferences.update(patch)) setSaveError(true);
  }

  async function setNotifications(next: boolean) {
    await updatePreferences({ notifications: next });
    if (!next) return;
    const permissions = createPermissionService();
    const outcome = await permissions.ensure('notifications');
    setPhoneBlocks(outcome === 'blocked' || outcome === 'denied');
    // Refused twice, the phone no longer shows the question: only its Settings can allow it.
    if (outcome === 'blocked') await permissions.openSettings();
  }

  function closePanel() {
    if (busy) return;
    clearError();
    setPanel(undefined);
  }

  function openPanel(next: Panel) {
    clearError();
    setHistoryDeleted(false);
    setPanel(next);
  }

  function toggle(label: string, value: boolean, disabled: boolean, onValueChange: (next: boolean) => void) {
    return <ScaledSwitch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onValueChange}
      trackColor={{ false: colors.line, true: colors.primary }} thumbColor={colors.switchThumb} />;
  }

  const errorToast = error ? accountToast(error) : undefined;

  return <>
    <SettingsGroup title="Tài khoản">
      {onChangePassword ? <SettingsRow icon="lock" label="Đổi mật khẩu" onPress={onChangePassword} /> : null}
      {history ? <SettingsRow icon="history" label="Lưu lịch sử bữa ăn" note={consent ? 'Tắt sẽ xóa lịch sử đã lưu' : undefined}
        control={toggle('Lưu lịch sử bữa ăn', consent ?? false, consent === undefined || busy, next => {
          void run('Đang lưu…', () => history.updateConsent({ scope: 'personal', consent: next }), () => setConsent(next));
        })} /> : null}
      {history && !guest ? <SettingsRow icon="trash" label="Xóa lịch sử" disabled={busy} onPress={() => openPanel('delete')} /> : null}
      {onDeleteGuest ? <SettingsRow testID="profile-delete-account-btn" icon="trash" label="Xóa dữ liệu khách" danger onPress={onDeleteGuest} /> : null}
    </SettingsGroup>
    {loadError ? <AppButton label="Tải lại cài đặt lịch sử" variant="text" colors={colors}
      onPress={() => { setLoadError(false); setReload(value => value + 1); }} /> : null}
    <SettingsGroup title="Cài đặt">
      {history && !guest ? <SettingsRow icon="bell" label="Thông báo"
        note={phoneBlocks ? 'Điện thoại đang chặn thông báo' : undefined}
        control={toggle('Thông báo', preferences.notifications && !phoneBlocks, !preferences.ready, next => { void setNotifications(next); })} /> : null}
      <SettingsRow icon="palette" label="Giao diện" value={appearances[preferences.appearance]}
        disabled={busy || !preferences.ready} onPress={() => openPanel('appearance')} />
      <SettingsRow icon="textSize" label="Cỡ chữ" value={textSizes[preferences.textSize]}
        disabled={busy || !preferences.ready} onPress={() => openPanel('textSize')} />
      <SettingsRow icon="hand" label="Chọn món bằng nút bấm" note="Đổi thao tác vuốt ở Vòng 1 sang 3 nút bấm"
        control={toggle('Chọn món bằng nút bấm', preferences.buttonVoting, !preferences.ready, next => { void updatePreferences({ buttonVoting: next }); })} />
    </SettingsGroup>
    <SettingsGroup title="Hỗ trợ">
      {onTutorial ? <SettingsRow icon="book" label="Hướng dẫn sử dụng" onPress={onTutorial} /> : null}
      {help ? <SettingsRow icon="lifebuoy" label="Trợ giúp & báo lỗi" onPress={() => help.open()} /> : null}
    </SettingsGroup>
    {saveError ? <ToastNotice title="Chưa lưu được cài đặt trên thiết bị" tone="error" /> : null}
    {historyDeleted ? <ToastNotice title="Đã xóa lịch sử cá nhân" tone="success" /> : null}
    {!panel && errorToast ? <ToastNotice title={errorToast.title} message={errorToast.message} tone="error" /> : null}
    <SheetDialog visible={panel === 'appearance' || panel === 'textSize'}
      title={panel === 'appearance' ? 'Giao diện' : 'Cỡ chữ'} showClose={false} onClose={closePanel} colors={colors}>
      {panel === 'appearance' ? <PreferenceChoice layout="stack" options={appearanceOptions} selectedId={preferences.appearance}
        onSelect={id => { setPanel(undefined); void updatePreferences({ appearance: id as AppearanceChoice }); }} colors={colors} />
        : <PreferenceChoice layout="stack" options={textSizeOptions} selectedId={preferences.textSize}
          onSelect={id => { setPanel(undefined); void updatePreferences({ textSize: id as TextSizeChoice }); }} colors={colors} />}
    </SheetDialog>
    {history ? <SheetDialog visible={panel === 'delete'} title="Xóa lịch sử?" presentation="dialog" showClose={false} onClose={closePanel} colors={colors}>
      <Text style={[typography.body, { color: colors.muted }]}>Bạn có chắc muốn xóa các bữa đã lưu trong lịch sử cá nhân?</Text>
      {errorToast ? <ToastNotice title={errorToast.title} message={errorToast.message} tone="error" /> : null}
      <DialogActions>
        <AppButton label="Hủy" variant="secondary" onPress={closePanel} disabled={busy} colors={colors} />
        <AppButton label={pending ?? 'Xóa'} variant="danger" loading={busy} colors={colors}
          onPress={() => { void run('Đang xóa…', () => history.deletePersonal(), () => {
            setPanel(undefined);
            setHistoryDeleted(true);
          }); }} />
      </DialogActions>
    </SheetDialog> : null}
  </>;
}
