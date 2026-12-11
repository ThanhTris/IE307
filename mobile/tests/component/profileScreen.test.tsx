import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import ProfileRoute from '../../src/app/profile';
import { useRoomRepository } from '../../src/bootstrap/RoomRepositoryProvider';
import { ProfileScreen } from '../../src/features/account/screens/ProfileScreen';
import { ProfileSettings } from '../../src/features/account/components/ProfileSettings';
import { AppPreferencesProvider } from '../../src/shared/lib/AppPreferences';
import { HelpProvider } from '../../src/features/support/HelpProvider';
import { clearLastFailure, recordLastFailure } from '../../src/shared/errors/incident';
import { lightColors } from '../../src/shared/theme/tokens';

const mockRouter = { canDismiss: jest.fn(() => true), dismissAll: jest.fn(), replace: jest.fn(), push: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void) => jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]),
}));
jest.mock('../../src/bootstrap/RoomRepositoryProvider', () => ({ useRoomRepository: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null), setItemAsync: jest.fn().mockResolvedValue(undefined),
}));

const guest = { id: 'fixture-guest', displayName: 'Minh', isGuest: true, createdAt: '2026-11-16T00:00:00Z' };

test('guest profile opens the live sign-in and link-email routes', async () => {
  const navigate = jest.fn();
  await render(<ProfileScreen user={guest} onNavigate={navigate} onHome={jest.fn()} onLogout={jest.fn()} />);
  expect(screen.getByText('M', { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Minh' })).toBeOnTheScreen();
  expect(screen.getByText('Khách')).toBeOnTheScreen();
  expect(screen.getByText('Liên kết email để giữ dữ liệu')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Liên kết email' }));
  expect(navigate.mock.calls).toEqual([['/account/sign-in'], ['/account/link']]);
});

test('the account screen starts with the profile card, ends with log out and has no delete row', async () => {
  const navigate = jest.fn();
  await render(<ProfileScreen user={{ ...guest, isGuest: false }} canDeleteAccount onNavigate={navigate} onHome={jest.fn()} onLogout={jest.fn()} />);
  const labels = screen.getAllByRole('button').map(node => node.props.accessibilityLabel as string);
  expect(labels[0]).toBe('Sửa hồ sơ');
  expect(labels.at(-1)).toBe('Đăng xuất');
  expect(labels.indexOf('Giao diện')).toBeLessThan(labels.indexOf('Đăng xuất'));
  // Deleting the account now sits at the end of "Sửa hồ sơ".
  expect(screen.queryByTestId('profile-delete-account-btn')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Sửa hồ sơ' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
  expect(navigate.mock.calls).toEqual([['/account/edit-profile'], ['/account/change-password']]);
});

test('a guest deletes the guest data from the account group', async () => {
  const navigate = jest.fn();
  await render(<ProfileScreen user={guest} canDeleteAccount onNavigate={navigate} onHome={jest.fn()} onLogout={jest.fn()} />);
  await fireEvent.press(screen.getByTestId('profile-delete-account-btn'));
  expect(screen.getByRole('button', { name: 'Xóa dữ liệu khách' })).toBeOnTheScreen();
  expect(navigate).toHaveBeenCalledWith('/account/delete-account');
});

test('logout sheet offers Stay and Logout without a redundant Close button', async () => {
  const logout = jest.fn().mockResolvedValue(true);
  await render(<ProfileScreen user={{ ...guest, isGuest: false }} onNavigate={jest.fn()} onHome={jest.fn()} onLogout={logout} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng xuất' }));
  expect(screen.getByText('Đăng xuất?')).toBeOnTheScreen();
  expect(screen.getByText('Đăng nhập lại để xem tiếp bạn bè và lịch sử của bạn.')).toBeOnTheScreen();
  expect(screen.queryByText(/tài khoản khách/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Đóng' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Ở lại' }));
  expect(screen.queryByText('Đăng xuất?')).toBeNull();
  expect(logout).not.toHaveBeenCalled();
});

test('guest can change and save appearance and font size without account settings', async () => {
  await render(<AppPreferencesProvider>
    <ProfileScreen user={guest} onNavigate={jest.fn()} onHome={jest.fn()} onLogout={jest.fn()} />
  </AppPreferencesProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Giao diện' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Tối' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cỡ chữ' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Lớn' }));
  expect(screen.getByText('Cài đặt')).toHaveStyle({ fontSize: 26 });
  expect(screen.getByText('Cài đặt')).not.toHaveStyle({ color: lightColors.text });
  expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(expect.any(String),
    expect.stringContaining('"appearance":"dark","textSize":"large"'));
  expect(screen.queryByLabelText('Thông báo')).toBeNull();
  expect(screen.queryByLabelText('Lưu lịch sử bữa ăn')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Xóa lịch sử' })).toBeNull();
});

test('profile skips the no-session screen during logout and redirects after cleanup', async () => {
  let finishLogout!: (ok: boolean) => void;
  const logout = jest.fn(() => new Promise<boolean>(resolve => { finishLogout = resolve; }));
  const useSession = jest.mocked(useRoomRepository);
  type SessionContext = ReturnType<typeof useRoomRepository>;
  const active: SessionContext = {
    repository: {
      getSessionApi: () => undefined,
      getCurrentUser: () => ({ ...guest, isGuest: false }),
      getApiClient: () => ({ getHistoryConsent: async () => ({ ok: true, data: { personal: false, group: false } }) }),
    } as unknown as SessionContext['repository'], status: 'active', issue: 'none', mode: 'real',
    user: { ...guest, isGuest: false }, isInitializing: false, logout, restoreSession: jest.fn(), ensureSession: jest.fn(),
  };
  useSession.mockReturnValue(active);
  const view = await render(<ProfileRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng xuất' }));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Đăng xuất' }).at(-1)!);
  expect(logout).toHaveBeenCalledTimes(1);

  useSession.mockReturnValue({ ...active, status: 'blocked', user: null, issue: 'no-session' });
  await view.rerender(<ProfileRoute />);
  expect(screen.queryByText('Chưa có phiên')).toBeNull();
  expect(mockRouter.replace).not.toHaveBeenCalled();

  useSession.mockReturnValue({ ...active, status: 'empty', user: null, issue: 'no-session' });
  await act(async () => { finishLogout(true); });
  expect(mockRouter.dismissAll).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith('/welcome');
  expect(screen.queryByText('Chưa có phiên')).toBeNull();
});

test('profile settings save real preferences, update personal consent and confirm history deletion', async () => {
  const history = {
    readConsent: jest.fn().mockResolvedValue({ ok: true, data: { personal: false, group: true } }),
    updateConsent: jest.fn().mockResolvedValue({ ok: true, data: undefined }),
    deletePersonal: jest.fn().mockResolvedValue({ ok: true, data: undefined }),
  };
  await render(<AppPreferencesProvider><ProfileSettings history={history} /></AppPreferencesProvider>);

  await fireEvent.press(screen.getByRole('button', { name: 'Cỡ chữ' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Lớn' }));
  expect(screen.getByText('Cài đặt')).toHaveStyle({ fontSize: 26 });
  await fireEvent.press(screen.getByRole('button', { name: 'Giao diện' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Tối' }));
  expect(screen.getByText('Cài đặt')).not.toHaveStyle({ color: lightColors.text });
  await fireEvent(screen.getByLabelText('Thông báo'), 'valueChange', false);
  expect(screen.getByLabelText('Thông báo')).toHaveProp('value', false);
  expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(expect.any(String),
    expect.stringContaining('"notifications":false'));

  expect(screen.getByLabelText('Chọn món bằng nút bấm')).toHaveProp('value', false);
  await fireEvent(screen.getByLabelText('Chọn món bằng nút bấm'), 'valueChange', true);
  expect(screen.getByLabelText('Chọn món bằng nút bấm')).toHaveProp('value', true);
  expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(expect.any(String),
    expect.stringContaining('"buttonVoting":true'));

  await fireEvent(screen.getByLabelText('Lưu lịch sử bữa ăn'), 'valueChange', true);
  expect(history.updateConsent).toHaveBeenCalledWith({ scope: 'personal', consent: true });
  expect(screen.getByLabelText('Lưu lịch sử bữa ăn')).toHaveProp('value', true);
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa lịch sử' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Hủy' }));
  expect(history.deletePersonal).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa lịch sử' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa' }));
  expect(history.deletePersonal).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Đã xóa lịch sử cá nhân')).toBeOnTheScreen();
});

test('Profile opens Help from its settings, with the recent incident ready to attach', async () => {
  clearLastFailure();
  recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'room/lobby', action: 'start' });
  await render(<HelpProvider segments={['profile']}><AppPreferencesProvider>
    <ProfileScreen user={guest} onNavigate={jest.fn()} onHome={jest.fn()} onLogout={jest.fn()} />
  </AppPreferencesProvider></HelpProvider>);

  expect(screen.queryByRole('button', { name: 'Báo lỗi' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Trợ giúp & báo lỗi' }));
  // Short answers first; the form opens from them with the recent failure offered as an attachment.
  expect(screen.getByRole('header', { name: 'Trợ giúp' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Quên mật khẩu thì làm sao?' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Báo lỗi' }));
  expect(screen.getByRole('header', { name: 'Báo lỗi' })).toBeOnTheScreen();
  expect(screen.getByRole('switch', { name: 'Gửi kèm thông tin lỗi gần nhất' })).toHaveProp('value', true);
  // Reporting a person never carries the technical failure and needs a description.
  await fireEvent.press(screen.getByRole('radio', { name: 'Báo cáo người dùng' }));
  expect(screen.queryByRole('switch', { name: 'Gửi kèm thông tin lỗi gần nhất' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled();
  clearLastFailure();
});
