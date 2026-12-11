import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, AppIcon, type VoteValue } from '../../../shared/ui';
import { radii, spacing } from '../../../shared/theme/tokens';
import { useTutorialCardMotion } from '../hooks/useTutorialCardMotion';
import { useTextScale } from '../../../shared/lib/textScale';

const name = 'Phở bò';
const choices: readonly { value: VoteValue; label: string; gesture: string }[] = [
  { value: 'NO', label: 'Không ăn', gesture: 'Vuốt trái' },
  { value: 'OK', label: 'Ăn được', gesture: 'Vuốt phải' },
  { value: 'WANT', label: 'Muốn ăn', gesture: 'Chạm 2 lần' },
];

/** Practice card for round 1: the gestures and the buttons below never reach a room or a ballot. */
export function TutorialSampleCard({ vote, tried, onVote }: { vote?: VoteValue; tried: readonly VoteValue[]; onVote: (value: VoteValue) => void }) {
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { height } = useWindowDimensions(), { large, v } = useTextScale();
  const motion = useTutorialCardMotion({ enabled: true, vote, onVote });
  const cardHeight = Math.round(Math.max(200, Math.min(340, height * 0.34)));
  const chosen = choices.find(choice => choice.value === vote);
  return <View style={styles.root}>
    <Animated.View testID="tutorial-swipe-card" {...motion.panHandlers} style={!motion.reduceMotion && { transform: [...motion.position.getTranslateTransform(), { rotate: motion.rotate }] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Mở món ${name}`} accessibilityHint="Thẻ mẫu. Chạm 2 lần để thử chọn Muốn ăn." onPress={motion.tap} unstable_pressDelay={0}
        style={[styles.card, { minHeight: cardHeight, backgroundColor: vote === 'WANT' ? colors.warm : colors.surface, borderColor: vote ? colors.green : colors.line }]}>
        <Animated.View testID="tutorial-want-glow" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, { opacity: motion.flashOpacity, backgroundColor: colors.green }]} />
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.dragLabels}>
          <Animated.Text style={[styles.dragLabel, { opacity: motion.noOpacity, color: colors.text, backgroundColor: colors.warm }, textStyle(700)]}>Không ăn</Animated.Text>
          <Animated.Text style={[styles.dragLabel, { opacity: motion.okOpacity, color: colors.text, backgroundColor: colors.warm }, textStyle(700)]}>Ăn được</Animated.Text>
        </View>
        <View style={[styles.circle, { backgroundColor: colors.warm }]}><AppIcon name="bowl" size={64} color={colors.text} strokeWidth={1.5} /></View>
        <Text style={[styles.name, { color: colors.text }, textStyle(700)]}>{name}</Text>
        {chosen ? <Text accessibilityLiveRegion="polite" style={[styles.selected, { color: colors.muted }, textStyle(600)]}>{`Đã chọn: ${chosen.label}`}</Text> : null}
      </Pressable>
    </Animated.View>
    <View style={[styles.choices, large && [styles.choicesLarge, { gap: v(10) }]]}>
      {choices.map(choice => <View key={choice.value} style={[styles.choice, large && styles.choiceLarge]}>
        <View style={styles.hint}>
          {tried.includes(choice.value) ? <AppIcon testID={`tutorial-tried-${choice.value}`} name="check" size={16} color={colors.primary} /> : null}
          <Text style={[styles.gesture, { color: colors.muted }, textStyle(500)]}>{choice.gesture}</Text>
        </View>
        <AppButton label={choice.label} variant={vote === choice.value ? 'primary' : 'secondary'} onPress={() => onVote(choice.value)} colors={colors}
          style={styles.button} textStyle={{ fontSize: 13, lineHeight: 19, paddingHorizontal: 4, ...textStyle(600) }} />
      </View>)}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  card: { borderWidth: 1, borderRadius: radii.xl, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  glow: { borderRadius: radii.xl },
  dragLabels: { position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  dragLabel: { fontSize: 14, lineHeight: 21, padding: spacing.sm, borderRadius: 8 },
  circle: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 22, lineHeight: 30 },
  selected: { fontSize: 14, lineHeight: 21 },
  choices: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  choicesLarge: { flexDirection: 'column', alignItems: 'stretch' },
  choice: { flex: 1, minWidth: 0, gap: spacing.xs },
  choiceLarge: { flex: 0 },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  gesture: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  button: { alignSelf: 'stretch', minWidth: 0 },
});
