import { render, screen } from '@testing-library/react-native';
import { ResultDishArtwork } from '../../src/shared/ui/result/ResultDishArtwork';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('result artwork sources', () => {
  const previous = (globalThis as Record<string, unknown>).__DEV__;
  afterEach(() => { (globalThis as Record<string, unknown>).__DEV__ = previous; });

  async function missing(uri: string) {
    const view = await render(<ResultDishArtwork uri={uri} label="Ảnh món" />);
    const result = screen.queryByLabelText(/Chưa có ảnh/) !== null;
    await view.unmount();
    return result;
  }

  test('a development build also reads the local QA image server', async () => {
    (globalThis as Record<string, unknown>).__DEV__ = true;
    expect(await missing('https://example.org/dish.webp')).toBe(false);
    expect(await missing('http://127.0.0.1:54630/dish.webp')).toBe(false);
    expect(await missing('http://localhost:54630/dish.webp')).toBe(false);
    expect(await missing('http://127.0.0.1.example.org/dish.webp')).toBe(true);
    expect(await missing('http://example.org/dish.webp')).toBe(true);
  });

  test('a release build accepts https only', async () => {
    (globalThis as Record<string, unknown>).__DEV__ = false;
    expect(await missing('https://example.org/dish.webp')).toBe(false);
    expect(await missing('http://127.0.0.1:54630/dish.webp')).toBe(true);
  });
});

test('a downloaded dish photo fills the round frame, a bundled drawing is shown whole', async () => {
  const fit = () => screen.getByTestId('result-dish-photo', { includeHiddenElements: true }).props.contentFit;
  const view = await render(<ResultDishArtwork uri="https://example.org/dish.webp" label="Cơm gà" />);
  expect(fit()).toBe('cover');
  await view.rerender(<ResultDishArtwork source={{ uri: 'bundled-drawing' }} label="Cơm gà" />);
  expect(fit()).toBe('contain');
});
