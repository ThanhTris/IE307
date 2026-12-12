import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Animated, PanResponder, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '../icons/AppIcon';
import { isBackBlocked } from '../../lib/backGuard';
import { useShellTheme } from '../../lib/useShellTheme';

/** How close to the screen edge a touch must start, and how far inwards the finger must travel to go back. */
export const EDGE_WIDTH = 20;
export const EDGE_TRAVEL = 64;
const START_TRAVEL = 8;

export type EdgeSide = 'left' | 'right';

/** The edge a touch started in, or nothing when it started anywhere else on the page. */
export const edgeOf = (x: number, width: number): EdgeSide | undefined => (x <= EDGE_WIDTH ? 'left' : x >= width - EDGE_WIDTH ? 'right' : undefined);

/** Distance travelled towards the middle of the screen: positive from the left edge going right, and from the right edge going left. */
export const inwardTravel = (side: EdgeSide, dx: number) => (side === 'left' ? dx : -dx);

/** A pull that is clearly sideways, so a vertical scroll that starts near the edge is never read as "go back". */
export const isSidewaysPull = (side: EdgeSide, dx: number, dy: number) => inwardTravel(side, dx) > START_TRAVEL && Math.abs(dy) * 1.5 < inwardTravel(side, dx);

/** Pulled far enough inwards, and still mostly sideways when the finger lifts. */
export const completesBackSwipe = (side: EdgeSide, dx: number, dy: number) => inwardTravel(side, dx) >= EDGE_TRAVEL && Math.abs(dy) * 1.5 < inwardTravel(side, dx);

/**
 * Swipe in from the left or the right screen edge to go back. Only wrap pages that are sub-pages: on the cards of
 * round 1 and 2, the tutorial, the lobby, voting, the result and the four tabs a swipe near the edge means something else.
 *
 * There is no strip laid over the page: every touch goes to the page as usual. Only when a touch that started within
 * 20dp of an edge turns into a clear sideways pull does this take over, so taps and scrolling at the edge still work.
 */
export function EdgeSwipeBack({ enabled = true, onBack, children }: PropsWithChildren<{ enabled?: boolean; onBack: () => void }>) {
  const { colors } = useShellTheme();
  const { width } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const [active, setActive] = useState<EdgeSide>();
  const live = useRef({ onBack, width, enabled });
  const start = useRef<EdgeSide | undefined>(undefined);
  useEffect(() => { live.current = { onBack, width, enabled }; }, [onBack, width, enabled]);
  // The responder reads refs only when a finger touches, never while rendering.
  // eslint-disable-next-line react-hooks/refs
  const handlers = useMemo(() => PanResponder.create({
    // Notes where the touch began and lets it through to whatever is under the finger.
    onStartShouldSetPanResponderCapture: event => {
      start.current = live.current.enabled ? edgeOf(event.nativeEvent.pageX, live.current.width) : undefined;
      return false;
    },
    onMoveShouldSetPanResponderCapture: (_event, gesture) => start.current !== undefined && isSidewaysPull(start.current, gesture.dx, gesture.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => { progress.setValue(0); setActive(start.current); },
    onPanResponderMove: (_event, gesture) => {
      const side = start.current;
      progress.setValue(side && isSidewaysPull(side, gesture.dx, gesture.dy) ? Math.min(1, inwardTravel(side, gesture.dx) / EDGE_TRAVEL) : 0);
    },
    onPanResponderRelease: (_event, gesture) => {
      const side = start.current;
      progress.setValue(0); setActive(undefined); start.current = undefined;
      if (side && completesBackSwipe(side, gesture.dx, gesture.dy) && !isBackBlocked()) live.current.onBack();
    },
    onPanResponderTerminate: () => { progress.setValue(0); setActive(undefined); start.current = undefined; },
  }), [progress]);
  const shift = progress.interpolate({ inputRange: [0, 1], outputRange: [active === 'right' ? 36 : -36, 0] });
  return <View testID="edge-swipe-root" style={styles.root} {...(enabled ? handlers.panHandlers : {})}>
    {children}
    {active ? <Animated.View pointerEvents="none" testID={`edge-swipe-${active}-hint`}
      style={[styles.hint, active === 'left' ? styles.left : styles.right, { opacity: progress, backgroundColor: colors.surface, borderColor: colors.lineStrong, transform: [{ translateX: shift }] }]}>
      <View style={active === 'right' ? styles.flip : undefined}><AppIcon name="back" size={20} color={colors.text} /></View>
    </Animated.View> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  left: { left: 0 },
  right: { right: 0 },
  hint: { position: 'absolute', top: '50%', marginTop: -22, width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  flip: { transform: [{ scaleX: -1 }] },
});
