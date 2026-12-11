import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../forms/ScaledText';
import { AppIcon } from '../icons/AppIcon';
import { useTextScale } from '../../lib/textScale';
import { useScaledStyles } from '../../lib/scaledStyles';
import type { Palette } from '../types';
import type { VoteValue } from '../cards/DishCard';

const CHOICES = [
  { vote: 'NO', label: 'Không ăn', icon: 'close' },
  { vote: 'WANT', label: 'Muốn ăn', icon: 'heart' },
  { vote: 'OK', label: 'Ăn được', icon: 'check' },
] as const;

/** A small line under a button; the tutorial names the matching gesture there and ticks it once tried. */
export type VoteCaption = { text: string; done?: boolean; doneTestID?: string };

/**
 * The three round 1 choices, always in one row of equal columns: Không ăn, Muốn ăn, Ăn được. The icon sits above the
 * words so the labels keep their full size and no button drops to a new line.
 */
export function VoteChoiceRow({ selected, disabled = false, locked = false, captions, onChoose, colors, testID }: {
  selected?: VoteValue; disabled?: boolean; locked?: boolean; captions?: Record<VoteValue, VoteCaption>;
  onChoose: (vote: VoteValue) => void; colors: Palette; testID?: string;
}) {
  const styles = useScaledStyles(baseStyles);
  const { large, v } = useTextScale();
  const tone: Record<VoteValue, string> = { NO: colors.danger, WANT: colors.primary, OK: colors.link };
  // Buttons and captions sit in two rows, so a caption that wraps can never make its own button shorter than the others.
  return <View style={styles.group}>
    <View testID={testID} style={styles.row}>
    {CHOICES.map(choice => {
      const picked = selected === choice.vote;
      // Picked: filled with its own colour. With nothing picked, only "Muốn ăn" is filled, as the strongest choice.
      const filled = picked || (choice.vote === 'WANT' && !selected);
      const background = filled ? tone[choice.vote] : choice.vote === 'OK' ? colors.warm : colors.surface;
      const foreground = filled ? colors.onPrimary : tone[choice.vote];
      return <Pressable
          key={choice.vote}
          accessibilityRole="button"
          accessibilityLabel={choice.label}
          accessibilityState={{ disabled, selected: picked }}
          disabled={disabled}
          onPress={() => onChoose(choice.vote)}
          style={({ pressed }) => [
            styles.column,
            styles.button,
            {
              minHeight: v(52), paddingHorizontal: 4, paddingVertical: v(8),
              borderColor: tone[choice.vote], backgroundColor: background,
              borderWidth: picked ? 3 : 1,
              opacity: locked || (disabled && !picked) ? 0.45 : pressed ? 0.72 : 1,
              transform: [{ scale: pressed ? 0.95 : picked ? 1.04 : 1 }],
            },
          ]}
        >
          <AppIcon name={picked ? 'check' : choice.icon} size={18} color={foreground} />
          <Text {...(large ? { numberOfLines: 2 } : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 })} style={[styles.label, { color: foreground }]}>{choice.label}</Text>
        </Pressable>;
    })}
    </View>
    {captions ? <View style={styles.captions}>
      {CHOICES.map(({ vote }) => <View key={vote} style={[styles.column, styles.caption]}>
        {captions[vote].done ? <AppIcon testID={captions[vote].doneTestID} name="check" size={14} color={colors.primary} /> : null}
        <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 })} style={[styles.captionText, { color: colors.muted }]}>{captions[vote].text}</Text>
      </View>)}
    </View> : null}
  </View>;
}

const baseStyles = StyleSheet.create({
  group: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 8, paddingTop: 2 },
  captions: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  column: { flex: 1, flexBasis: 0, minWidth: 0 },
  button: { borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { flexShrink: 1, fontFamily: 'InterSemiBold', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  captionText: { flexShrink: 1, fontFamily: 'InterMedium', fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
