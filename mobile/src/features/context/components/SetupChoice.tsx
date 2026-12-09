import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { ChoiceIconView, type ChoiceIcon } from '../../../shared/ui/icons/ChoiceIcon';
import { SetupCheckboxRow } from './SetupCheckboxRow';
import { useTextScale } from '../../../shared/lib/textScale';

/** Minimum height of a stacked tile; a one-word tile is as tall as a two-line one, and tiles in a row share a height. */
export const STACKED_TILE_HEIGHT = 100;
/** Two label lines at the normal font size; grows with the system font scale. */
const LABEL_LINES_HEIGHT = 40;
const LABEL_LINE_HEIGHT = 20;
/** Height of a compact stacked tile (icon + one label line). */
export const COMPACT_TILE_HEIGHT = 78;

export function SetupChoice({ label, selected, onPress, disabled, icon, stacked = false, compact = false, checkbox = false, columns = 2, fill = false }: {
  label: string; selected: boolean; onPress: () => void; disabled?: boolean;
  icon?: ChoiceIcon; stacked?: boolean; /** A shorter stacked tile for short one-line labels (meal slots). */ compact?: boolean; checkbox?: boolean; columns?: 1 | 2 | 3;
  /** Inside a ChoiceGrid row: share the row equally (flex 1); without it the tile flexes by `columns`. */
  fill?: boolean;
}) {
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { scale, large } = useTextScale();
  // Large text: a tall tile becomes a short row (icon, then the words), and nothing is shrunk to fit.
  const row = stacked && large, tile = stacked && !large;
  if (checkbox) return <SetupCheckboxRow label={label} checked={selected} onPress={onPress} disabled={disabled} icon={icon} highlight />;
  const sizing = fill ? { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 } : { flexBasis: large || columns === 1 ? '100%' : columns === 3 ? '28%' : '44%' };
  return <Pressable accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.choice, tile && styles.stacked, tile && compact && styles.compact, row && styles.row, sizing, { borderColor: selected ? colors.green : colors.line, backgroundColor: selected ? colors.warm : colors.surface, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}>
    {icon ? <View style={tile ? styles.iconSlot : undefined}><ChoiceIconView icon={icon} size={24} color={selected ? colors.primary : colors.text} /></View> : null}
    {tile
      // Two lines of label space on every tile: icons and borders line up whatever the text length.
      ? <View style={[styles.labelSlot, { minHeight: Math.ceil((compact ? LABEL_LINE_HEIGHT : LABEL_LINES_HEIGHT) * Math.max(1, scale)) }]}><Text textBreakStrategy="balanced" numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.stackedLabel, { color: colors.text }, textStyle(600)]}>{breakLabel(label)}</Text></View>
      : <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 })} style={[styles.label, large && styles.largeLabel, { color: colors.text }, textStyle(600)]}>{row && label.length > ROW_LINE_CHARS ? breakLabel(label) : label}</Text>}
  </Pressable>;
}

/** Roughly what one full-width row holds at 200% on a 360dp phone; only longer labels need a chosen break. */
const ROW_LINE_CHARS = 14;
const NBSP = ' ';
const glue = (text: string) => text.replace(/ /g, NBSP);
/**
 * Long tile labels break at their last separator instead of wherever the width runs out, and the words of each part are
 * glued together: "Mì / Miến / Hủ tiếu" becomes "Mì / Miến" + "Hủ tiếu" (never "Hủ" + "tiếu"), "Đồ chiên & Xiên que"
 * becomes "Đồ chiên &" + "Xiên que".
 */
export function breakLabel(label: string): string {
  if (label.length <= 9) return glue(label);
  const slash = label.lastIndexOf(' / '), amp = label.lastIndexOf(' & ');
  if (slash < 0 && amp < 0) return glue(label);
  return slash > amp ? `${glue(label.slice(0, slash))}\n${glue(label.slice(slash + 3))}` : `${glue(label.slice(0, amp))}${NBSP}&\n${glue(label.slice(amp + 3))}`;
}
const styles = StyleSheet.create({
  choice: { flexGrow: 1, flexShrink: 1, flexBasis: '44%', minHeight: 52, padding: 12, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  stacked: { flexDirection: 'column', minHeight: STACKED_TILE_HEIGHT, paddingHorizontal: 4, paddingVertical: 10, gap: 4, justifyContent: 'center' },
  compact: { minHeight: COMPACT_TILE_HEIGHT, paddingVertical: 8 },
  row: { minHeight: 56, justifyContent: 'flex-start', paddingHorizontal: 14, gap: 10 },
  largeLabel: { flex: 1, textAlign: 'left' },
  iconSlot: { height: 30, alignItems: 'center', justifyContent: 'center' },
  labelSlot: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, lineHeight: 21, flexShrink: 1, textAlign: 'center' },
  stackedLabel: { fontSize: 15, lineHeight: 19, textAlign: 'center' },
});
