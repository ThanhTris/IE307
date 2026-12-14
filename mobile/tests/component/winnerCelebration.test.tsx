import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { useWinnerCelebration } from '../../src/features/result/hooks/useWinnerCelebration';
import { WinnerCelebration } from '../../src/features/result/components/WinnerCelebration';
import { scoredResultFixture } from '../fixtures/result/dishResultFixtures';



let mockHeight = 800;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => ({ width: 360, height: mockHeight, scale: 2, fontScale: 1 }) }));
afterEach(() => { jest.restoreAllMocks(); mockHeight = 800; });
test('same result opens once through dismissal and refetch, a new result can celebrate', async () => {
  const { result, rerender } = await renderHook(({ id }: { id?: string }) => useWinnerCelebration(id), { initialProps: { id: undefined as string | undefined } });
  expect(result.current.visible).toBe(false);
  await rerender({ id: 'first' }); expect(result.current.visible).toBe(true);
  await act(() => result.current.dismiss()); expect(result.current.visible).toBe(false);
  await rerender({ id: undefined }); await rerender({ id: 'first' }); expect(result.current.visible).toBe(false);
  await rerender({ id: 'second' }); expect(result.current.visible).toBe(true);
});
test('celebration displays the supplied winner and score and closes through the explicit action', async () => {
  const close = jest.fn(), winner = scoredResultFixture('one').topDishes[0]!;
  await render(<WinnerCelebration winner={winner} onDismiss={close} />);
  expect(screen.getByText(winner.dish.name)).toBeOnTheScreen(); expect(screen.getByText('4 điểm')).toBeOnTheScreen();
  expect(screen.getByTestId('sheet-dialog').props.animationType).toBe('none');
  await fireEvent.press(screen.getByRole('button', { name: 'Chạm để bỏ qua' }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
});
test.each([[800, true], [360, false]])('on a %idp tall screen the popup shows the photo: %s', async (height, shown) => {
  mockHeight = height;
  const winner = scoredResultFixture('one').topDishes[0]!;
  await render(<WinnerCelebration winner={winner} onDismiss={jest.fn()} />);
  expect(screen.queryByLabelText(new RegExp(`${winner.dish.name}.*Món chiến thắng`)) !== null).toBe(shown);
  expect(screen.getByText('4 điểm')).toBeOnTheScreen();
});
