/**
 * Pages where swiping in from the left or right screen edge goes back. These are sub-pages only: round 1 and 2 flashcards,
 * the tutorial, the lobby, room setup, voting, the result and the four tabs never appear here, because a swipe there means
 * something else (a card vote, a swipe-to-delete row) or would leave a room by accident.
 */
const EDGE_SWIPE_BACK_ROUTES: ReadonlySet<string> = new Set([
  'account/[flow]', 'account/delete-account', 'push-settings', 'inbox', 'inbox-result', 'report-history',
  'room/join', 'join', 'join/index', 'join/[code]',
]);

export function edgeSwipeBackEnabled(segments: readonly string[]): boolean {
  return EDGE_SWIPE_BACK_ROUTES.has(segments.filter(segment => !segment.startsWith('(')).join('/'));
}
