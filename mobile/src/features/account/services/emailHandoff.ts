/**
 * Carries the address typed on Sign in to Forgot password. Kept in memory only: a route param would put the
 * address into the navigation URL. The receiving screen clears it as soon as it has mounted.
 */
let pending = '';

export const handOverEmail = (email: string): void => { pending = email.trim(); };
export const handedOverEmail = (): string => pending;
export const clearHandedOverEmail = (): void => { pending = ''; };
