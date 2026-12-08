import { StyleSheet } from 'react-native';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { scoredResultFixture } from '../fixtures/result/dishResultFixtures';
import { DishResultFlow } from '../../src/features/result/screens/DishResultFlow';
import type { ResultActionReply } from '../../src/features/result/services/resultPresentation';
import { useResultAction } from '../../src/features/result/hooks/useResultAction';
import { getThemeColors } from '../../src/shared/theme/tokens';

const actions = () => ({ onHome: jest.fn(), onNewSession: jest.fn(), onRetryResult: jest.fn(), onExternalAction: jest.fn(() => ({ ok: true })) });

test('a decided result links out to Maps, TikTok and YouTube without places or location (ADR-033)', async () => {
  const result = scoredResultFixture(), callbacks = actions();
  await render(<DishResultFlow {...callbacks} input={{ capability: 'scored-v4', result }} celebrate={false} />);
  for (const label of ['Mở Google Maps', 'TikTok', 'YouTube']) expect(screen.getByRole('button', { name: label })).toBeOnTheScreen();
  expect(screen.queryByText('Quán ăn gần đây')).toBeNull();
  expect(screen.queryByText(/vị trí/i)).toBeNull();
  expect(callbacks.onExternalAction).not.toHaveBeenCalled();
});

test('a different tied winner drives the sole highlighted artwork, dish caption and Maps target', async () => {
  const base = scoredResultFixture('tie-first'), winner = base.topDishes[1]!.dish, callbacks = actions();
  const result = { ...base, winner, topDishes: base.topDishes.map(entry => ({ ...entry, isWinner: entry.dish.dishId === winner.dishId })) };
  const before = JSON.stringify(result), colors = getThemeColors('light');
  await render(<DishResultFlow {...callbacks} input={{ capability: 'scored-v4', result }} celebrate={false} />);
  for (const entry of result.topDishes) {
    const label = `${entry.dish.name} · Chưa có ảnh${entry.isWinner ? ' · Món chiến thắng' : ''}`;
    const border = StyleSheet.flatten(screen.getByLabelText(label).props.style);
    expect(border.borderColor).toBe(entry.isWinner ? colors.primary : colors.line);
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Mở Google Maps' }));
  expect(callbacks.onExternalAction).toHaveBeenCalledWith('maps', { resultId: result.resultId, dishId: winner.dishId, dishName: winner.name });
  expect(JSON.stringify(result)).toBe(before);
});

test('NO_CONSENSUS offers no outward links', async () => {
  await render(<DishResultFlow {...actions()} input={{ capability: 'scored-v4', result: scoredResultFixture('removed-r2') }} />);
  expect(screen.queryByRole('button', { name: 'Mở Google Maps' })).toBeNull();
});

test('double action is locked and failure retains the winner', async () => {
  const result = scoredResultFixture(), callbacks = actions(); let resolve!: (value: ResultActionReply) => void;
  const external = jest.fn(() => new Promise<ResultActionReply>(done => { resolve = done; }));
  await render(<DishResultFlow {...callbacks} onExternalAction={external} input={{ capability: 'scored-v4', result }} celebrate={false} />);
  await fireEvent.press(screen.getByText('Mở Google Maps')); await fireEvent.press(screen.getByText('Mở Google Maps')); expect(external).toHaveBeenCalledTimes(1);
  await act(async () => resolve({ ok: false }));
  await waitFor(() => expect(screen.getByText('Chưa thực hiện được thao tác. Hãy thử lại.')).toBeOnTheScreen()); expect(screen.getByText('6 điểm')).toBeOnTheScreen();
});

test('late action response from a previous result cannot update the new result feedback', async () => {
  let resolve!: (value: ResultActionReply) => void;
  const { result, rerender } = await renderHook(({ id }: { id: string }) => useResultAction(id), { initialProps: { id: 'first' } });
  await act(async () => { void result.current.run('Maps', () => new Promise<ResultActionReply>(done => { resolve = done; })); });
  expect(result.current.busy).toBe(true);
  await rerender({ id: 'second' });
  await act(async () => resolve({ ok: false }));
  expect(result.current.busy).toBe(false); expect(result.current.message).toBeUndefined();
});
