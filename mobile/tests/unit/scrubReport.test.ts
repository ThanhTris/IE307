import { REDACTED, scrubBreadcrumb, scrubSentryEvent, scrubString } from '../../src/shared/observability/scrubReport';
import {
  __resetCrashReportingForTests,
  initCrashReporting,
  isCrashReportingEnabled,
  triggerPreviewTestCrash,
} from '../../src/shared/observability/crashReporting';

describe('GM-62 scrubReport & crashReporting privacy filter', () => {
  afterEach(() => {
    __resetCrashReportingForTests();
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    delete process.env.EXPO_PUBLIC_APP_ENV;
    delete process.env.EXPO_PUBLIC_ALLOW_TEST_CRASH;
  });

  test('scrubString strips JWT, Bearer tokens, emails, room codes, OTPs and query secrets', () => {
    const sample =
      'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c ' +
      'user=alice@example.com https://app.local/join/AB23CD mã phòng: XY78ZW otp: 654321 ?token=secret123';
    const clean = scrubString(sample);
    expect(clean).not.toContain('eyJhbGci');
    expect(clean).not.toContain('alice@example.com');
    expect(clean).not.toContain('AB23CD');
    expect(clean).not.toContain('XY78ZW');
    expect(clean).not.toContain('654321');
    expect(clean).not.toContain('secret123');
    expect(clean).toContain(REDACTED);
  });

  test('scrubSentryEvent removes user PII, Authorization headers, votes, room codes and breadcrumb secrets', () => {
    const rawEvent = {
      message: 'Failed for alice@example.com in /join/GCD789',
      user: { id: 'u-1', email: 'alice@example.com', ip_address: '1.2.3.4' },
      request: {
        url: 'https://example.supabase.co/rest/v1/rpc/dish_session?apikey=secretkey',
        headers: { Authorization: 'Bearer super-secret-jwt-value', 'content-type': 'application/json' },
        data: { votes: [{ dishId: 'd1', choice: 'WANT' }], roomCode: 'GCD789', email: 'alice@example.com' },
      },
      extra: {
        ballot: { d1: 'NO' },
        latitude: 10.7769,
        longitude: 106.7009,
        safeScreen: 'room/vote',
      },
      breadcrumbs: [
        {
          category: 'http',
          message: 'POST Authorization Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.abc123456789',
          data: { Authorization: 'Bearer abcdef123456', email: 'bob@example.com', votes: ['WANT'] },
        },
      ],
    };

    const scrubbed = scrubSentryEvent(rawEvent);
    const serialized = JSON.stringify(scrubbed);

    expect(scrubbed).not.toHaveProperty('user');
    expect(serialized).not.toContain('alice@example.com');
    expect(serialized).not.toContain('bob@example.com');
    expect(serialized).not.toContain('super-secret-jwt-value');
    expect(serialized).not.toContain('abcdef123456');
    expect(serialized).not.toContain('GCD789');
    expect(serialized).not.toContain('WANT');
    expect(serialized).not.toContain('10.7769');
    expect(serialized).not.toContain('secretkey');
    expect((scrubbed.extra as Record<string, unknown>).safeScreen).toBe('room/vote');
  });

  test('scrubBreadcrumb sanitizes nested data and message', () => {
    const crumb = scrubBreadcrumb({
      message: 'Email bob@uit.edu.vn otp 123456',
      data: { password: 'MyPassword!1', room_code: 'BCD234', step: 'submit' },
    });
    const text = JSON.stringify(crumb);
    expect(text).not.toContain('bob@uit.edu.vn');
    expect(text).not.toContain('123456');
    expect(text).not.toContain('MyPassword!1');
    expect(text).not.toContain('BCD234');
    expect((crumb.data as Record<string, unknown>).step).toBe('submit');
  });

  test('crash reporting stays disabled when EXPO_PUBLIC_SENTRY_DSN is absent and test crash is locked outside staging', () => {
    expect(initCrashReporting('')).toBe(false);
    expect(isCrashReportingEnabled()).toBe(false);

    process.env.EXPO_PUBLIC_APP_ENV = 'production';
    process.env.EXPO_PUBLIC_ALLOW_TEST_CRASH = '1';
    expect(triggerPreviewTestCrash()).toBe(false);
  });
});

describe('Sentry init options', () => {
  test('leaves release to the SDK so it carries the installed versionCode', () => {
    const init = jest.fn();
    jest.doMock('@sentry/react-native', () => ({ init, captureException: jest.fn() }));
    __resetCrashReportingForTests();
    expect(initCrashReporting('https://key@example.invalid/1')).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
    expect(init.mock.calls[0]?.[0]).not.toHaveProperty('release');
    expect(init.mock.calls[0]?.[0]).not.toHaveProperty('dist');
    __resetCrashReportingForTests();
    jest.dontMock('@sentry/react-native');
  });
});
