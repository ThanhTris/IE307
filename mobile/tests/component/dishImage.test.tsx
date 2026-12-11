import { fireEvent, render, screen } from '@testing-library/react-native';
import { DishImage } from '../../src/shared/ui/media';

jest.mock('expo-image', () => ({
  Image: (props: Record<string, unknown>) => {
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    return <View {...props} />;
  },
}));

test('uses the thumbnail first, tries the full image on error and keeps the fallback dimensions', async () => {
  const uri = 'https://images.example.test/full.webp';
  const thumbnailUri = 'https://images.example.test/thumb.webp';
  const size = { width: 96, height: 64 };
  await render(<DishImage uri={uri} thumbnailUri={thumbnailUri} preferThumbnail
    style={size} testID="dish-artwork" accessibilityLabel="Ảnh món thử" />);

  const thumbnail = screen.getByTestId('dish-artwork');
  expect(thumbnail.props.source).toEqual({ uri: thumbnailUri });
  expect(thumbnail.props.cachePolicy).toBe('memory-disk');
  await fireEvent(thumbnail, 'error');

  const fullImage = screen.getByTestId('dish-artwork');
  expect(fullImage.props.source).toEqual({ uri });
  await fireEvent(fullImage, 'error');
  expect(screen.getByLabelText('Ảnh món thử · Chưa có ảnh')).toHaveStyle(size);
});
