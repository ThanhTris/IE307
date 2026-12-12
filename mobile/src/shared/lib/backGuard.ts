import { useEffect } from 'react';

/**
 * Screens that must not be left right now (an account change is being sent) say so here. The hardware Back button asks
 * them through its own listener; gestures that go back without that button, like the edge swipe, ask here instead.
 */
let blockers = 0;

export function isBackBlocked(): boolean {
  return blockers > 0;
}

/** While `active`, swiping back is ignored. */
export function useBackBlocked(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    blockers += 1;
    return () => { blockers -= 1; };
  }, [active]);
}
