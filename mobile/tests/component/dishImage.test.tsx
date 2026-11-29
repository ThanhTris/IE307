import { fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';
import { DishImage } from '../../src/shared/ui/media';

jest.mock('expo-image', () => ({
  Image: (props: Record<string, unknown>) => {
    const { View: MockImage } = jest.requireActual<typeof import('react-native')>('react-native');
    return <MockImage {...props} testID="cached-dish-image" />;
  },
}));

function artwork(uri?: string) {
  return <DishImage uri={uri} label="Ảnh món" fallbackLabel="Chưa có ảnh" fallback={<View />}
    style={{ width: 160, height: 100 }} />;
}

it('uses a fixed frame for missing and failed images and retries a changed source', async () => {
  const app = await render(artwork());
  const size = { width: 160, height: 100 };
  expect(screen.getByLabelText('Chưa có ảnh')).toHaveStyle(size);

  await app.rerender(artwork('https://images.example.test/a.jpg'));
  expect(screen.getByLabelText('Ảnh món')).toHaveStyle(size);
  const image = screen.getByTestId('cached-dish-image');
  expect(image.props.cachePolicy).toBe('memory-disk');
  await fireEvent(image, 'error', { error: 'image unavailable' });
  expect(screen.getByLabelText('Chưa có ảnh')).toHaveStyle(size);

  await app.rerender(artwork('https://images.example.test/b.jpg'));
  expect(screen.getByLabelText('Ảnh món')).toHaveStyle(size);
});
