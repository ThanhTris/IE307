import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { AppIcon, type VoteValue } from '../../../shared/ui';
import { radii, spacing } from '../../../shared/theme/tokens';

/** The order the practice asks for: swipe left, double tap, swipe right. */
export const PRACTICE_ORDER: readonly VoteValue[] = ['NO', 'WANT', 'OK'];

/**
 * Coach mark laid over the practice card: a dimmed veil with a hand that shows the next gesture to try, over and over,
 * and three dots for how many are done. There is no text; the hand is the instruction. The veil lets every touch through,
 * so the person does the gesture on the card itself.
 */
export function TutorialGestureHint({ next, tried, reduceMotion }: { next: VoteValue; tried: readonly VoteValue[]; reduceMotion?: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    t.setValue(0);
    if (reduceMotion) return undefined;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: next === 'WANT' ? 900 : 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.delay(450),
    ]));
    loop.start();
    return () => loop.stop();
  }, [next, reduceMotion, t]);
  const side = next === 'NO' ? -1 : 1;
  // Swipes slide the hand across the card; the double tap presses it down twice and sends out a ring each time.
  const slide = t.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [-side * 70, -side * 70, side * 70, side * 70] });
  const fade = t.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0] });
  const press = t.interpolate({ inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1], outputRange: [1, 0.8, 1, 1, 0.8, 1, 1] });
  const ring = t.interpolate({ inputRange: [0, 0.15, 0.4, 0.6, 0.85, 1], outputRange: [0.9, 0.9, 1.7, 0.9, 1.7, 1.7] });
  const ringFade = t.interpolate({ inputRange: [0, 0.15, 0.4, 0.6, 0.85, 1], outputRange: [0, 0.7, 0, 0.7, 0, 0] });
  const tap = next === 'WANT';
  return <View testID={`tutorial-hint-${next}`} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.veil}>
    <View style={styles.stage}>
      {tap
        ? <>
          <Animated.View style={[styles.ring, { opacity: reduceMotion ? 0.7 : ringFade, transform: [{ scale: reduceMotion ? 1.3 : ring }] }]} />
          <Animated.View style={{ transform: [{ scale: reduceMotion ? 1 : press }] }}><AppIcon name="hand" size={56} color="#FFFFFF" strokeWidth={1.75} /></Animated.View>
        </>
        : <View style={styles.swipeRow}>
          <View style={side < 0 ? undefined : styles.flip}><AppIcon name="back" size={36} color="#FFFFFF" strokeWidth={2.5} /></View>
          <Animated.View style={[styles.slider, reduceMotion ? { transform: [{ translateX: side * 24 }] } : { opacity: fade, transform: [{ translateX: slide }] }]}>
            <AppIcon name="hand" size={56} color="#FFFFFF" strokeWidth={1.75} />
          </Animated.View>
          <View style={side < 0 ? styles.flip : undefined}><AppIcon name="next" size={36} color="#FFFFFF" strokeWidth={2.5} /></View>
        </View>}
    </View>
    <View style={styles.dots}>
      {PRACTICE_ORDER.map(value => <View key={value} style={[styles.dot, tried.includes(value) ? styles.dotDone : value === next ? styles.dotNow : undefined]} />)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  veil: { ...StyleSheet.absoluteFill, borderRadius: radii.xl, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  stage: { alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 96 },
  swipeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '70%' },
  slider: { position: 'absolute', alignSelf: 'center', left: '50%', marginLeft: -28 },
  flip: { transform: [{ scaleX: -1 }] },
  ring: { position: 'absolute', width: 72, height: 72, borderRadius: 36, borderWidth: 3, borderColor: '#FFFFFF' },
  dots: { position: 'absolute', bottom: spacing.md, flexDirection: 'row', gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotNow: { backgroundColor: '#FFFFFF' },
  dotDone: { backgroundColor: '#46C34F' },
});
