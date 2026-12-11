/** How far a card must be dragged to count as a vote (px). */
export const SWIPE_THRESHOLD = 110;
/** A quick flick counts even when it is shorter than the threshold (px/ms, px). */
const FLICK_SPEED = 0.5;
const FLICK_MIN = 30;

/**
 * Which vote a released drag means: right = Ăn được (OK), left = Không ăn (NO), null = spring back.
 * A busy phone can deliver the last move event late, so the drag looks shorter than the finger went; the release point
 * (`releaseDx`) and a quick flick count too.
 */
export function swipeVote({ gestureDx, releaseDx, vx }: { gestureDx: number; releaseDx?: number; vx: number }): 'OK' | 'NO' | null {
  const dx = releaseDx !== undefined && Number.isFinite(releaseDx) && Math.abs(releaseDx) > Math.abs(gestureDx) ? releaseDx : gestureDx;
  const flick = Math.abs(dx) > FLICK_MIN && Math.abs(vx) > FLICK_SPEED && Math.sign(vx) === Math.sign(dx);
  if (dx > SWIPE_THRESHOLD || (flick && dx > 0)) return 'OK';
  if (dx < -SWIPE_THRESHOLD || (flick && dx < 0)) return 'NO';
  return null;
}
