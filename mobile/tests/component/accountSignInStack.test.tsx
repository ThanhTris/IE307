import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import AccountRoute from '../../src/app/account/[flow]';
import { RoomRepositoryProvider } from '../../src/bootstrap/RoomRepositoryProvider';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/data/local/outbox', () => ({
  getDurableOutbox: jest.fn().mockReturnValue({
    clearIdentity: jest.fn().mockResolvedValue(undefined),
    retryPendingPrivateDeletions: jest.fn().mockResolvedValue(undefined),
  }),
}));

function response(status: number, body: unknown): Response {
  return { status, ok: status >= 200 && status < 300, json: async () => body, headers: new Headers() } as Response;
}

const rawUser = {
  id: '00000000-0000-4000-8000-000000000054', is_anonymous: false, user_metadata: { display_name: 'QA' },
  created_at: '2026-11-26T10:00:00Z', email: 'tester@example.test', email_confirmed_at: '2026-11-26T10:00:00Z',
};

afterEach(() => jest.restoreAllMocks());

// After an expired session, Home hands over to Welcome, so "/" is not in the stack when the person signs in.
test('signing in from Welcome leaves no account screen under Home', async () => {
  jest.spyOn(globalThis, 'fetch').mockImplementation(async url => {
    const path = String(url);
    if (path.endsWith('/auth/v1/user')) return response(200, rawUser);
    if (path.endsWith('/auth/v1/token?grant_type=password')) {
      return response(200, { user: rawUser, access_token: 'fixture-access', refresh_token: 'fixture-refresh', token_type: 'bearer', expires_in: 600 });
    }
    return response(200, { ok: true, data: { personal: false, group: false } });
  });
  await renderRouter({
    _layout: () => <RoomRepositoryProvider baseUrl="http://localhost:54321" publicKey="sb_publishable_fixture">
      <Stack screenOptions={{ headerShown: false }} />
    </RoomRepositoryProvider>,
    index: () => <Text>Home</Text>,
    welcome: () => <Text>Welcome</Text>,
    'account/[flow]': AccountRoute,
  }, { initialUrl: '/welcome' });
  for (const flow of ['sign-in', 'sign-up', 'sign-in']) {
    await act(async () => { router.push({ pathname: '/account/[flow]', params: { flow } }); });
  }

  // The stack keeps earlier forms mounted, so the one being used is the last.
  const last = <T,>(items: T[]) => items[items.length - 1]!;
  await waitFor(() => expect(screen.getAllByLabelText('Email').length).toBeGreaterThan(0));
  await fireEvent.changeText(last(screen.getAllByLabelText('Email')), 'tester@example.test');
  await fireEvent.changeText(last(screen.getAllByLabelText('Mật khẩu')), 'right-password-1');
  await fireEvent.press(last(screen.getAllByRole('button', { name: 'Đăng nhập' })));

  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(router.canGoBack()).toBe(false);
});

test('forgot password starts with the email typed on sign in, and the next visit starts empty', async () => {
  await renderRouter({
    _layout: () => <RoomRepositoryProvider baseUrl="http://localhost:54321" publicKey="sb_publishable_fixture">
      <Stack screenOptions={{ headerShown: false }} />
    </RoomRepositoryProvider>,
    welcome: () => <Text>Welcome</Text>,
    'account/[flow]': AccountRoute,
  }, { initialUrl: '/welcome' });
  await act(async () => { router.push({ pathname: '/account/[flow]', params: { flow: 'sign-in' } }); });
  await fireEvent.changeText(await screen.findByLabelText('Email'), '  tester@example.test ');
  await fireEvent.press(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
  await waitFor(() => expect(screen).toHavePathname('/account/recovery'));
  const last = <T,>(items: T[]) => items[items.length - 1]!;
  expect(last(screen.getAllByLabelText('Email'))).toHaveDisplayValue('tester@example.test');
  // The address never becomes part of the navigation URL.
  expect(screen).toHaveSearchParams({ flow: 'recovery' });

  await act(async () => { router.back(); });
  await act(async () => { router.push({ pathname: '/account/[flow]', params: { flow: 'recovery' } }); });
  expect(last(screen.getAllByLabelText('Email'))).toHaveDisplayValue('');
});
