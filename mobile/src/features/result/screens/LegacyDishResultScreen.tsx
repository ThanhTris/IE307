import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { DishResultFrame } from '../components/DishResultFrame';
import { ResultDishArtwork } from '../../../shared/ui/result/ResultDishArtwork';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** A received winner-only result is never upgraded to a fabricated scored podium. */
export function LegacyDishResultScreen({ name, onHome, onNewSession }: { name: string; onHome: () => void; onNewSession: () => void }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  return <DishResultFrame onHome={onHome} onNewSession={onNewSession}><View style={styles.body}>
    <ResultDishArtwork label={name} size={160} colors={colors} winner />
    <Text style={[styles.caption, { color: colors.muted }, textStyle(500)]}>Món đã chọn của phiên trước</Text>
    <Text accessibilityRole="header" style={[styles.name, { color: colors.text }, textStyle(700)]}>{name}</Text>
    <Text style={[styles.caption, { color: colors.muted }, textStyle(400)]}>Phiên cũ không có dữ liệu điểm và bảng xếp hạng.</Text>
  </View></DishResultFrame>;
}
const baseStyles = StyleSheet.create({ body: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingVertical: 32 }, name: { fontSize: 28, lineHeight: 36, textAlign: 'center' }, caption: { fontSize: 14, lineHeight: 22, textAlign: 'center' } });
