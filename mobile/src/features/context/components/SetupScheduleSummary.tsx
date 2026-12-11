import { Pressable, StyleSheet} from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon } from '../../../shared/ui/icons/AppIcon';
import { formatSchedule } from '../services/dishSetup';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** The chosen time. The whole card is the button that reopens the schedule sheet; there is no separate "Sửa". */
export function SetupScheduleSummary({ value, onEdit, disabled }: { value: string; onEdit?: () => void; disabled?: boolean }) {
  const styles = useScaledStyles(baseStyles);
  const { box, large } = useTextScale();
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  const off = disabled || !onEdit;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Đổi giờ hẹn, đang chọn ${formatSchedule(value)}`} accessibilityState={{ disabled: off }} disabled={off} onPress={onEdit}
    style={({ pressed }) => [styles.row, box(56), { borderColor: colors.green, backgroundColor: colors.warm, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}>
    <AppIcon name="calendar" size={20} color={colors.primary} />
    <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.85 })} style={[styles.time, { color: colors.text }, textStyle(600)]}>{formatSchedule(value)}</Text>
  </Pressable>;
}
const baseStyles = StyleSheet.create({
  row: { minHeight: 56, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  time: { fontSize: 15, lineHeight: 22, textAlign: 'center', flexShrink: 1 },
});
