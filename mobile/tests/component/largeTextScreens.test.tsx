import { act } from 'react';
import { fireEvent, render, renderHook, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { PropsWithChildren } from 'react';
import { FriendsScreen } from '../../src/features/friends/screens/FriendsScreen';
import type { SocialRepository } from '../../src/features/friends/services/socialRepository';
import { HistoryScreen } from '../../src/features/history/screens/HistoryScreen';
import { ResultCompanions } from '../../src/features/result/components/ResultCompanions';
import { AppPreferencesProvider } from '../../src/shared/lib/AppPreferences';
import { useTextScale } from '../../src/shared/lib/textScale';
import { getThemeColors } from '../../src/shared/theme/tokens';

const setFontScale = (fontScale: number) => act(() => { Dimensions.set({ window: { ...Dimensions.get('window'), fontScale } }); });
afterEach(() => { setFontScale(1); jest.restoreAllMocks(); });
const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);
const layout = (width: number) => ({ nativeEvent: { layout: { width, height: 40, x: 0, y: 0 } } });

describe('friends rows', () => {
  const repository: SocialRepository = {
    getIdentity: async () => ({ ok: true, data: { id: '10000000-0000-4000-8000-000000000003', displayName: 'Tôi', friendCode: 'ABCDEF24', avatarSeed: 'qa' } }),
    listFriends: async () => ({ ok: true, data: [{ id: '10000000-0000-4000-8000-000000000001', friendUserId: '10000000-0000-4000-8000-000000000002', displayName: 'Abc', friendCode: 'ABCDEF23', status: 'active', since: '2026-11-01T00:00:00Z' }] }),
    invite: jest.fn(), accept: jest.fn(), reject: jest.fn(), removeFriend: jest.fn(),
  };

  test('normal text keeps the button beside the name without measuring', async () => {
    await render(<FriendsScreen repository={repository} onHome={jest.fn()} onNavigate={jest.fn()} />);
    expect(await screen.findByText('Abc')).toBeOnTheScreen();
    expect(screen.queryByTestId('name-with-action')).toBeNull();
  });

  test.each([1.3, 2])('at %s× the button sits beside the name while the name keeps room, and drops under it only when not', async fontScale => {
    await setFontScale(fontScale);
    await render(<FriendsScreen repository={repository} onHome={jest.fn()} onNavigate={jest.fn()} />);
    expect(await screen.findByText('Abc')).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('name-with-action'), 'layout', layout(300));
    await fireEvent(screen.getByTestId('name-with-action-button'), 'layout', layout(110));
    expect(flat('name-with-action').flexDirection).toBe('row');
    await fireEvent(screen.getByTestId('name-with-action'), 'layout', layout(180));
    expect(flat('name-with-action').flexDirection).toBeUndefined();
  });
});

describe('history detail ranking', () => {
  const dish = { dishId: '44444444-4444-4444-8444-444444444444', roundDishId: '55555555-5555-4555-8555-555555555555', name: 'Bún bò Huế', description: null, artwork: null, priceReference: null };
  const saved = {
    historyId: '11111111-1111-4111-8111-111111111111', roomId: '22222222-2222-4222-8222-222222222222', resultId: '33333333-3333-4333-8333-333333333333', scope: 'group',
    createdAt: '2026-11-07T11:00:00Z', expiresAt: '2026-12-07T11:00:00Z', desiredAt: '2026-11-07T12:00:00Z', finalizedAt: '2026-11-07T11:59:00Z', memberCount: 2,
    participants: [{ displayName: 'Linh', role: 'HOST' }, { displayName: 'Tú', role: 'MEMBER' }],
    result: {
      resultId: '33333333-3333-4333-8333-333333333333', contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B-supplement', policyVersion: 'dish-decision-v4/ADR-019-30PCT-MIN1',
      status: 'DECIDED', round: 2, winner: dish, reasonCode: 'ACCEPTABLE_FINAL', finalizedAt: '2026-11-07T11:59:00Z', scoreVersion: 'want2-ok1-round1-v1',
      rankingVersion: 'score-desc-dense-rank-v1', round1BallotCount: 2, topDishes: [{ dish, score: 4, rank: 1, isWinner: true }],
    },
  };
  const repository = {
    cached: () => undefined, cachedDurable: async () => undefined,
    fetch: async () => ({ ok: true as const, data: { items: [saved], fetchedAt: '2026-11-08T00:00:00Z' } }),
    readConsent: async () => ({ ok: false as const, error: { messageKey: 'NETWORK_ERROR' as const } }), updateConsent: jest.fn(), delete: jest.fn(), invalidate: jest.fn(),
  };

  test.each([[1, true], [1.3, false], [2, false]])('at %s× the winner tag stays on the name line: %s', async (fontScale, together) => {
    await setFontScale(fontScale);
    await render(<HistoryScreen repository={repository as never} onNavigate={jest.fn()} onHome={jest.fn()} />);
    await userEvent.setup().press(await screen.findByText(/Linh, Tú/));
    expect(await screen.findByText('Xếp hạng của nhóm')).toBeOnTheScreen();
    expect(screen.queryByText('Bún bò Huế · Món được chọn') !== null).toBe(together);
    if (!together) {
      // Name, tag and score each on their own line, and the row has room above and below.
      expect(screen.getByText('Món được chọn')).toBeOnTheScreen();
      const score = screen.getByText('4 điểm');
      expect(StyleSheet.flatten(score.parent!.parent!.props.style).paddingVertical).toBeGreaterThanOrEqual(14);
    }
  });
});

describe('result panels in the dark', () => {
  const members = [{ id: 'a', label: 'Abc' }];
  const withStored = (value: string) => jest.spyOn(SecureStore, 'getItemAsync').mockResolvedValue(value);
  const wrapper = ({ children }: PropsWithChildren) => <AppPreferencesProvider>{children}</AppPreferencesProvider>;

  test('the companions card is lifted off the page with a visible edge, and its text is not small', async () => {
    withStored('{"appearance":"dark"}');
    await render(<ResultCompanions members={members} />, { wrapper });
    const dark = getThemeColors('dark');
    const card = () => StyleSheet.flatten(screen.getByText('Cùng ăn').parent!.props.style);
    await waitFor(() => expect(card().backgroundColor).toBe(dark.soft));
    expect(card().borderColor).toBe(dark.lineStrong);
    expect(StyleSheet.flatten(screen.getByText('Cùng ăn').props.style).fontSize).toBeGreaterThanOrEqual(18);
    expect(StyleSheet.flatten(screen.getByText('Abc').props.style).fontSize).toBeGreaterThanOrEqual(15);
  });

  test('light mode keeps the plain card', async () => {
    withStored('{"appearance":"light"}');
    await render(<ResultCompanions members={members} />, { wrapper });
    await waitFor(() => expect(screen.getByText('Cùng ăn')).toBeOnTheScreen());
    const card = StyleSheet.flatten(screen.getByText('Cùng ăn').parent!.props.style);
    expect(card.backgroundColor).toBeUndefined();
    expect(card.borderColor).toBe(getThemeColors('light').line);
  });
});

describe('in-app Lớn on top of the system text size', () => {
  const wrapper = ({ children }: PropsWithChildren) => <AppPreferencesProvider>{children}</AppPreferencesProvider>;

  test.each([[1, 1.3, false], [1.3, 1.69, true], [1.6, 2, true]])('system %s× with Lớn gives %s× (huge layout: %s) and never passes 2×', async (fontScale, expected, huge) => {
    jest.spyOn(SecureStore, 'getItemAsync').mockResolvedValue('{"textSize":"large"}');
    await setFontScale(fontScale);
    const { result } = await renderHook(() => useTextScale(), { wrapper });
    await waitFor(() => expect(result.current.scale).toBeCloseTo(expected, 2));
    expect(result.current.large).toBe(true);
    expect(result.current.huge).toBe(huge);
  });
});
