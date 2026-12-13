import { Linking } from 'react-native';
import type {
  ResultActionReply,
  ResultActionTarget,
  ResultExternalAction,
} from './resultPresentation';

/**
 * GM-30 — External links and allowlist guard for result presentation.
 * Policy:
 * 1. Allowlist domain and scheme enforcement (strictly https:).
 * 2. Privacy guard: never embed auth tokens, user IDs, or secret keys in outgoing links.
 * 3. Search URLs are fallback search helpers, not verified venue assertions.
 */

const ALLOWED_HTTPS_HOSTS = new Set([
  'www.google.com',
  'maps.google.com',
  'google.com',
  'www.tiktok.com',
  'tiktok.com',
  'www.youtube.com',
  'youtube.com',
  'm.youtube.com',
]);

const SUSPICIOUS_PARAM_PATTERN = /(?:access_token|refresh_token|token|secret|password|bearer|auth|session|apikey|api_key)=/i;

export type ExternalActionReply = ResultActionReply & {
  url?: string;
  error?: string;
};

export function isValidExternalUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (trimmed.length < 5 || trimmed.length > 2048) return false;

  // Disallow javascript / data / file / vbscript schemes
  if (/^(?:javascript|data|file|vbscript):/i.test(trimmed)) return false;

  // Check for suspicious secret/token parameters in query string
  if (SUSPICIOUS_PARAM_PATTERN.test(trimmed)) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_HTTPS_HOSTS.has(host);
  } catch {
    return false;
  }
}

/** Free search link: opens the Google Maps app or site. The app itself sends no location. */
export function buildGoogleMapsUrl(target: ResultActionTarget): string {
  const cleanName = (target.dishName || '').trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`quán ${cleanName}`.trim())}`;
}

export function buildTikTokUrl(target: ResultActionTarget): string {
  const cleanName = (target.dishName || '').trim();
  return `https://www.tiktok.com/search?q=${encodeURIComponent(cleanName)}`;
}

/**
 * The TikTok app's own search link (international build in Vietnam, then the other build). TikTok does not document
 * these, so the web search stays as the fallback. They are tried only here and never accepted from outside.
 */
export function buildTikTokAppUrls(target: ResultActionTarget): string[] {
  const keyword = encodeURIComponent((target.dishName || '').trim());
  return [`snssdk1180://search?keyword=${keyword}`, `snssdk1233://search?keyword=${keyword}`];
}

export function buildYouTubeUrl(target: ResultActionTarget): string {
  const cleanName = (target.dishName || '').trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`món ${cleanName}`.trim())}`;
}

export function buildExternalUrl(action: ResultExternalAction, target: ResultActionTarget): string {
  switch (action) {
    case 'maps':
      return buildGoogleMapsUrl(target);
    case 'tiktok':
      return buildTikTokUrl(target);
    case 'youtube':
      return buildYouTubeUrl(target);
    default: {
      const exhaustiveCheck: never = action;
      throw new Error(`Unsupported external action: ${exhaustiveCheck}`);
    }
  }
}

export type UrlOpener = (url: string) => Promise<boolean | void>;

export async function openExternalAction(
  action: ResultExternalAction,
  target: ResultActionTarget,
  opener?: UrlOpener
): Promise<ExternalActionReply> {
  const url = buildExternalUrl(action, target);
  if (!isValidExternalUrl(url)) {
    return { ok: false, error: 'DISALLOWED_EXTERNAL_URL' };
  }

  if (action === 'tiktok' && !opener) {
    // No `canOpenURL` first: Android 11+ answers "no" for schemes the manifest does not list, even when they open.
    for (const appUrl of buildTikTokAppUrls(target)) {
      try {
        await Linking.openURL(appUrl);
        return { ok: true, url: appUrl };
      } catch { /* not installed: try the next one, then the web search */ }
    }
  }

  // No `canOpenURL` for web links either: when an installed app claims the site (YouTube does) and Android hides that
  // app from us, it answers "no" although opening works. `openURL` rejects when nothing can open the link.
  const open = opener ?? (async (u: string) => {
    await Linking.openURL(u);
    return true;
  });

  try {
    const result = await open(url);
    if (result === false) {
      return { ok: false, error: 'CANNOT_OPEN_URL' };
    }
    return { ok: true, url };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'FAILED_TO_OPEN_URL';
    return { ok: false, error: message };
  }
}
