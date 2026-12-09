import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { spacing, typography } from '../../../shared/theme/tokens';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { AppIconName } from '../../../shared/ui';
import { SettingsGroup, SettingsRow } from './SettingsGroup';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

const legalLinks: { label: string; icon: AppIconName; url: string }[] = [
  { label: 'Chính sách quyền riêng tư', icon: 'shield', url: 'https://thanhtris.github.io/IE307/privacy/' },
  { label: 'Điều khoản sử dụng', icon: 'file', url: 'https://thanhtris.github.io/IE307/terms/' },
  { label: 'Trang hỗ trợ', icon: 'help', url: 'https://thanhtris.github.io/IE307/support/' },
];

export function ProfileLegalLinks() {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const [failed, setFailed] = useState(false);
  const version = Constants.expoConfig?.version;
  const open = async (url: string) => {
    setFailed(false);
    try { await Linking.openURL(url); }
    catch { setFailed(true); }
  };

  return <View style={styles.section}>
    <SettingsGroup title="Thông tin">
      {legalLinks.map(link => <SettingsRow key={link.url} role="link" icon={link.icon} label={link.label} hint="Mở trong trình duyệt"
        onPress={() => { void open(link.url); }} />)}
    </SettingsGroup>
    {failed ? <Text accessibilityRole="alert" style={[typography.body, { color: colors.danger }]}>
      Không mở được liên kết. Hãy thử lại.
    </Text> : null}
    <Text style={[typography.caption, styles.version, { color: colors.muted }]}>Phiên bản {version ?? 'chưa xác định'}</Text>
  </View>;
}

const baseStyles = StyleSheet.create({
  section: { gap: spacing.sm },
  version: { textAlign: 'center' },
});
