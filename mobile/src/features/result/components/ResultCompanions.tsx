import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon } from '../../../shared/ui/icons/AppIcon';
import { resultPanel } from './resultPanel';
import type { ResultCompanion } from '../services/resultPresentation';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export function ResultCompanions({ members }: { members: readonly ResultCompanion[] }) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme(), { textStyle } = useAppFonts();
  const panel = resultPanel(colors, dark);
  if (!members.length) return null;
  return <View style={[styles.card, panel.card]}><Text accessibilityRole="header" style={[styles.heading, { color: colors.text }, textStyle(700)]}>Cùng ăn</Text>
    {/* Names wrap onto new lines instead of scrolling sideways, so no chip is cut by the card border. */}
    <View style={styles.list} collapsable={false} accessibilityRole="list" accessibilityLabel="Thành viên được phép hiển thị">
      {members.map(member => <View key={member.id} style={[styles.chip, { backgroundColor: panel.chip }]}><AppIcon name="profile" size={18} color={colors.text} /><Text style={[styles.label, { color: colors.text }, textStyle(500)]}>{member.label}</Text></View>)}
    </View>
  </View>;
}
const baseStyles = StyleSheet.create({ card: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, gap: 10 }, heading: { fontSize: 18, lineHeight: 26 }, list: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { maxWidth: '100%', borderRadius: 24, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }, icon: { width: 18, height: 18 }, label: { flexShrink: 1, fontSize: 15, lineHeight: 22 } });
