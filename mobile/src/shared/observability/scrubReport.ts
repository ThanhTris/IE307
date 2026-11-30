/**
 * Strips authentication tokens, personal info, room invite codes, OTPs, coordinates and raw votes
 * from every crash payload and breadcrumb before anything can leave the device (GM-62).
 */

const SENSITIVE_KEY = /^(authorization|apikey|api_key|x-api-key|cookie|set-cookie|token|access_token|refresh_token|accesstoken|refreshtoken|bearer|password|passcode|email|e-mail|otp|verification_code|votes|ballot|ballots|choice|choices|roomcode|room_code|invite_code|code|latitude|longitude|lat|lng|coords|coordinates|ip_address|ip|phone|secret|service_role)$/i;

const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/-]{8,}=*/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const JOIN_URL_CODE_RE = /(\/join\/)([A-HJ-NP-Z2-9]{6})\b/gi;
const LABELED_ROOM_CODE_RE = /(\b(?:room[_\s-]?code|code|mã\s*phòng|phòng)\s*[:=#]?\s*)([A-HJ-NP-Z2-9]{6})\b/gi;
const OTP_RE = /(\b(?:otp|mã\s*xác\s*minh|verification[_\s-]?code)\s*[:=#]?\s*)(\d{6})\b/gi;
const QUERY_SECRET_RE = /([?&](?:token|access_token|refresh_token|apikey|key|code|email|otp)=)[^&\s]+/gi;

export const REDACTED = '[REDACTED]';

export function scrubString(value: string): string {
  return value
    .replace(JWT_RE, REDACTED)
    .replace(BEARER_RE, `Bearer ${REDACTED}`)
    .replace(EMAIL_RE, REDACTED)
    .replace(JOIN_URL_CODE_RE, `$1${REDACTED}`)
    .replace(LABELED_ROOM_CODE_RE, `$1${REDACTED}`)
    .replace(OTP_RE, `$1${REDACTED}`)
    .replace(QUERY_SECRET_RE, `$1${REDACTED}`);
}

export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return REDACTED;
  if (typeof value === 'string') return scrubString(value);
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => scrubValue(item, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY.test(key)) {
      out[key] = REDACTED;
    } else {
      out[key] = scrubValue(entry, depth + 1);
    }
  }
  return out;
}

export function scrubBreadcrumb<T extends Record<string, unknown>>(breadcrumb: T): T {
  const next: Record<string, unknown> = { ...breadcrumb };
  if (typeof next.message === 'string') {
    next.message = scrubString(next.message);
  }
  if (next.data && typeof next.data === 'object') {
    next.data = scrubValue(next.data);
  }
  return next as T;
}

export function scrubSentryEvent<T extends Record<string, unknown>>(event: T): T {
  const next: Record<string, unknown> = { ...event };

  // Never attach user identity, email or IP address to crash telemetry.
  delete next.user;

  if (typeof next.message === 'string') {
    next.message = scrubString(next.message);
  }

  if (next.request && typeof next.request === 'object') {
    next.request = scrubValue(next.request);
  }
  if (next.extra && typeof next.extra === 'object') {
    next.extra = scrubValue(next.extra);
  }
  if (next.contexts && typeof next.contexts === 'object') {
    next.contexts = scrubValue(next.contexts);
  }
  if (next.tags && typeof next.tags === 'object') {
    next.tags = scrubValue(next.tags);
  }

  if (next.exception && typeof next.exception === 'object') {
    const exc = { ...(next.exception as Record<string, unknown>) };
    if (Array.isArray(exc.values)) {
      exc.values = exc.values.map(item => {
        if (!item || typeof item !== 'object') return item;
        const entry = { ...(item as Record<string, unknown>) };
        if (typeof entry.value === 'string') entry.value = scrubString(entry.value);
        return entry;
      });
    }
    next.exception = exc;
  }

  if (Array.isArray(next.breadcrumbs)) {
    next.breadcrumbs = next.breadcrumbs.map(item =>
      item && typeof item === 'object' ? scrubBreadcrumb(item as Record<string, unknown>) : item,
    );
  } else if (next.breadcrumbs && typeof next.breadcrumbs === 'object') {
    const wrapped = { ...(next.breadcrumbs as Record<string, unknown>) };
    if (Array.isArray(wrapped.values)) {
      wrapped.values = wrapped.values.map(item =>
        item && typeof item === 'object' ? scrubBreadcrumb(item as Record<string, unknown>) : item,
      );
    }
    next.breadcrumbs = wrapped;
  }

  return next as T;
}
