import { render, screen, within } from '@testing-library/react-native';
import { DishCardFace } from '../../src/features/voting/components/SwipeDishCard';
import type { PoolDish } from '../../src/data/api';
import { getThemeColors } from '../../src/shared/theme/tokens';

const dish: PoolDish = {
  roundDishId: 'r1', choiceId: 'c1', dishId: 'd1', name: 'Miến', cuisineIds: [], categoryIds: [],
  priceMin: 65000, priceMax: 65000, currency: 'VND', unit: 'menu_item_unspecified',
};
const base = getThemeColors('light');
const colors = { ...base, background: base.bg, border: base.line };

test('the price sits in a badge on the photo', async () => {
  await render(<DishCardFace dish={dish} colors={colors} />);
  expect(within(screen.getByTestId('dish-price-badge')).getByText('65K')).toBeOnTheScreen();
  expect(screen.getAllByText('65K')).toHaveLength(1);
});

test('a dish without a price shows no badge and no placeholder', async () => {
  await render(<DishCardFace dish={{ ...dish, priceMin: undefined, priceMax: undefined }} colors={colors} />);
  expect(screen.queryByTestId('dish-price-badge')).toBeNull();
});
