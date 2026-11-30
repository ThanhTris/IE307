import { memo, useState } from 'react';
import { Button, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ImageCreditsScreen, DishImageCreditRow, type DishImageCredit } from '../../src/features/account/screens/ImageCreditsScreen';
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
  test('ImageCreditsScreen virtualizes 253 bundled dishes and only mounts the visible window', async () => {
    await render(<ImageCreditsScreen onBack={jest.fn()} onNavigate={jest.fn()} onHome={jest.fn()} />);

    expect(screen.getByText(/253 món · 174 ảnh bản quyền mở · 79 minh họa AI/)).toBeOnTheScreen();
    const list = screen.getByTestId('image-credits-list');
    expect(list.props.initialNumToRender).toBe(10);
    expect(list.props.windowSize).toBe(5);
    expect(list.props.data).toHaveLength(253);

    // keyExtractor must use stable dishId, not array index
    const firstItem = list.props.data[0] as DishImageCredit;
    expect(list.props.keyExtractor(firstItem, 0)).toBe(firstItem.dishId);

    // Virtualization check: mounted rows must be far fewer than all 253 items
    const mountedRows = screen.getAllByTestId(/^image-credit-row-/);
    expect(mountedRows.length).toBeGreaterThan(0);
    expect(mountedRows.length).toBeLessThan(30);

    // Search filters down the list cleanly
    await fireEvent.changeText(screen.getByTestId('image-credits-search'), firstItem.dishName);
    expect(screen.getByTestId(`image-credit-row-${firstItem.dishId}`)).toBeOnTheScreen();
  });

  test('memoized credit row does not re-render when unrelated parent state changes', async () => {
    const renders = jest.fn();
    const item: DishImageCredit = {
      dishId: 'dish-1',
      dishName: 'Phở bò',
      kind: 'photo',
      author: 'Wikimedia author',
      license: 'CC BY-SA 4.0',
      sourceRef: 'https://commons.wikimedia.org/wiki/File:Pho.jpg',
    };
    const stableOpen = jest.fn();

    const TrackedRow = memo(function TrackedRow(props: { item: DishImageCredit }) {
      renders();
      return <DishImageCreditRow item={props.item} colors={palette} onOpenSource={stableOpen} />;
    });

    function Harness() {
      const [unrelated, setUnrelated] = useState(0);
      return (
        <View>
          <Button title={`bump-${unrelated}`} onPress={() => setUnrelated(n => n + 1)} />
          <TrackedRow item={item} />
        </View>
      );
    }

    await render(<Harness />);
    expect(renders).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByText('bump-0'));
    expect(screen.getByText('bump-1')).toBeOnTheScreen();
    expect(renders).toHaveBeenCalledTimes(1);
  });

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
