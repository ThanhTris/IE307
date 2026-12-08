import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Image } from 'expo-image';
import { useImagePrefetch } from '../../src/shared/lib/useImagePrefetch';

const urls = ['https://img.example/1.jpg', 'https://img.example/2.jpg', 'https://img.example/3.jpg', 'https://img.example/4.jpg'];
function Probe({ list }: { list: (string | null)[] }) {
  return <Text>{useImagePrefetch(list, { waitFor: 3 }) ? 'ready' : 'waiting'}</Text>;
}

afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

test('waits for the first photos only, and fetches all of them', async () => {
  const done: (() => void)[] = [];
  const prefetch = jest.spyOn(Image, 'prefetch').mockImplementation(() => new Promise(resolve => { done.push(() => resolve(true)); }));
  await render(<Probe list={urls} />);
  expect(screen.getByText('waiting')).toBeOnTheScreen();
  expect(prefetch).toHaveBeenCalledTimes(4);
  await act(async () => { done.slice(0, 3).forEach(finish => finish()); });
  expect(screen.getByText('ready')).toBeOnTheScreen();
});

test('a slow network never holds the screen for more than three seconds', async () => {
  jest.useFakeTimers();
  jest.spyOn(Image, 'prefetch').mockImplementation(() => new Promise(() => undefined));
  await render(<Probe list={urls} />);
  expect(screen.getByText('waiting')).toBeOnTheScreen();
  await act(async () => { jest.advanceTimersByTime(3000); });
  expect(screen.getByText('ready')).toBeOnTheScreen();
});

test('nothing to download means ready at once', async () => {
  await render(<Probe list={[null]} />);
  expect(screen.getByText('ready')).toBeOnTheScreen();
});
