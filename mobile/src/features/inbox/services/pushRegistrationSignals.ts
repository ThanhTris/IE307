/** Lets the permission screens tell PushLifecycle that notifications were just allowed (ADR-035). */
const listeners = new Set<() => void>();

export function announceNotificationsAllowed(): void {
  for (const listener of [...listeners]) listener();
}

export function onNotificationsAllowed(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
