import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon } from '../../../shared/ui/icons/AppIcon';
import { radii, spacing } from '../../../shared/theme/tokens';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

const members = [
  { name: 'Linh', note: 'Chủ phòng · Sẵn sàng', ready: true },
  { name: 'Nam', note: 'Sẵn sàng', ready: true },
  { name: 'Bạn', note: 'Đang chọn khẩu vị', ready: false },
];

/** Example waiting room; nothing here talks to a server. */
export function TutorialLobbyScene() {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  return <View style={styles.root}>
    {members.map(member => <View key={member.name} accessible style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={[styles.avatar, { backgroundColor: colors.warm }]}><Text style={[styles.name, { color: colors.text }, textStyle(700)]}>{member.name.slice(0, 1)}</Text></View>
      <View style={styles.who}>
        <Text style={[styles.name, { color: colors.text }, textStyle(600)]}>{member.name}</Text>
        <Text style={[styles.note, { color: colors.muted }, textStyle(400)]}>{member.note}</Text>
      </View>
      <AppIcon name={member.ready ? 'success' : 'hourglass'} size={24} color={member.ready ? colors.primary : colors.muted} />
    </View>)}
  </View>;
}
const baseStyles = StyleSheet.create({
  root: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radii.xl, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  who: { flex: 1 },
  name: { fontSize: 16, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 20 },
});
