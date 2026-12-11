import { SWIPE_THRESHOLD, swipeVote } from '../../src/features/voting/services/swipeVote';

test('a drag past the threshold votes, a short slow one springs back', () => {
  expect(swipeVote({ gestureDx: SWIPE_THRESHOLD + 1, vx: 0.1 })).toBe('OK');
  expect(swipeVote({ gestureDx: -SWIPE_THRESHOLD - 1, vx: -0.1 })).toBe('NO');
  expect(swipeVote({ gestureDx: 60, vx: 0.2 })).toBeNull();
  expect(swipeVote({ gestureDx: -60, vx: -0.2 })).toBeNull();
});

test('a busy phone reports the drag short: the release point decides', () => {
  // Seen on the emulator: the last move said -43 px while the finger had travelled 650 px.
  expect(swipeVote({ gestureDx: -43, releaseDx: -650, vx: 0 })).toBe('NO');
  expect(swipeVote({ gestureDx: 20, releaseDx: 500, vx: 0 })).toBe('OK');
  // A release point that is missing or nearer than the last move does not shrink the drag.
  expect(swipeVote({ gestureDx: 200, releaseDx: Number.NaN, vx: 0 })).toBe('OK');
  expect(swipeVote({ gestureDx: 200, releaseDx: 20, vx: 0 })).toBe('OK');
});

test('a quick flick counts, but only in the direction it moves', () => {
  expect(swipeVote({ gestureDx: 50, vx: 0.9 })).toBe('OK');
  expect(swipeVote({ gestureDx: -50, vx: -0.9 })).toBe('NO');
  expect(swipeVote({ gestureDx: 50, vx: -0.9 })).toBeNull();
  // A tiny wobble is not a flick.
  expect(swipeVote({ gestureDx: 10, vx: 2 })).toBeNull();
});
