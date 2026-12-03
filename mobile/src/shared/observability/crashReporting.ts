import Constants from 'expo-constants';
import { getAppEnvironment } from '../lib/appEnv';
import { scrubBreadcrumb, scrubSentryEvent, scrubString, scrubValue } from './scrubReport';

export type CrashContext = {
  screen?: string;
  action?: string;
  errorCode?: string;
};

type SentryLike = {
  init: (options: Record<string, unknown>) => void;
  captureException: (error: unknown, hint?: Record<string, unknown>) => unknown;
  nativeCrash?: () => void;
};

let initialized = false;
let enabled = false;
let cachedSentry: SentryLike | null | undefined;

function loadSentry(): SentryLike | null {
  if (cachedSentry !== undefined) return cachedSentry;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@sentry/react-native') as SentryLike;
    cachedSentry = mod && typeof mod.init === 'function' ? mod : null;
  } catch {
    cachedSentry = null;
  }
  return cachedSentry;
}

export function buildReleaseIdentifier(): string {
  const pkg = Constants.expoConfig?.android?.package ?? 'vn.gicungduoc.mobile';
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const versionCode = Constants.expoConfig?.android?.versionCode ?? 0;
  return `${pkg}@${version}+${versionCode}`;
}

export function isCrashReportingEnabled(): boolean {
  return enabled;
}

/**
 * Initializes Sentry only when EXPO_PUBLIC_SENTRY_DSN is explicitly configured.
 * Without a DSN (local dev, CI, Expo Go without telemetry), reporting stays completely off.
 */
export function initCrashReporting(dsnOverride?: string): boolean {
  if (initialized) return enabled;
  initialized = true;
  const dsn = (dsnOverride ?? process.env.EXPO_PUBLIC_SENTRY_DSN ?? '').trim();
  if (!dsn) {
    enabled = false;
    return false;
  }
  const sentry = loadSentry();
  if (!sentry) {
    enabled = false;
    return false;
  }
  sentry.init({
    dsn,
    enabled: true,
    sendDefaultPii: false,
    release: buildReleaseIdentifier(),
    environment: getAppEnvironment(),
    beforeSend: (event: Record<string, unknown>) => scrubSentryEvent(event),
    beforeBreadcrumb: (breadcrumb: Record<string, unknown>) => scrubBreadcrumb(breadcrumb),
  });
  enabled = true;
  return true;
}

/** Captures an unexpected failure with strictly scrubbed context (screen, action, errorCode). */
export function captureException(error: unknown, context?: CrashContext): void {
  if (!enabled) return;
  const sentry = loadSentry();
  if (!sentry) return;
  const tags: Record<string, string> = {};
  if (context?.screen) tags.screen = scrubString(context.screen);
  if (context?.action) tags.action = scrubString(context.action);
  if (context?.errorCode) tags.error_code = scrubString(context.errorCode);
  try {
    sentry.captureException(error, {
      tags,
      extra: context ? scrubValue(context) : undefined,
    });
  } catch {
    // Telemetry must never crash the application.
  }
}

/**
 * Safe development logger that scrubs tokens, emails, room codes and raw payloads.
 * Produces no output in release builds.
 */
export function logSafeWarning(scope: string, summary: string): void {
  if (!__DEV__) return;
  console.warn(`[${scrubString(scope)}]`, scrubString(summary).slice(0, 240));
}

/**
 * Opt-in preview-only native crash trigger for verifying Sentry source maps on preview APKs (GM-62).
 * Completely disabled in production and unless EXPO_PUBLIC_ALLOW_TEST_CRASH=1 is explicitly set.
 */
export function triggerPreviewTestCrash(): boolean {
  if (getAppEnvironment() !== 'staging' || process.env.EXPO_PUBLIC_ALLOW_TEST_CRASH !== '1') {
    return false;
  }
  const sentry = loadSentry();
  if (sentry?.nativeCrash) {
    sentry.nativeCrash();
    return true;
  }
  return false;
}

/** Test-only reset helper. */
export function __resetCrashReportingForTests(): void {
  initialized = false;
  enabled = false;
  cachedSentry = undefined;
}
