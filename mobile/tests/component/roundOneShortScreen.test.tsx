import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { FlashcardRoundView } from '../../src/features/voting/components/FlashcardRoundView';
import { SheetDialog } from '../../src/shared/ui/dialogs/SheetDialog';
import type { PoolDish } from '../../src/data/api';
import { lightColors } from '../../src/shared/theme/tokens';

let mockWindow = { width: 360, height: 800, scale: 2, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockWindow }));

const dish = { roundDishId: 'r1', dishId: 'd1', name: 'Lẩu gà lá é', description: 'Lá é thơm.', mealSlots: ['lunch'],
  cuisineIds: [], cuisineLabels: [], categoryIds: [], categoryLabels: [], temperature: null, flavor: null, artwork: null, priceReference: null } as unknown as PoolDish;

const open = (width: number, height: number) => {
  mockWindow = { width, height, scale: 2, fontScale: 1 };
  return render(<FlashcardRoundView pool={[dish]} votes={{}} index={0} retry={false} locked={false} canUndo={false}
    interactionMode="swipe" onVote={jest.fn()} onUndo={jest.fn()} onRetry={jest.fn()} colors={{ ...lightColors, background: lightColors.bg, border: lightColors.line }} />);
};

test('on a rotated phone the swipe card scrolls under the header and its photo shrinks', async () => {
  await open(800, 360);
  // Only the scroll view carries these props.
  expect(screen.getByTestId('round-one-card-stack').props.overScrollMode).toBe('never');
  expect(StyleSheet.flatten(screen.getByTestId('dish-card-info').props.style).minHeight).toBe(0);
  expect(screen.getByRole('button', { name: 'Hướng dẫn' })).toBeOnTheScreen();
});

test('on a rotated phone the photo stands beside the words instead of becoming a thin strip', async () => {
  await open(800, 360);
  expect(StyleSheet.flatten(screen.getByTestId('dish-card-face').props.style)).toMatchObject({ flexDirection: 'row', minHeight: 160 });
});

test('a small upright screen keeps the photo above the words', async () => {
  await open(360, 600);
  expect(StyleSheet.flatten(screen.getByTestId('dish-card-face').props.style).flexDirection).toBeUndefined();
});

test('on an upright phone the card stays in a plain view so a swipe is not shared with a scroll view', async () => {
  await open(360, 800);
  expect(screen.getByTestId('round-one-card-stack').props.overScrollMode).toBeUndefined();
  expect(StyleSheet.flatten(screen.getByTestId('dish-card-info').props.style).minHeight).toBe(236);
});

test.each([[360, true], [800, false]])('a dialog on a %idp tall screen scrolls to its button: %s', async (height, scrolls) => {
  mockWindow = { width: 800, height, scale: 2, fontScale: 1 };
  await render(<SheetDialog visible title="Cách chọn món" closeLabel="Đã hiểu" onClose={jest.fn()} colors={lightColors}><Text>Nội dung</Text></SheetDialog>);
  expect(screen.queryByTestId('sheet-dialog-scroll') !== null).toBe(scrolls);
  expect(screen.getByText('Đã hiểu')).toBeOnTheScreen();
});
