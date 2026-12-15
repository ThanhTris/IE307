import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { PoolDish } from '../../../data/api';
import { AppIcon, type Palette, type VoteValue } from '../../../shared/ui';
import { ChoiceIconView } from '../../../shared/ui/icons/ChoiceIcon';
import { DishImage } from '../../../shared/ui/media';
import { formatDishPrice } from '../services/priceLabel';
import { dishCardFacts } from '../services/dishCardFacts';
import { SWIPE_THRESHOLD, swipeVote } from '../services/swipeVote';
import { useTextScale } from '../../../shared/lib/textScale';
import { SHORT_SCREEN_HEIGHT } from '../../../shared/lib/shortScreen';

const DOUBLE_TAP_MS = 320;
/** When the last drag started or ended: a tap right after it is the end of that drag, not a tap. */
const markDrag = (ref: { current: number }) => { ref.current = Date.now(); };

const LABEL: Record<VoteValue, string> = { OK: 'ĂN ĐƯỢC', NO: 'KHÔNG ĂN', WANT: 'MUỐN ĂN' };

/**
 * Static card face: photo, name, short description, then every fact the server sent (dish family, cuisine, meals,
 * temperature, flavour, region), with the price badge on the photo. Anything the API does not return is left out, never guessed.
 */
export function DishCardFace({ dish, colors }: { dish: PoolDish; colors: Palette }) {
  const price = formatDishPrice(dish);
  const facts = dishCardFacts(dish);
  // The card grows with its words (nothing is clipped); with large text the photo also gives up some height.
  const { huge } = useTextScale();
  // A short screen has no height for a photo above the words. Held sideways there is width to spare, so the photo
  // stands beside them; a small upright screen keeps it on top with a small share of the height.
  const { width, height } = useWindowDimensions();
  const short = height < SHORT_SCREEN_HEIGHT;
  const beside = short && width > height;
  return <View testID="dish-card-face" style={[styles.card, beside && styles.cardBeside, { backgroundColor: colors.surface, borderColor: colors.line }]}>
    <View style={beside && styles.photoBeside}>
      {/* React Native keeps the old aspectRatio when a style drops it, so a rotated card needs a new image view. */}
      <DishImage
        key={beside ? 'beside' : short ? 'short' : 'full'}
        uri={dish.artwork?.url}
        contentFit="cover"
        transition={0}
        style={beside ? styles.imageBeside : [styles.image, huge && styles.imageShort, short && { aspectRatio: undefined, height: Math.round(height * 0.16) }]}
        iconSize={56}
        fallbackTestID="dish-image-fallback"
        colors={colors}
      />
      {price ? <View testID="dish-price-badge" style={[styles.priceBadge, { backgroundColor: colors.surface }]}>
        <AppIcon name="coins" size={16} color={colors.link} />
        <Text numberOfLines={1} style={[styles.price, { color: colors.text }]}>{price}</Text>
      </View> : null}
    </View>
    <View testID="dish-card-info" style={[styles.info, short && styles.infoShort, beside && styles.infoBeside]}>
      <Text style={[styles.name, { color: colors.text }]}>{dish.name}</Text>
      {dish.description ? <Text style={[styles.meta, { color: colors.muted }]}>{dish.description}</Text> : null}
      {facts.length ? <View testID="dish-card-facts" style={styles.facts}>
        {facts.map(fact => <View key={fact.key} style={[styles.fact, { backgroundColor: colors.warm }]}>
          {fact.icon ? <ChoiceIconView icon={fact.icon} size={14} color={colors.link} /> : null}
          <Text style={[styles.factText, { color: colors.text }]}>{fact.label}</Text>
        </View>)}
      </View> : null}
    </View>
  </View>;
}

/** The big word across the card that says which choice was made. */
export function VoteStamp({ vote, color, opacity, colors }: { vote: VoteValue; color: string; opacity: Animated.Value | Animated.AnimatedInterpolation<number>; colors: Palette }) {
  return <Animated.View testID={`vote-stamp-${vote}`} pointerEvents="none" style={[styles.stampWrap, { opacity }]}>
    <View style={[styles.stamp, { borderColor: color, backgroundColor: colors.surface }]}><Text style={[styles.stampText, { color }]}>{LABEL[vote]}</Text></View>
  </Animated.View>;
}

/**
 * Quizlet-style card: drag right = Ăn được (OK), drag left = Không ăn (NO), double tap = Muốn ăn (WANT).
 * The current choice is spelled out in the middle of the card while dragging. TalkBack users get the same
 * three choices as accessibility actions (the button alternative to swiping).
 */
export function SwipeDishCard({ dish, currentVote, disabled, onVote, enterFlip, colors }: {
  dish: PoolDish; currentVote?: VoteValue; disabled?: boolean; onVote: (vote: VoteValue) => void; /** Arrive by flipping in (after a double tap). */ enterFlip?: boolean; colors: Palette;
}) {
  const { width } = useWindowDimensions();
  const [pan] = useState(() => new Animated.ValueXY());
  const [flash] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(1));
  // -1…0…1 = flipped away / face up / flipped in: the card turns like a flashcard.
  const [flip] = useState(() => new Animated.Value(enterFlip ? 1 : 0));
  useEffect(() => { if (enterFlip) Animated.timing(flip, { toValue: 0, duration: 170, useNativeDriver: true }).start(); }, [enterFlip, flip]);
  const [burst] = useState(() => new Animated.Value(0));
  const [flashVote, setFlashVote] = useState<VoteValue | null>(null);
  const lastTap = useRef(0), lastPan = useRef(0), leaving = useRef(false);
  const live = useRef({ disabled, onVote });
  useEffect(() => { live.current = { disabled, onVote }; });

  const fly = (vote: VoteValue, direction: number) => {
    leaving.current = true;
    Animated.timing(pan, { toValue: { x: direction * width * 1.4, y: 40 }, duration: 220, useNativeDriver: true }).start(() => live.current.onVote(vote));
  };
  /** Double tap: a heart pops and MUỐN ĂN is stamped, then the card flips over to reveal the next one. */
  const showWant = () => {
    leaving.current = true;
    setFlashVote('WANT');
    flash.setValue(0); burst.setValue(0); pulse.setValue(1);
    Animated.sequence([
      Animated.parallel([
        Animated.timing(flash, { toValue: 1, duration: 110, useNativeDriver: true }),
        Animated.spring(burst, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }),
      ]),
      Animated.delay(150),
      Animated.timing(flip, { toValue: -1, duration: 170, useNativeDriver: true }),
    ]).start(() => live.current.onVote('WANT'));
  };

  // Handlers read the refs only when a gesture happens, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => !live.current.disabled && !leaving.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    // iOS may hand the touch to the back-swipe gesture; never give it up mid-swipe.
    onPanResponderTerminationRequest: () => false,
    onMoveShouldSetPanResponderCapture: (_e, g) => !live.current.disabled && !leaving.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderGrant: () => markDrag(lastPan),
    // Sideways only: following the finger up and down as well made the card jump on iOS.
    onPanResponderMove: (_e, g) => pan.setValue({ x: g.dx, y: 0 }),
    onPanResponderRelease: (e, g) => {
      markDrag(lastPan);
      const vote = swipeVote({ gestureDx: g.dx, releaseDx: e.nativeEvent.pageX - g.x0, vx: g.vx });
      if (vote) fly(vote, vote === 'OK' ? 1 : -1);
      else Animated.spring(pan, { toValue: { x: 0, y: 0 }, friction: 6, useNativeDriver: true }).start();
    },
    onPanResponderTerminate: () => { markDrag(lastPan); Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: true }).start(); },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [pan, width]);

  const onPress = () => {
    // A drag that did not go far enough must not count as a tap (two of them would make a double tap = Muốn ăn).
    if (disabled || leaving.current || Date.now() - lastPan.current < 400) return;
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) { lastTap.current = 0; showWant(); } else lastTap.current = now;
  };

  const rotate = pan.x.interpolate({ inputRange: [-width, 0, width], outputRange: ['-14deg', '0deg', '14deg'] });
  const okOpacity = pan.x.interpolate({ inputRange: [20, SWIPE_THRESHOLD], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOpacity = pan.x.interpolate({ inputRange: [-SWIPE_THRESHOLD, -20], outputRange: [1, 0], extrapolate: 'clamp' });

  return <Animated.View {...responder.panHandlers} style={{ transform: [{ perspective: 900 }, { translateX: pan.x }, { translateY: pan.y }, { rotate }, { scale: pulse }, { rotateY: flip.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-90deg', '0deg', '90deg'] }) }] }}>
    <Pressable
      testID="swipe-dish-card"
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="adjustable"
      accessibilityLabel={`${dish.name}${currentVote ? `, đã chọn ${LABEL[currentVote].toLowerCase()}` : ''}`}
      accessibilityHint="Vuốt phải: ăn được. Vuốt trái: không ăn. Chạm 2 lần: muốn ăn."
      accessibilityActions={[{ name: 'ok', label: 'Ăn được' }, { name: 'no', label: 'Không ăn' }, { name: 'want', label: 'Muốn ăn' }]}
      onAccessibilityAction={event => {
        if (disabled) return;
        const vote = event.nativeEvent.actionName === 'ok' ? 'OK' : event.nativeEvent.actionName === 'no' ? 'NO' : 'WANT';
        live.current.onVote(vote);
      }}
    >
      <DishCardFace dish={dish} colors={colors} />
      <VoteStamp vote="OK" color={colors.green} opacity={okOpacity} colors={colors} />
      <VoteStamp vote="NO" color={colors.danger} opacity={noOpacity} colors={colors} />
      {flashVote ? <Animated.View pointerEvents="none" style={[styles.stampWrap, { opacity: flash }]}>
        <Animated.View style={{ transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }], alignItems: 'center', gap: 10 }}>
          <View style={[styles.heart, { backgroundColor: colors.surface, borderColor: colors.primary }]}><AppIcon name="heart" size={44} color={colors.primary} /></View>
          <View style={[styles.stamp, { borderColor: colors.primary, backgroundColor: colors.surface }]}><Text style={[styles.stampText, { color: colors.primary }]}>{LABEL.WANT}</Text></View>
        </Animated.View>
      </Animated.View> : null}
    </Pressable>
  </Animated.View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 24, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 16 / 10 },
  imageShort: { aspectRatio: 2 },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  // A minimum height keeps short dishes looking like a full card; long ones grow so every word stays readable.
  info: { padding: 16, gap: 4, minHeight: 236 },
  infoShort: { minHeight: 0 },
  // Side by side the photo fills the card's height, which follows the words but never drops below a readable photo.
  cardBeside: { flexDirection: 'row', minHeight: 160 },
  photoBeside: { width: '42%' },
  imageBeside: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  infoBeside: { flex: 1, justifyContent: 'center' },
  name: { fontFamily: 'InterBold', fontSize: 20, lineHeight: 28 },
  meta: { fontFamily: 'InterRegular', fontSize: 13, lineHeight: 18 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  factText: { flexShrink: 1, fontFamily: 'InterMedium', fontSize: 12, lineHeight: 16 },
  // Bottom-right of the photo: the same spot on every card, taking no room from the text.
  priceBadge: { position: 'absolute', right: 12, bottom: 12, maxWidth: '80%', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, elevation: 4, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  price: { flexShrink: 1, fontFamily: 'InterBold', fontSize: 16, lineHeight: 22 },
  stampWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  heart: { width: 84, height: 84, borderRadius: 42, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  stamp: { borderWidth: 3, borderRadius: 16, paddingHorizontal: 20, paddingVertical: 4 },
  stampText: { fontFamily: 'InterBold', fontSize: 28, lineHeight: 44, letterSpacing: 2 },
});
