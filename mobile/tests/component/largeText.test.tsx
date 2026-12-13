import { act } from 'react';
import { fireEvent, render, renderHook, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { SessionUser } from '../../src/data/api/contracts';
import type { PoolDish } from '../../src/data/api';
import { createMockApiClient } from '../mocks/api/mockApiClient';
import { HomeScreen, type HomeLiveSession } from '../../src/features/home/screens/HomeScreen';
import { DishCardFace } from '../../src/features/voting/components/SwipeDishCard';
import { useWaitingRetryOffer, WAITING_RETRY_DELAY_MS } from '../../src/features/voting/hooks/useWaitingRetryOffer';
import { formatFriendCode, parseFriendCode } from '../../src/shared/lib/friendCode';
import { keepLastWordsTogether, maxTextScale, spaceScale, spacing, useTextScale } from '../../src/shared/lib/textScale';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChoiceGrid } from '../../src/features/context/components/ChoiceGrid';
import { SetupChoice } from '../../src/features/context/components/SetupChoice';
import { DialogActions } from '../../src/shared/ui/dialogs/DialogActions';
import { AppButton } from '../../src/shared/ui/buttons/AppButton';
import { AppIcon } from '../../src/shared/ui/icons/AppIcon';
import { SettingsRow } from '../../src/features/account/components/SettingsGroup';
import { getThemeColors } from '../../src/shared/theme/tokens';
import { Text } from '../../src/shared/ui/forms/ScaledText';
import { AppPreferencesProvider } from '../../src/shared/lib/AppPreferences';
import { ReturnToRoomCard } from '../../src/features/rooms/components/ReturnToRoomCard';
import { ResultPodiumGraphic } from '../../src/shared/ui/result/ResultPodiumGraphic';
import { StatusNotice } from '../../src/shared/ui/feedback/StatusNotice';
import { IconBadge } from '../../src/shared/ui/icons/IconBadge';
import { SetupFriendsSheet } from '../../src/features/context/components/SetupFriendsSheet';
import { SheetDialog } from '../../src/shared/ui/dialogs/SheetDialog';
import { AccountAccessScreen } from '../../src/features/account/screens/AccountAccessScreen';
import { ProfileSettings } from '../../src/features/account/components/ProfileSettings';
import { JoinRoomScreen } from '../../src/features/rooms/screens/JoinRoomScreen';
import type { AccountService } from '../../src/data/auth';
import { NameWithAction } from '../../src/shared/ui/layout/NameWithAction';
import { SetupCheckboxRow } from '../../src/features/context/components/SetupCheckboxRow';

const base = getThemeColors('light');
const palette = { ...base, background: base.bg, border: base.line };
const setFontScale = (fontScale: number) => act(() => { Dimensions.set({ window: { ...Dimensions.get('window'), fontScale } }); });
const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

describe('shared text size rule', () => {
  test('headings grow less than body text and never end up smaller than it', () => {
    expect([12, 14, 15].map(maxTextScale)).toEqual([2, 2, 2]);
    // At double size a 20 title reaches 30, the same as 15 body text: it stands out by weight, not by sheer size.
    expect(maxTextScale(20)).toBe(1.5);
    expect(20 * maxTextScale(20)).toBe(15 * maxTextScale(15));
    expect(maxTextScale(36)).toBe(1.25);
    const sizes = [12, 14, 16, 18, 20, 28, 36, 52].map(size => size * maxTextScale(size));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
  });

  test('Text hands React Native the cap for its own size', async () => {
    await render(<><Text style={{ fontSize: 36 }}>Tiêu đề</Text><Text style={{ fontSize: 14 }}>Nội dung</Text><Text maxFontSizeMultiplier={1.3} style={{ fontSize: 14 }}>Tự đặt</Text></>);
    expect(screen.getByText('Tiêu đề').props.maxFontSizeMultiplier).toBe(1.25);
    expect(screen.getByText('Nội dung').props.maxFontSizeMultiplier).toBe(2);
    expect(screen.getByText('Tự đặt').props.maxFontSizeMultiplier).toBe(1.3);
  });

  test('a cap counts the in-app size too, so "Lớn" cannot push past it', async () => {
    const stored = jest.spyOn(SecureStore, 'getItemAsync').mockResolvedValue('{"textSize":"large"}');
    await render(<AppPreferencesProvider><Text maxFontSizeMultiplier={1.3} style={{ fontSize: 12 }}>Trang chủ</Text></AppPreferencesProvider>);
    await screen.findByText('Trang chủ');
    await act(async () => {});
    const label = screen.getByText('Trang chủ');
    expect(StyleSheet.flatten(label.props.style).fontSize).toBeCloseTo(12 * 1.3);
    expect(label.props.maxFontSizeMultiplier * 1.3).toBeCloseTo(1.3);
    stored.mockRestore();
  });

  test('a cap of 0 still means no limit', async () => {
    await render(<Text maxFontSizeMultiplier={0} style={{ fontSize: 12 }}>Không giới hạn</Text>);
    expect(screen.getByText('Không giới hạn').props.maxFontSizeMultiplier).toBe(0);
  });

  test.each([
    [1, false, false],
    [1.15, false, false],
    // Android reports its "1.3" setting as a float just under it.
    [1.2999999523162842, true, false],
    [1.5, true, false],
    [2, true, true],
  ])('font scale %p gives large=%p huge=%p', async (fontScale, large, huge) => {
    setFontScale(fontScale);
    const { result } = await renderHook(() => useTextScale());
    expect(result.current).toMatchObject({ large, huge });
  });
});

const user: SessionUser = { id: 'large-text-user', displayName: 'Minh', isGuest: false, createdAt: '2026-11-01T00:00:00Z' };
const session: HomeLiveSession = { status: 'active', issue: 'none', user, isInitializing: false, ensureSession: jest.fn(), restoreSession: jest.fn(), logout: jest.fn() };

async function renderHome(onQuickInvite = jest.fn()) {
  const repository = createMockApiClient({ currentUser: user, delayMs: 0 });
  jest.spyOn(repository, 'listFriends').mockResolvedValue({
    ok: true,
    data: ['Lan Bạn Thân', 'Huy Đồng Nghiệp', 'Vy Hàng Xóm', 'An Đàn Anh'].map((displayName, index) => ({
      id: `f${index}`, friendUserId: `u${index}`, displayName, friendCode: 'ABCDEF23', status: 'active' as const, since: '2026-11-01T00:00:00Z',
    })),
  });
  await render(<HomeScreen repository={repository} liveSession={session} onCreate={jest.fn()} onJoin={jest.fn()} onResume={jest.fn()} onQuickInvite={onQuickInvite} />);
  return onQuickInvite;
}

describe('home screen', () => {
  // The home screen loads several things at once; the waits below allow up to 8 s, so the test must allow more.
  jest.setTimeout(20000);
  test('normal size keeps the avatar row and the illustration', async () => {
    await renderHome();
    expect(await screen.findByText('Kèo nhanh với bạn', {}, { timeout: 8000 })).toBeOnTheScreen();
    expect(screen.getByLabelText('Danh sách bạn ăn cùng')).toBeOnTheScreen();
    expect(screen.getByTestId('brand-banner-illustration')).toBeOnTheScreen();
    expect(screen.queryByText('Rủ ăn')).toBeNull();
  });

  test('while friends load, large text gets the list placeholder instead of the avatar row', async () => {
    setFontScale(2);
    const repository = createMockApiClient({ currentUser: user, delayMs: 0 });
    jest.spyOn(repository, 'listFriends').mockReturnValue(new Promise(() => {}));
    await render(<HomeScreen repository={repository} liveSession={session} onCreate={jest.fn()} onJoin={jest.fn()} onResume={jest.fn()} />);
    expect(await screen.findByLabelText('Đang tải bạn bè')).toBeOnTheScreen();
    expect(screen.queryByTestId('avatar-row-skeleton')).toBeNull();
  });

  test('very large text lists three friends by full name and drops the illustration', async () => {
    setFontScale(2);
    const invite = await renderHome();
    expect(await screen.findByText('Huy Đồng Nghiệp', {}, { timeout: 8000 })).toBeOnTheScreen();
    expect(screen.getByText('Kèo nhanh với bạn')).toBeOnTheScreen();
    expect(screen.getAllByText('Rủ ăn')).toHaveLength(3);
    expect(screen.queryByText('An Đàn Anh')).toBeNull();
    expect(screen.getByText('Xem tất cả (4)')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Thêm bạn' })).toBeOnTheScreen();
    expect(screen.queryByTestId('brand-banner-illustration')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Rủ Vy Hàng Xóm ăn' }));
    expect(invite).toHaveBeenCalledWith('u2');
  });
});

describe('result podium', () => {
  const dishes = [
    { id: 'a', name: 'Cơm chiên', rank: 1 as const, scoreLabel: '2 điểm', winner: true },
    { id: 'b', name: 'Sandwich gà', rank: 2 as const, scoreLabel: '2 điểm' },
  ];

  test('normal size keeps names on the podium', async () => {
    await render(<ResultPodiumGraphic dishes={dishes} />);
    expect(screen.getByText('Sandwich gà')).toBeOnTheScreen();
    expect(screen.queryByTestId('podium-list')).toBeNull();
  });

  test('large text moves names and scores to a list under the pedestals', async () => {
    setFontScale(2);
    await render(<ResultPodiumGraphic dishes={dishes} />);
    expect(screen.getByTestId('podium-list')).toBeOnTheScreen();
    expect(screen.getByText(/^2\. Sandwich gà/)).toBeOnTheScreen();
    // The pedestal keeps its spoken label with the score.
    expect(screen.getByLabelText('Hạng 2 · 2 điểm')).toBeOnTheScreen();
  });
});

describe('round one card', () => {
  const dish = { roundDishId: 'r1', name: 'Lẩu cá linh điên điển', description: 'Cá linh và bông điên điển.' } as unknown as PoolDish;

  test('normal size has a minimum card height and shows every word', async () => {
    await render(<DishCardFace dish={dish} colors={palette} />);
    expect(style('dish-card-info').minHeight).toBe(236);
    expect(style('dish-card-info').height).toBeUndefined();
    expect(screen.getByText(dish.name).props.numberOfLines).toBeUndefined();
    expect(screen.getByText(dish.description!).props.numberOfLines).toBeUndefined();
  });

  test('large text lets the card grow instead of clipping or shrinking', async () => {
    setFontScale(1.5);
    await render(<DishCardFace dish={dish} colors={palette} />);
    expect(style('dish-card-info').height).toBeUndefined();
    expect(screen.getByText(dish.name).props.numberOfLines).toBeUndefined();
    expect(screen.getByText(dish.name).props.adjustsFontSizeToFit).toBeUndefined();
  });
});

describe('waiting room retry link', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const start = () => renderHook(
    ({ error, pending }: { error: string | null; pending: boolean }) => useWaitingRetryOffer(error, pending),
    { initialProps: { error: null as string | null, pending: false } },
  );

  test('stays hidden while the app enters by itself, then offers a retry if nothing happens', async () => {
    const { result, rerender } = await start();
    await rerender({ error: null, pending: true });
    expect(result.current).toBe(false);
    await act(async () => { jest.advanceTimersByTime(WAITING_RETRY_DELAY_MS); });
    expect(result.current).toBe(true);
  });

  test('appears on a failure, stays through the manual retry and leaves once the room is entered', async () => {
    const { result, rerender } = await start();
    await rerender({ error: 'Mất kết nối', pending: true });
    expect(result.current).toBe(true);
    await rerender({ error: null, pending: true });
    expect(result.current).toBe(true);
    await rerender({ error: null, pending: false });
    expect(result.current).toBe(false);
  });
});

describe('return to room card', () => {
  const repository = {
    getActiveRoom: jest.fn(async () => ({ ok: true, data: { roomId: 'room-1', code: 'F7XFRP', version: 3, state: 'ROUND_1' } })),
    getRoomSnapshot: jest.fn(async () => ({ ok: true, data: { roomId: 'room-1', code: 'F7XFRP', version: 3, state: 'ROUND_1', members: [{ userId: 'u1' }] } })),
  };

  test('large text gives the button its own line so the room code is not split', async () => {
    setFontScale(1.5);
    await render(<ReturnToRoomCard repository={repository as never} userId="u1" onReturn={jest.fn()} />);
    const card = await screen.findByRole('button', { name: 'Quay lại phòng' }, { timeout: 8000 });
    expect(StyleSheet.flatten(card.props.style).flexWrap).toBe('wrap');
    expect(screen.getByText('Phòng #F7XFRP')).toBeOnTheScreen();
  });
});

describe('friend codes', () => {
  test('are shown as two groups of four', () => {
    expect(formatFriendCode('WJ5WWJPX')).toBe('WJ5W WJPX');
  });

  test.each([
    ['WJ5WWJPX', 'WJ5WWJPX'],
    ['wj5wwjpx', 'WJ5WWJPX'],
    ['WJ5W WJPX', 'WJ5WWJPX'],
    ['wj5w-wjpx', 'WJ5WWJPX'],
    [' WJ5W WJPX ', 'WJ5WWJPX'],
    ['Tran Hang', ''],
    ['WJ5WWJPXAB', ''],
    ['Minh', ''],
  ])('search %p reads as code %p', (typed, code) => {
    expect(parseFriendCode(typed)).toBe(code);
  });
});

describe('large text layout rules', () => {
  afterEach(() => setFontScale(1));

  test('room around the text grows with it, vertical room more than side room', () => {
    expect(spaceScale(1)).toBe(1);
    expect(spaceScale(0.9)).toBe(1);
    expect(spaceScale(1.5)).toBeCloseTo(1.3);
    expect(spaceScale(2)).toBe(1.5);
    const { v, h } = spacing(2);
    expect(v(12)).toBe(18);
    // Side padding grows by at most 4, so a narrow phone keeps its width for words.
    expect(h(16)).toBe(20);
    expect(spacing(1).h(16)).toBe(16);
    // Buttons, pills and inputs grow with the text, and so do the icons beside it.
    expect(spacing(2).box(52)).toEqual({ minHeight: 78, paddingVertical: 9 });
    expect(spacing(1).box(52)).toEqual({ minHeight: 52, paddingVertical: 6 });
    // Icons beside text grow exactly as much as the text, so they keep their designed proportion; beside a title, as
    // much as the title. Illustrations (over 32) keep their size, and nothing shrinks at the small in-app size.
    expect(spacing(2).iconSize(24)).toBe(48);
    expect(spacing(1.5).iconSize(20)).toBe(30);
    expect(spacing(2).titleIconSize(28)).toBe(42);
    expect(spacing(2).iconSize(64)).toBe(64);
    expect(spacing(0.9).iconSize(24)).toBe(24);
    // Outlines thicken with the room; hairlines stay hairlines.
    expect(spacing(2).border(1)).toBeGreaterThanOrEqual(1.5);
    expect(spacing(1).border(1)).toBe(1);
    expect(spacing(2).border(StyleSheet.hairlineWidth)).toBe(StyleSheet.hairlineWidth);
  });

  test('a settings row stacks at very large text: icon and arrow or switch on top, the words below at full width', async () => {
    const rows = <>
      <SettingsRow testID="nav-row" icon="lock" label="Đổi mật khẩu" onPress={() => undefined} />
      <SettingsRow testID="switch-row" icon="bell" label="Thông báo" control={<Text>switch</Text>} />
    </>;
    await render(rows);
    expect(style('nav-row').flexDirection).toBe('row');
    expect(style('switch-row').flexDirection).toBe('row');
    setFontScale(2);
    await render(rows);
    expect(style('nav-row').flexDirection).not.toBe('row');
    expect(style('switch-row').flexDirection).not.toBe('row');
    expect(screen.getByText('Đổi mật khẩu')).toBeOnTheScreen();
  });

  test('icons follow the text size by themselves: beside text, beside a title, or already final', async () => {
    // Icons are hidden from TalkBack, so the query has to include hidden elements.
    const size = (testID: string) => {
      const icon = screen.getByTestId(testID, { includeHiddenElements: true });
      return icon.props.width ?? icon.props.size;
    };
    const icons = <>
      <AppIcon testID="inline" name="lock" size={20} />
      <AppIcon testID="title" name="back" size={28} scaleWith="title" />
      <AppIcon testID="final" name="home" size={24} scaleWith="none" />
      <AppIcon testID="big" name="bowl" size={64} />
    </>;
    await render(icons);
    expect([size('inline'), size('title'), size('final'), size('big')].map(Number)).toEqual([20, 28, 24, 64]);
    setFontScale(2);
    await render(icons);
    expect([size('inline'), size('title'), size('final'), size('big')].map(Number)).toEqual([40, 42, 24, 64]);
  });

  test('a status circle and its icon grow together by 1.5 at double size, so the icon never fills the circle', async () => {
    setFontScale(2);
    await render(<StatusNotice tone="error" title="Chưa tải được" actionLabel="Thử lại" onAction={jest.fn()} colors={base} />);
    // 58dp circle → 87dp, 26dp warning → 39dp: the same proportion as at the normal size. Doubled it would touch the edge.
    expect(Number(screen.getByTestId('status-notice-icon', { includeHiddenElements: true }).props.width)).toBe(39);
  });

  test('a status circle stops growing at 96dp, and one designed bigger keeps its size', async () => {
    setFontScale(2);
    await render(<View>
      <IconBadge size={56} iconSize={26} name="search" iconTestID="small" />
      <IconBadge size={72} iconSize={32} name="bell" iconTestID="mid" />
      <IconBadge size={112} iconSize={36} name="bowl" iconTestID="big" />
    </View>);
    const width = (id: string) => Number(screen.getByTestId(id, { includeHiddenElements: true }).props.width);
    expect(width('small')).toBe(39);
    expect(width('mid')).toBe(43); // circle 72 → 96, icon in the same proportion
    expect(width('big')).toBe(36);
    setFontScale(1);
    await render(<IconBadge size={56} iconSize={26} name="search" iconTestID="normal" />);
    expect(width('normal')).toBe(26);
  });

  test('a sheet scrolls at large text so its buttons can always be reached; the friend list then lays its rows out plainly', async () => {
    const friends = [{ id: 'lan', label: 'Lan Bạn Thân' }, { id: 'nam', label: 'Nam' }];
    const sheet = <SetupFriendsSheet friends={friends} initial={['lan']} onConfirm={jest.fn()} onClose={jest.fn()} />;
    await render(sheet);
    expect(screen.queryByTestId('sheet-dialog-scroll')).toBeNull();
    setFontScale(1.3);
    await render(sheet);
    expect(screen.getByTestId('sheet-dialog-scroll')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Chọn 1 người bạn' })).toBeOnTheScreen();
    // A whole name at large text, not "Lan Bạn T..".
    expect(screen.getByText('Lan Bạn Thân').props.numberOfLines).toBeUndefined();
  });

  test('a sheet with its own scrolling content can stay unscrolled at large text', async () => {
    setFontScale(2);
    await render(<SheetDialog visible scrollable={false} title="Hẹn giờ ăn" onClose={jest.fn()}><Text>Bánh xe giờ</Text></SheetDialog>);
    expect(screen.queryByTestId('sheet-dialog-scroll')).toBeNull();
  });

  test('a button icon grows as much as its own label, which stops near 30dp when it is bigger than body text', async () => {
    const iconOf = () => Number(screen.getByTestId('app-button-icon', { includeHiddenElements: true }).props.width);
    setFontScale(2);
    await render(<AppButton label="Tạo phòng" icon="plus" iconSize={24} />);
    expect(iconOf()).toBe(48);
    // An 18dp label stops at 30dp (×1.67), so its 24dp icon stops at 40dp instead of 48dp.
    await render(<AppButton label="Tạo phòng" icon="plus" iconSize={24} textStyle={{ fontSize: 18, lineHeight: 25 }} />);
    expect(iconOf()).toBe(40);
  });

  test('a short centred label never leaves its last word alone on a line', () => {
    expect(keepLastWordsTogether('Không giới hạn')).toBe('Không giới hạn');
    expect(keepLastWordsTogether('Ăn trưa')).toBe('Ăn trưa');
  });

  // At double size on a narrow phone two glued words can be wider than the row and break in the middle of a word.
  test.each([[1, 'Ăn gì cũng\u00a0được'], [2, 'Ăn gì cũng được']])('at font scale %p a checkbox row glues its last words only while they fit', async (fontScale, shown) => {
    setFontScale(fontScale);
    await render(<SetupCheckboxRow label="Ăn gì cũng được" checked onPress={jest.fn()} />);
    expect(screen.getByText(shown, { normalizer: text => text })).toBeTruthy();
  });

  const meals = ['Ăn sáng', 'Ăn trưa', 'Ăn tối', 'Ăn vặt'];
  const grid = () => render(<SafeAreaProvider><ChoiceGrid>{meals.map(label => <SetupChoice key={label} fill stacked label={label} selected={false} onPress={jest.fn()} />)}</ChoiceGrid></SafeAreaProvider>);

  test.each([1, 1.5])('at font scale %p tiles that share a row centre their content', async fontScale => {
    setFontScale(fontScale);
    await grid();
    const tile = StyleSheet.flatten(screen.getByRole('button', { name: 'Ăn sáng' }).props.style);
    expect(tile).toMatchObject({ flexDirection: 'column', justifyContent: 'center' });
    for (const label of screen.getAllByTestId('setup-choice-label')) expect(StyleSheet.flatten(label.props.style).textAlign).toBe('center');
  });

  test('large text never shrinks a tile label to fit', async () => {
    setFontScale(1.5);
    await grid();
    for (const label of screen.getAllByTestId('setup-choice-label')) {
      expect(label.props.adjustsFontSizeToFit).toBeFalsy();
      expect(label.props.numberOfLines).toBeUndefined();
    }
  });

  test('very large text turns the grid into one column of list rows, read from the left', async () => {
    setFontScale(2);
    await grid();
    const tile = StyleSheet.flatten(screen.getByRole('button', { name: 'Ăn sáng' }).props.style);
    expect(tile.flexDirection).not.toBe('column');
    expect(tile.justifyContent).toBe('flex-start');
    expect(StyleSheet.flatten(screen.getAllByTestId('setup-choice-label')[0]!.props.style).textAlign).toBe('left');
  });

  test('dialog buttons share a row, and stack with the main action on top once the text is large', async () => {
    const buttons = <DialogActions><AppButton label="Đóng" variant="secondary" onPress={jest.fn()} colors={base} /><AppButton label="Hủy phòng" variant="danger" onPress={jest.fn()} colors={base} /></DialogActions>;
    await render(buttons);
    const order = () => screen.getAllByRole('button').map(button => button.props.accessibilityLabel);
    expect(style('dialog-actions').flexDirection).toBe('row');
    expect(order()).toEqual(['Đóng', 'Hủy phòng']);
    setFontScale(2);
    await render(buttons);
    // Stacked: the main action moves first in the tree, so it is on top and TalkBack reaches it first.
    expect(style('dialog-actions').flexDirection).toBe('column');
    expect(order()).toEqual(['Hủy phòng', 'Đóng']);
    // 130% already: a half-width button would break "Hủy phòng" over two lines.
    setFontScale(1.3);
    await render(buttons);
    expect(style('dialog-actions').flexDirection).toBe('column');
  });

  test('box-scaled icons grow by 1.5 at double size so checkmarks never overflow small checkboxes', async () => {
    setFontScale(2);
    await render(<AppIcon testID="box-check" name="check" size={16} scaleWith="box" />);
    expect(Number(screen.getByTestId('box-check', { includeHiddenElements: true }).props.width)).toBe(24);
  });

  test('account text inputs grow to 81dp at double size, matching PasswordField', async () => {
    setFontScale(2);
    const account = {} as AccountService;
    await render(<SafeAreaProvider><AccountAccessScreen flow="sign-in" account={account} isGuest={false} onBack={jest.fn()} onNavigate={jest.fn()} onComplete={jest.fn()} /></SafeAreaProvider>);
    expect(StyleSheet.flatten(screen.getByLabelText('Email').props.style).minHeight).toBe(81);
    expect(StyleSheet.flatten(screen.getByLabelText('Mật khẩu').props.style).minHeight).toBe(81);
  });

  test('JoinRoomScreen lets the QR hint wrap at large text instead of shrinking on one line', async () => {
    setFontScale(2);
    await render(<SafeAreaProvider><JoinRoomScreen repository={{ joinRoom: jest.fn() }} onEntered={jest.fn()} onBack={jest.fn()} /></SafeAreaProvider>);
    const hint = screen.getByText('Dùng camera để vào phòng');
    expect(hint.props.numberOfLines).toBeUndefined();
    expect(hint.props.adjustsFontSizeToFit).toBeFalsy();
  });

  test('delete-history confirm dialog stacks buttons via DialogActions with Xóa first from 130%', async () => {
    setFontScale(1.3);
    const history = { readConsent: jest.fn().mockResolvedValue({ ok: true, data: { personal: true } }), updateConsent: jest.fn(), deletePersonal: jest.fn() };
    await render(<SafeAreaProvider><ProfileSettings history={history} /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole('button', { name: 'Xóa lịch sử' }));
    expect(style('dialog-actions').flexDirection).toBe('column');
    const dialog = screen.getByTestId('dialog-actions');
    const labels = within(dialog).getAllByRole('button').map(button => button.props.accessibilityLabel);
    expect(labels).toEqual(['Xóa', 'Hủy']);
  });
});

describe('name with its button', () => {
  const layout = (width: number) => ({ nativeEvent: { layout: { width, height: 40, x: 0, y: 0 } } });
  async function measure(body: number, button: number) {
    await render(<NameWithAction action={<Text>Rủ ăn</Text>}><Text>Abc</Text></NameWithAction>);
    await fireEvent(screen.getByTestId('name-with-action'), 'layout', layout(body));
    await fireEvent(screen.getByTestId('name-with-action-button'), 'layout', layout(button));
    return StyleSheet.flatten(screen.getByTestId('name-with-action').props.style).flexDirection;
  }

  test('stays on one line on a phone row at large text', async () => {
    expect(await measure(224, 100)).toBe('row');
  });

  test('drops under the name only when the name would get too narrow', async () => {
    expect(await measure(200, 120)).toBeUndefined();
  });
});
