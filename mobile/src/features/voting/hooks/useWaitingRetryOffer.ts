import { useEffect, useState } from 'react';

/** How long the app may take to enter the waiting room by itself before a manual retry is offered. */
export const WAITING_RETRY_DELAY_MS = 8000;

/**
 * Whether to show "Thử lại vào phòng chờ". The app enters the waiting room on its own, so the link stays hidden while
 * that runs and appears only after it failed, or if nothing happened for a while. Once shown it stays through a manual
 * retry, until the transition is no longer needed.
 */
export function useWaitingRetryOffer(error: string | null, pending: boolean): boolean {
  const [offered, setOffered] = useState(false);
  if (error && !offered) setOffered(true);
  if (!error && !pending && offered) setOffered(false);
  useEffect(() => {
    if (!pending || error || offered) return;
    const timer = setTimeout(() => setOffered(true), WAITING_RETRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pending, error, offered]);
  return Boolean(error) || (offered && pending);
}
