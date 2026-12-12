import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, PanResponder, Text, View, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { EdgeSwipeBack, completesBackSwipe, edgeOf, isSidewaysPull } from '../../src/shared/ui/layout/EdgeSwipeBack';
import { edgeSwipeBackEnabled } from '../../src/bootstrap/edgeSwipeRoutes';
import { useBackBlocked } from '../../src/shared/lib/backGuard';

const WIDTH = Dimensions.get('window').width;
const touch = (pageX: number) => ({ nativeEvent: { pageX } }) as unknown as GestureResponderEvent;
const event = {} as GestureResponderEvent;
const gesture = (dx: number, dy = 0): PanResponderGestureState => ({ stateID: 1, dx, dy, vx: 0, vy: 0, moveX: dx, moveY: dy, x0: 0, y0: 0, numberActiveTouches: 1 });
type Callbacks = {
  onStartShouldSetPanResponderCapture: (e: GestureResponderEvent) => boolean;
  onMoveShouldSetPanResponderCapture: (e: GestureResponderEvent, g: PanResponderGestureState) => boolean;
  onPanResponderGrant: (e: GestureResponderEvent, g: PanResponderGestureState) => void;
  onPanResponderRelease: (e: GestureResponderEvent, g: PanResponderGestureState) => void;
};
const responder = () => (PanResponder.create as jest.Mock).mock.calls.at(-1)![0] as Callbacks;

/** A finger that lands at `startX`, moves, and lifts. Returns whether the page let this component take the gesture over. */
const pull = async (startX: number, dx: number, dy = 0) => {
  const callbacks = responder();
  const letThrough = callbacks.onStartShouldSetPanResponderCapture(touch(startX));
  const takesOver = callbacks.onMoveShouldSetPanResponderCapture(event, gesture(dx, dy));
  if (takesOver) {
    await act(() => callbacks.onPanResponderGrant(event, gesture(0)));
    await act(() => callbacks.onPanResponderRelease(event, gesture(dx, dy)));
  }
  return { letThrough, takesOver };
};
beforeEach(() => { jest.spyOn(PanResponder, 'create'); });
afterEach(() => { jest.restoreAllMocks(); });

test('pulling in from the left edge far enough goes back, and so does the right edge', async () => {
  const onBack = jest.fn();
  await render(<EdgeSwipeBack onBack={onBack}><Text>page</Text></EdgeSwipeBack>);
  await pull(5, 80);
  expect(onBack).toHaveBeenCalledTimes(1);
  await pull(WIDTH - 5, -80);
  expect(onBack).toHaveBeenCalledTimes(2);
});

test('a touch is never held back from the page: taps and scrolling at the edge still work', async () => {
  const onBack = jest.fn();
  await render(<EdgeSwipeBack onBack={onBack}><Text>page</Text></EdgeSwipeBack>);
  const callbacks = responder();
  expect(callbacks.onStartShouldSetPanResponderCapture(touch(4))).toBe(false);
  expect(callbacks.onStartShouldSetPanResponderCapture(touch(WIDTH - 4))).toBe(false);
  // A vertical scroll that starts at the edge is not taken over.
  expect(callbacks.onMoveShouldSetPanResponderCapture(event, gesture(2, 40))).toBe(false);
  expect(onBack).not.toHaveBeenCalled();
});

test('a sideways pull that starts away from the edges is left to the page', async () => {
  const onBack = jest.fn();
  await render(<EdgeSwipeBack onBack={onBack}><Text>page</Text></EdgeSwipeBack>);
  expect((await pull(200, 120)).takesOver).toBe(false);
  expect((await pull(60, 120)).takesOver).toBe(false);
  expect(onBack).not.toHaveBeenCalled();
});

test('a short pull, the wrong direction or a mostly vertical pull stay on the page', async () => {
  const onBack = jest.fn();
  await render(<EdgeSwipeBack onBack={onBack}><Text>page</Text></EdgeSwipeBack>);
  await pull(5, 40);
  await pull(5, -90);
  await pull(WIDTH - 5, 90);
  await pull(5, 80, 120);
  expect(onBack).not.toHaveBeenCalled();
});

test('shows the arrow while the finger is pulling and takes it away afterwards', async () => {
  await render(<EdgeSwipeBack onBack={jest.fn()}><Text>page</Text></EdgeSwipeBack>);
  const callbacks = responder();
  callbacks.onStartShouldSetPanResponderCapture(touch(5));
  await act(() => callbacks.onPanResponderGrant(event, gesture(0)));
  expect(screen.getByTestId('edge-swipe-left-hint')).toBeOnTheScreen();
  await act(() => callbacks.onPanResponderRelease(event, gesture(10)));
  expect(screen.queryByTestId('edge-swipe-left-hint')).toBeNull();
});

test('switched off, the page gets no handlers at all, so a flashcard swipe near the edge is never read as going back', async () => {
  await render(<EdgeSwipeBack enabled={false} onBack={jest.fn()}><Text>page</Text></EdgeSwipeBack>);
  expect(screen.getByTestId('edge-swipe-root').props.onStartShouldSetResponderCapture).toBeUndefined();
  expect(screen.getByText('page')).toBeOnTheScreen();
});

test('does not go back while a screen says it must not be left', async () => {
  const onBack = jest.fn();
  const Busy = () => { useBackBlocked(true); return <View />; };
  await render(<EdgeSwipeBack onBack={onBack}><Busy /></EdgeSwipeBack>);
  await pull(5, 90);
  expect(onBack).not.toHaveBeenCalled();
});

test('the distance rules', () => {
  expect(edgeOf(0, WIDTH)).toBe('left');
  expect(edgeOf(20, WIDTH)).toBe('left');
  expect(edgeOf(21, WIDTH)).toBeUndefined();
  expect(edgeOf(WIDTH - 20, WIDTH)).toBe('right');
  expect(isSidewaysPull('left', 12, 2)).toBe(true);
  expect(isSidewaysPull('left', 12, 30)).toBe(false);
  expect(isSidewaysPull('right', -12, 2)).toBe(true);
  expect(completesBackSwipe('left', 64, 10)).toBe(true);
  expect(completesBackSwipe('left', 63, 0)).toBe(false);
  expect(completesBackSwipe('right', -64, 10)).toBe(true);
  expect(completesBackSwipe('right', 80, 0)).toBe(false);
});

test('only sub-pages allow it: never the flashcard rounds, tutorial, lobby, voting, result or the four tabs', () => {
  for (const allowed of [['account', '[flow]'], ['account', 'delete-account'], ['push-settings'], ['inbox'], ['inbox-result'], ['report-history'], ['room', 'join'], ['join'], ['join', '[code]']]) {
    expect(edgeSwipeBackEnabled(allowed)).toBe(true);
  }
  for (const blocked of [[], ['(tabs)'], ['index'], ['friends'], ['history'], ['profile'], ['tutorial'], ['room', 'lobby'], ['room', 'setup'], ['room', 'vote'],
    ['room', 'final-round'], ['room', 'result'], ['room', 'no-consensus'], ['room', 'create'], ['welcome'], ['continue-session']]) {
    expect(edgeSwipeBackEnabled(blocked)).toBe(false);
  }
});
