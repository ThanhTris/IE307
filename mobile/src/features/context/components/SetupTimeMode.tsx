import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon, type AppIconName } from '../../../shared/ui/icons/AppIcon';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

const choices: { label: string; icon: AppIconName }[] = [{ label: 'Ăn ngay', icon: 'lightning' }, { label: 'Hẹn giờ', icon: 'history' }];

/** The highlight jumps straight to the chosen half; "Hẹn giờ" opens the schedule sheet at once. */
export function SetupTimeMode({ scheduled, scheduleOpen = false, disabled, onNow, onSchedule }: { scheduled: boolean; /** The schedule sheet is open: the highlight stays on "Hẹn giờ" until it closes without a choice. */ scheduleOpen?: boolean; disabled?: boolean; onNow: () => void; onSchedule?: () => void }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { huge, v, h } = useTextScale();
  const effective = scheduled || scheduleOpen ? 1 : 0;
  const press = (index: number) => { if (index === 0) onNow(); else onSchedule?.(); };
  return <View style={[styles.segment, { borderColor: colors.line, backgroundColor: colors.surface }]}>
    <View pointerEvents="none" style={[styles.indicator, { left: effective ? '50%' : 0, backgroundColor: colors.primary }]} />
    {choices.map((item, index) => {
      const selected = effective === index, unavailable = disabled || (index === 1 && !onSchedule);
      const foreground = selected ? colors.onPrimary : colors.text;
      return <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected, disabled: unavailable }} disabled={unavailable} onPress={() => press(index)} style={[styles.option, huge && styles.optionStacked, { minHeight: v(48), paddingHorizontal: h(8), paddingVertical: v(10), opacity: unavailable ? 0.5 : 1 }]}>
        <AppIcon name={item.icon} size={20} color={foreground} /><Text style={[styles.label, { color: foreground }, textStyle(600)]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}
const baseStyles = StyleSheet.create({
  segment: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  indicator: { position: 'absolute', top: 0, bottom: 0, width: '50%', borderRadius: 10 },
  option: { flex: 1, minWidth: 0, borderRadius: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  // Very large text: icon above the words, so each half keeps its width for the label.
  optionStacked: { flexDirection: 'column', gap: 2 },
  label: { fontSize: 14, lineHeight: 21, flexShrink: 1, textAlign: 'center' },
});
