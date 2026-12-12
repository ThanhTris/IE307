import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { ReadResult, SessionUser } from '../../../data/api/contracts';
import type { AccountService } from '../../../data/auth';
import type { AccountProfile } from '../../../data/auth/types';
import { ApiFeatureFrame, AppButton, AppIcon, SheetDialog } from '../../../shared/ui';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { radii, spacing, typography } from '../../../shared/theme/tokens';
import { useAccountAction } from '../hooks/useAccountAction';
import { accountErrorMessage } from '../services/accountMessages';
import type { PersonalHistorySettings } from '../services/profileHistorySettings';
import { ProfileSettings } from '../components/ProfileSettings';
import { ProfileLegalLinks } from '../components/ProfileLegalLinks';
import { PreviewCrashTest } from '../components/PreviewCrashTest';
import { SettingsGroup, SettingsRow } from '../components/SettingsGroup';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { useTextScale } from '../../../shared/lib/textScale';
import { SkeletonBlock } from '../../../shared/ui/feedback/SkeletonBlock';

type Props = {
  user: SessionUser;
  account?: AccountService;
  historySettings?: PersonalHistorySettings;
  canDeleteAccount?: boolean;
  onNavigate: (path: string) => void;
  onHome: () => void;
  onLogout: () => Promise<boolean>;
};

export function ProfileScreen({ user, account, historySettings, canDeleteAccount, onNavigate, onHome, onLogout }: Props) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const { large, huge, v } = useTextScale();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [profile, setProfile] = useState<ReadResult<AccountProfile>>();
  const [profileRequest, setProfileRequest] = useState(0);
  const { pending, error, run } = useAccountAction();
  const guest = user.isGuest;

  useEffect(() => {
    if (guest || !account) return;
    let active = true;
    void account.getProfile().then(result => { if (active) setProfile(result); });
    return () => { active = false; };
  }, [guest, account, profileRequest, user.id]);

  const email = !guest && profile?.ok ? profile.data.email : undefined;
  const secondLine = guest ? 'Khách' : email;
  const emailLoading = !guest && Boolean(account) && !profile;
  // The circle grows with the name beside it; at very large text the card stacks: picture and arrow on top, then the name
  // and the whole email on full-width lines (as iOS does at its accessibility sizes), never "chu.phong@..".
  const avatarSide = v(56);
  const avatar = <View style={[styles.avatar, { width: avatarSide, height: avatarSide, borderRadius: avatarSide / 2, backgroundColor: colors.surface, borderColor: colors.line }]}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Text style={[typography.titleMedium, { color: colors.text }]}>{user.displayName.trim().slice(0, 1).toUpperCase()}</Text>
  </View>;
  const identity = <View style={[styles.identity, huge && styles.identityBelow]}>
    <Text accessibilityRole={guest ? 'header' : undefined} style={[typography.titleMedium, { color: colors.text }]}>{user.displayName}</Text>
    {secondLine ? <Text numberOfLines={large ? undefined : 1} style={[typography.caption, { color: colors.muted }]}>{secondLine}</Text> : null}
    {emailLoading ? <View accessibilityRole="progressbar" accessibilityLabel="Đang tải email" style={[styles.emailSkeleton, { height: v(typography.caption.lineHeight) }]}><SkeletonBlock width="70%" height={12} colors={colors} /></View> : null}
  </View>;

  // No brand bar or page title: the card with the person's name is the top of this screen.
  return <ApiFeatureFrame active="profile" title="Cá nhân" onNavigate={onNavigate} onHome={onHome}>
    {guest ? <View style={[styles.card, { backgroundColor: colors.warm }]}>
      <View style={huge ? { gap: v(spacing.md) } : styles.who}>{avatar}{identity}</View>
      <Text style={[typography.body, { color: colors.text }]}>Liên kết email để giữ dữ liệu</Text>
      <View style={styles.guestActions}>
        <AppButton label="Liên kết email" onPress={() => onNavigate('/account/link')} colors={colors} style={styles.guestAction} />
        <AppButton label="Đăng nhập" variant="secondary" onPress={() => onNavigate('/account/sign-in')} colors={colors} style={styles.guestAction} />
      </View>
    </View> : <Pressable accessibilityRole="button" accessibilityLabel="Sửa hồ sơ"
      accessibilityHint={[user.displayName, email].filter(Boolean).join(', ')} onPress={() => onNavigate('/account/edit-profile')}
      style={({ pressed }) => [styles.card, !huge && styles.who, { backgroundColor: colors.warm, opacity: pressed ? 0.8 : 1 }]}>
      {huge ? <>
        <View style={[styles.who, styles.topLine]}>{avatar}<AppIcon name="next" size={20} color={colors.muted} /></View>
        {identity}
      </> : <>
        {avatar}{identity}
        <AppIcon name="next" size={20} color={colors.muted} />
      </>}
    </Pressable>}
    {!guest && profile?.ok === false ? <View>
      <Text style={[typography.caption, styles.center, { color: colors.muted }]}>{accountErrorMessage(profile.error)}</Text>
      <AppButton label="Tải lại email" variant="text" colors={colors} onPress={() => {
        setProfile(undefined);
        setProfileRequest(value => value + 1);
      }} />
    </View> : null}
    <ProfileSettings
      guest={guest}
      history={historySettings}
      onChangePassword={guest ? undefined : () => onNavigate('/account/change-password')}
      onDeleteGuest={guest && canDeleteAccount ? () => onNavigate('/account/delete-account') : undefined}
      onTutorial={() => onNavigate('/tutorial')}
    />
    <ProfileLegalLinks />
    <PreviewCrashTest />
    {!guest ? <SettingsGroup>
      <SettingsRow icon="logout" label="Đăng xuất" danger onPress={() => setConfirmLogout(true)} />
    </SettingsGroup> : null}
    <SheetDialog visible={confirmLogout} title="Đăng xuất?" showClose={false}
      onClose={() => { if (!pending) setConfirmLogout(false); }} colors={colors}>
      <Text style={[typography.body, { color: colors.text }]}>Đăng nhập lại để xem tiếp bạn bè và lịch sử của bạn.</Text>
      {error ? <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>{accountErrorMessage(error)}</Text> : null}
      <AppButton label={pending ?? 'Đăng xuất'} variant="danger" loading={!!pending} colors={colors} onPress={() => {
        void run('Đang đăng xuất…', async () => await onLogout()
          ? { ok: true, data: undefined }
          : { ok: false, error: { messageKey: 'UNKNOWN_ERROR' } });
      }} />
      <AppButton label="Ở lại" variant="secondary" disabled={!!pending} onPress={() => setConfirmLogout(false)} colors={colors} />
    </SheetDialog>
  </ApiFeatureFrame>;
}

const baseStyles = StyleSheet.create({
  emailSkeleton: { justifyContent: 'center' },
  card: { borderRadius: radii.xl, padding: spacing.lg, gap: spacing.md },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  identity: { flex: 1, gap: 2 },
  identityBelow: { flex: 0, alignSelf: 'stretch' },
  topLine: { justifyContent: 'space-between' },
  center: { textAlign: 'center' },
  guestActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  guestAction: { flexGrow: 1, flexBasis: 130 },
});
