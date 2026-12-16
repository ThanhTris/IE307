import { googleDisplayName, GOOGLE_REDIRECT, parseGoogleCallback } from '../../src/data/auth/googleCallback';
import { AuthHttpTransport } from '../../src/data/auth/transport';

const now = Date.parse('2026-12-16T10:00:00Z');
const verifier = 'v'.repeat(64);
const googleUser = (metadata: Record<string, unknown>) => ({
  id: 'fixture-google-user', is_anonymous: false, created_at: '2026-12-16T09:00:00Z',
  email: 'nguoi.dung@example.test', user_metadata: metadata,
});
const tokens = (user: unknown) => ({
  access_token: 'fixture-access', refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 3600, expires_at: now / 1000 + 3600, user,
});
function setup(...responses: Response[]) {
  const fetchFn = jest.fn(async () => responses.shift() ?? new Response('{}', { status: 500 }));
  const transport = new AuthHttpTransport({ baseUrl: 'https://auth.example.test', publicKey: 'sb_publishable_fixture', now: () => now, fetchFn });
  return { transport, fetchFn };
}

test('the authorize address asks Supabase for Google with a PKCE challenge and our redirect', () => {
  const { transport } = setup();
  const url = new URL(transport.googleAuthorizeUrl('challenge-value', GOOGLE_REDIRECT));
  expect(url.origin + url.pathname).toBe('https://auth.example.test/auth/v1/authorize');
  expect(url.searchParams.get('provider')).toBe('google');
  expect(url.searchParams.get('redirect_to')).toBe(GOOGLE_REDIRECT);
  expect(url.searchParams.get('code_challenge')).toBe('challenge-value');
  expect(url.searchParams.get('code_challenge_method')).toBe('s256');
  expect(url.searchParams.get('prompt')).toBe('select_account');
});

test('inside Expo Go the callback is read against the exp:// address that was asked for', () => {
  const expo = 'exp://localhost:8083/--/auth-callback';
  expect(parseGoogleCallback(`${expo}?code=abcdef12345`, expo)).toEqual({ kind: 'code', code: 'abcdef12345' });
  expect(parseGoogleCallback(`${GOOGLE_REDIRECT}?code=abcdef12345`, expo)).toEqual({ kind: 'failed' });
});

test.each([
  [`${GOOGLE_REDIRECT}?code=abcdef12345`, { kind: 'code', code: 'abcdef12345' }],
  [`${GOOGLE_REDIRECT}?error=access_denied&error_description=x`, { kind: 'cancelled' }],
  [`${GOOGLE_REDIRECT}?error=server_error`, { kind: 'failed' }],
  [`${GOOGLE_REDIRECT}`, { kind: 'failed' }],
  [`${GOOGLE_REDIRECT}?code=short`, { kind: 'failed' }],
  ['gi-cung-duoc://other?code=abcdef12345', { kind: 'failed' }],
  ['https://evil.example/?code=abcdef12345', { kind: 'failed' }],
])('the link the browser comes back with is read as %s', (url, expected) => {
  expect(parseGoogleCallback(url)).toEqual(expected);
});

test('a display name comes from the Google profile, trimmed to 24 characters, with a safe fallback', () => {
  expect(googleDisplayName({ full_name: '  Nguyễn Thanh Trí  ' }, 'a@b.test')).toBe('Nguyễn Thanh Trí');
  expect(googleDisplayName({ name: 'N'.repeat(40) }, undefined)).toBe('N'.repeat(24));
  expect(googleDisplayName({ full_name: '\u0007\n' }, 'abc@b.test')).toBe('abc');
  expect(googleDisplayName({}, undefined)).toBe('Người dùng');
});

test('the one-time code is traded for a session; a profile that already has a name is used as it is', async () => {
  const { transport, fetchFn } = setup(new Response(JSON.stringify(tokens(googleUser({ display_name: 'Trí' })))));
  const session = await transport.signInWithGoogleCode('code-from-browser', verifier);
  expect(session.user).toEqual({ id: 'fixture-google-user', displayName: 'Trí', isGuest: false, createdAt: '2026-12-16T09:00:00Z' });
  expect(fetchFn).toHaveBeenCalledTimes(1);
  expect(fetchFn).toHaveBeenCalledWith('https://auth.example.test/auth/v1/token?grant_type=pkce', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ auth_code: 'code-from-browser', code_verifier: verifier }),
  }));
});

test('a Google profile without display_name gets one saved before the session is returned', async () => {
  const named = googleUser({ display_name: 'Trí Nguyễn', full_name: 'Trí Nguyễn' });
  const { transport, fetchFn } = setup(
    new Response(JSON.stringify(tokens(googleUser({ full_name: 'Trí Nguyễn' })))),
    new Response(JSON.stringify(named)),
  );
  const session = await transport.signInWithGoogleCode('code-from-browser', verifier);
  expect(session.user.displayName).toBe('Trí Nguyễn');
  expect(fetchFn).toHaveBeenLastCalledWith('https://auth.example.test/auth/v1/user', expect.objectContaining({
    method: 'PUT', body: JSON.stringify({ data: { display_name: 'Trí Nguyễn' } }),
    headers: expect.objectContaining({ Authorization: 'Bearer fixture-access' }),
  }));
});

test('an invalid code or verifier is refused before any request, and a guest answer is never accepted', async () => {
  const { transport, fetchFn } = setup(new Response(JSON.stringify(tokens({ ...googleUser({ display_name: 'Trí' }), is_anonymous: true }))));
  await expect(transport.signInWithGoogleCode('', verifier)).rejects.toMatchObject({ error: { messageKey: 'INVALID_INPUT' } });
  await expect(transport.signInWithGoogleCode('code', 'short')).rejects.toMatchObject({ error: { messageKey: 'INVALID_INPUT' } });
  expect(fetchFn).not.toHaveBeenCalled();
  await expect(transport.signInWithGoogleCode('code-from-browser', verifier)).rejects.toMatchObject({ error: { messageKey: 'MALFORMED_RESPONSE' } });
});
