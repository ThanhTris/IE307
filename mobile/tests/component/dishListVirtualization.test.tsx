import { fireEvent, render, screen } from '@testing-library/react-native';
import { DishImage, dishImageSource } from '../../src/shared/ui/media';
import { RoundTwoView } from '../../src/features/voting/components/RoundTwoView';
import { lightColors } from '../../src/shared/theme/tokens';
import type { PoolDish } from '../../src/data/api';

const palette = { ...lightColors, background: lightColors.bg, border: lightColors.line };

function makeCandidate(index: number): PoolDish {
  return {
    roundDishId: `rd-${index}`,
    dishId: `dish-${index}`,
    choiceId: `dish-${index}`,
    name: `Món số ${index}`,
    cuisineIds: ['vn'],
    categoryIds: ['noodle'],
  };
}

describe('GM-64 FlatList virtualization and expo-image DishImage', () => {
  test('RoundTwoView uses FlatList with stable roundDishId keys', async () => {
    const candidates = Array.from({ length: 18 }, (_, i) => makeCandidate(i + 1));
    await render(
      <RoundTwoView
        candidates={candidates}
        choices={{}}
        cap={6}
        removed={0}
        locked={false}
        submitting={false}
        failed={false}
        allRemoved={false}
        onChoose={jest.fn()}
        onKeepAll={jest.fn()}
        onSubmit={jest.fn()}
        colors={palette}
      />,
    );

    const list = screen.getByTestId('round-two-list');
    expect(list.props.keyExtractor(candidates[3], 3)).toBe('rd-4');
    expect(list.props.initialNumToRender).toBe(10);
    expect(screen.getByTestId('round-two-row-rd-1')).toBeOnTheScreen();
  });

  test('DishImage uses expo-image memory-disk cache, prefers thumbnail when requested, rejects http in release, and falls back on error', async () => {
    const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;
    try {
      (globalThis as { __DEV__?: boolean }).__DEV__ = false;
      expect(dishImageSource('http://127.0.0.1:54321/dish.jpg')).toBeUndefined();
      expect(dishImageSource('https://cdn.example.com/dish.webp')).toEqual({ uri: 'https://cdn.example.com/dish.webp' });
    } finally {
      (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
    }

    await render(
      <DishImage
        testID="dish-img"
        fallbackTestID="dish-fallback"
        uri="https://cdn.example.com/full.webp"
        thumbnailUri="https://cdn.example.com/thumb.webp"
        preferThumbnail
        accessibilityLabel="Phở bò"
        colors={lightColors}
      />,
    );

    const img = screen.getByTestId('dish-img');
    expect(img.props.cachePolicy).toBe('memory-disk');
    expect(img.props.source).toEqual({ uri: 'https://cdn.example.com/thumb.webp' });

    // Primary thumbnail error falls back to full uri, then second error falls back to icon without crashing
    await fireEvent(img, 'error');
    expect(screen.getByTestId('dish-img').props.source).toEqual({ uri: 'https://cdn.example.com/full.webp' });
    await fireEvent(screen.getByTestId('dish-img'), 'error');
    expect(screen.getByTestId('dish-fallback')).toBeOnTheScreen();
  });
});
