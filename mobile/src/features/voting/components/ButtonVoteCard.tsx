import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { PoolDish } from '../../../data/api';
import { VoteChoiceRow, type Palette, type VoteValue } from '../../../shared/ui';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { CardStack } from './CardStack';
import { DishCardFace, VoteStamp } from './SwipeDishCard';

/** How long the choice stays on screen before the next card, so people see what they just picked. */
export const BUTTON_VOTE_FEEDBACK_MS = 420;
/** The last card does not advance: after this the buttons come back if the ballot did not move the screen on. */
const RELEASE_MS = 600;

/**
 * Round 1 with buttons: the same card as swiping, three equal choices under it. A press marks the button, stamps the card
 * and sends it the way a swipe would go (left, flip, right) before the vote is handed over.
 */
export function ButtonVoteCard({ dish, locked, onVote, colors }: { dish: PoolDish; locked: boolean; onVote: (vote: VoteValue) => void; colors: Palette }) {
  const styles = useScaledStyles(baseStyles);
  const { width } = useWindowDimensions();
  const [picked, setPicked] = useState<VoteValue>();
  const [stamp] = useState(() => new Animated.Value(0));
  const [leave] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(false);
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const pending = timers.current;
    return () => { active = false; subscription.remove(); pending.forEach(clearTimeout); };
  }, []);

  const choose = (vote: VoteValue) => {
    if (busy.current || locked) return;
    busy.current = true;
    setPicked(vote);
    if (reduceMotion) stamp.setValue(1);
    else Animated.sequence([
      Animated.timing(stamp, { toValue: 1, duration: 110, useNativeDriver: true }),
      Animated.delay(110),
      Animated.timing(leave, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
    timers.current.push(setTimeout(() => {
      onVote(vote);
      timers.current.push(setTimeout(() => {
        busy.current = false;
        stamp.setValue(0);
        leave.setValue(0);
        setPicked(undefined);
      }, RELEASE_MS));
    }, BUTTON_VOTE_FEEDBACK_MS));
  };

  const tone: Record<VoteValue, string> = { NO: colors.danger, WANT: colors.primary, OK: colors.link };
  const direction = picked === 'NO' ? -1 : picked === 'OK' ? 1 : 0;
  const transform = [
    { perspective: 900 },
    { translateX: leave.interpolate({ inputRange: [0, 1], outputRange: [0, direction * width * 1.3] }) },
    { rotate: leave.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${direction * 10}deg`] }) },
    { rotateY: leave.interpolate({ inputRange: [0, 1], outputRange: ['0deg', picked === 'WANT' ? '-90deg' : '0deg'] }) },
  ];

  return <View testID="button-dish-card" style={styles.root}>
    <CardStack>
      <Animated.View style={{ transform }}>
        <DishCardFace dish={dish} colors={colors} />
        {picked ? <VoteStamp vote={picked} color={tone[picked]} opacity={stamp} colors={colors} /> : null}
      </Animated.View>
    </CardStack>
    <VoteChoiceRow testID="round-one-vote-buttons" selected={picked} disabled={locked || picked !== undefined} locked={locked} onChoose={choose} colors={colors} />
  </View>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1, gap: 12 },
});
