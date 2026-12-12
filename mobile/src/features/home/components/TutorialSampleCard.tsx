import { useCallback } from 'react';
import { Animated, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useTextScale } from '../../../shared/lib/textScale';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon, VoteChoiceRow, type VoteValue } from '../../../shared/ui';
import { radii, spacing } from '../../../shared/theme/tokens';
import { useTutorialCardMotion } from '../hooks/useTutorialCardMotion';
import { PRACTICE_ORDER, TutorialGestureHint } from './TutorialGestureHint';

const name = 'Phở bò';
const choices: Record<VoteValue, { label: string; gesture: string }> = {
  NO: { label: 'Không ăn', gesture: 'Vuốt trái' },
  WANT: { label: 'Muốn ăn', gesture: 'Chạm 2 lần' },
  OK: { label: 'Ăn được', gesture: 'Vuốt phải' },
};

/** Practice card for round 1: the gestures and the buttons below never reach a room or a ballot. */
export function TutorialSampleCard({ vote, onVote, onGesture, tried }: { vote?: VoteValue; onVote: (value: VoteValue) => void; onGesture?: (value: VoteValue) => void; tried?: readonly VoteValue[] }) {
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { height } = useWindowDimensions(), { large } = useTextScale();
  // A swipe or a double tap on the card counts as trying that gesture; the buttons below only choose.
  const onCardVote = useCallback((value: VoteValue) => { onVote(value); onGesture?.(value); }, [onVote, onGesture]);
  const motion = useTutorialCardMotion({ enabled: true, vote, onVote: onCardVote });
  // The card takes all the room left over, like the card on the voting screen. Large text gives it a lower floor so the
  // three buttons stay on screen above "Tiếp".
  const cardHeight = large ? 160 : Math.round(Math.max(260, Math.min(380, height * 0.34)));
  const chosen = vote ? choices[vote] : undefined;
  // The hand shows the next gesture still to try; once all three were done the overlay goes away.
  const nextGesture = tried ? PRACTICE_ORDER.find(value => !tried.includes(value)) : undefined;
  const caption = (value: VoteValue) => ({ text: choices[value].gesture });
  return <View style={styles.root}>
    <Animated.View testID="tutorial-swipe-card" {...motion.panHandlers} style={[styles.motion, !motion.reduceMotion && { transform: [...motion.position.getTranslateTransform(), { rotate: motion.rotate }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Mở món ${name}`} accessibilityHint="Thẻ mẫu. Chạm 2 lần để thử chọn Muốn ăn." onPress={motion.tap} unstable_pressDelay={0}
        style={[styles.card, large && styles.compact, { minHeight: cardHeight, backgroundColor: vote === 'WANT' ? colors.warm : colors.surface, borderColor: vote ? colors.green : colors.line }]}>
        <Animated.View testID="tutorial-want-glow" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.glow, { opacity: motion.flashOpacity, backgroundColor: colors.green }]} />
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.dragLabels}>
          <Animated.Text style={[styles.dragLabel, { opacity: motion.noOpacity, color: colors.text, backgroundColor: colors.warm }, textStyle(700)]}>Không ăn</Animated.Text>
          <Animated.Text style={[styles.dragLabel, { opacity: motion.okOpacity, color: colors.text, backgroundColor: colors.warm }, textStyle(700)]}>Ăn được</Animated.Text>
        </View>
        <View style={[styles.circle, large && styles.circleCompact, { backgroundColor: colors.warm }]}><AppIcon name="bowl" size={large ? 44 : 64} color={colors.text} strokeWidth={1.5} /></View>
        <Text style={[styles.name, { color: colors.text }, textStyle(700)]}>{name}</Text>
        {/* Always there (blank until a choice), so the card never changes height between states. */}
        <Text accessibilityLiveRegion="polite" style={[styles.selected, { color: colors.muted }, textStyle(600), nextGesture && chosen ? [styles.above, styles.pill, { backgroundColor: colors.surface }] : undefined]}>{chosen ? `Đã chọn: ${chosen.label}` : '\u00a0'}</Text>
        {nextGesture && tried ? <TutorialGestureHint next={nextGesture} tried={tried} reduceMotion={motion.reduceMotion} /> : null}
      </Pressable>
    </Animated.View>
    <VoteChoiceRow selected={vote} captions={{ NO: caption('NO'), WANT: caption('WANT'), OK: caption('OK') }} onChoose={onVote} colors={colors} />
  </View>;
}
const styles = StyleSheet.create({
  root: { flexGrow: 1, gap: spacing.md },
  motion: { flexGrow: 1 },
  card: { flexGrow: 1, borderWidth: 1, borderRadius: radii.xl, padding: spacing.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  compact: { padding: spacing.md, gap: spacing.xs },
  glow: { borderRadius: radii.xl },
  // Above the practice veil, so what the gesture did stays readable.
  above: { zIndex: 2 },
  pill: { paddingHorizontal: spacing.sm, borderRadius: 8, overflow: 'hidden' },
  dragLabels: { zIndex: 2, position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  dragLabel: { fontSize: 14, lineHeight: 21, padding: spacing.sm, borderRadius: 8 },
  circle: { width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center' },
  circleCompact: { width: 72, height: 72, borderRadius: 36 },
  name: { fontSize: 22, lineHeight: 30 },
  selected: { fontSize: 14, lineHeight: 21 },
});
