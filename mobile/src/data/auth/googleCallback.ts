/** Where Supabase sends the browser back to in the installed app. Expo Go uses its own exp:// address instead; every one must be on the Supabase redirect allow-list. */
export const GOOGLE_REDIRECT = 'gi-cung-duoc://auth-callback';

export type GoogleCallback =
  | { kind: 'code'; code: string }
  | { kind: 'cancelled' }
  | { kind: 'failed' };

function parameters(url: string): Map<string, string> {
  const out = new Map<string, string>();
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0]! : '';
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const at = pair.indexOf('=');
    const key = at < 0 ? pair : pair.slice(0, at);
    try { out.set(decodeURIComponent(key), at < 0 ? '' : decodeURIComponent(pair.slice(at + 1).replace(/\+/g, ' '))); }
    catch { /* A malformed escape is treated as missing. */ }
  }
  return out;
}

/**
 * Reads the link the browser came back with. Only our own redirect is trusted; the authorization code is
 * useless without the verifier that never left this device.
 */
export function parseGoogleCallback(url: string, redirectTo: string = GOOGLE_REDIRECT): GoogleCallback {
  const base = url.split(/[?#]/)[0]!;
  if (base !== redirectTo) return { kind: 'failed' };
  const params = parameters(url);
  const error = params.get('error') ?? params.get('error_code');
  if (error === 'access_denied') return { kind: 'cancelled' };
  const code = params.get('code');
  if (!error && code && /^[A-Za-z0-9._~-]{8,512}$/.test(code)) return { kind: 'code', code };
  return { kind: 'failed' };
}

/** Google gives full_name/name, not our display_name: pick a valid one (1-24 characters, no control characters). */
export function googleDisplayName(metadata: Record<string, unknown>, email: unknown): string {
  const local = typeof email === 'string' ? email.split('@')[0] : undefined;
  for (const candidate of [metadata.full_name, metadata.name, local]) {
    if (typeof candidate !== 'string') continue;
    const cleaned = [...candidate.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()].slice(0, 24).join('').trim();
    if (cleaned) return cleaned;
  }
  return 'Người dùng';
}
