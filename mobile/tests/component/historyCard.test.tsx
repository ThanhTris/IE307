import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HistoryCard } from '../../src/features/history/components/HistoryCard';
import { SWIPE_DELETE_THRESHOLD } from '../../src/shared/ui/layout/SwipeToDeleteRow';
import { useShellTheme } from '../../src/shared/lib/useShellTheme';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
function Host({ onOpen, onDelete, imageUri, decided = true }: { onOpen?: () => void; onDelete: () => void; imageUri?: string; decided?: boolean }) {
  const { colors } = useShellTheme();
  return <SafeAreaProvider initialMetrics={metrics}><HistoryCard title="Phở bò" meta="Hôm nay · 2 thành viên" decided={decided} imageUri={imageUri} footer="2 điểm" winnerLabel="Món được chọn" onOpen={onOpen} onDelete={onDelete} colors={colors} /></SafeAreaProvider>;
}

test('a decided meal shows the winning dish photo, and falls back to the icon when it fails to load', async () => {
  await render(<Host onDelete={jest.fn()} imageUri="https://images.example.test/pho.webp" />);
  const photo = screen.getByTestId('history-dish-image', { includeHiddenElements: true });
  expect(photo.props.source).toEqual({ uri: 'https://images.example.test/pho.webp' });
  await fireEvent(photo, 'error');
  expect(screen.queryByTestId('history-dish-image', { includeHiddenElements: true })).toBeNull();
});

test.each([
  ['no photo', undefined, true],
  ['a plain http address from elsewhere', 'http://images.example.test/pho.webp', true],
  ['no chosen dish', 'https://images.example.test/pho.webp', false],
] as const)('a history card keeps its icon with %s', async (_case, imageUri, decided) => {
  await render(<Host onDelete={jest.fn()} imageUri={imageUri} decided={decided} />);
  expect(screen.queryByTestId('history-dish-image', { includeHiddenElements: true })).toBeNull();
});

test('a history card opens on tap and shows no big buttons', async () => {
  const onOpen = jest.fn();
  await render(<Host onOpen={onOpen} onDelete={jest.fn()} />);
  expect(screen.getByText('Phở bò')).toBeOnTheScreen();
  expect(screen.getByText('Món được chọn')).toBeOnTheScreen();
  expect(screen.queryByText('Xem chi tiết đã lưu')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /Phở bò\. Hôm nay/ }));
  expect(onOpen).toHaveBeenCalledTimes(1);
});

test('the bin button (TalkBack path) deletes without a confirmation', async () => {
  const onDelete = jest.fn();
  await render(<Host onOpen={jest.fn()} onDelete={onDelete} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa Phở bò' }));
  expect(onDelete).toHaveBeenCalledTimes(1);
});

test('a swipe deletes once it passes half of the row', () => {
  expect(SWIPE_DELETE_THRESHOLD).toBeGreaterThanOrEqual(0.5);
  expect(SWIPE_DELETE_THRESHOLD).toBeLessThanOrEqual(0.75);
});

test.each([
  ['cijknqhnmzdsturkzyiz', ''],
  ['ijkuoizconywuddokdhh', 'ai-images/'],
])('uses the published thumbnail in %s and falls back to the full image', async (project, directory) => {
  const prefix = `https://${project}.supabase.co/storage/v1/object/public/dish-images/${directory}`;
  const filename = '00000000-0000-4000-8000-000000000001.webp';
  const image = () => screen.getByTestId('history-dish-image', { includeHiddenElements: true });
  await render(<Host onDelete={jest.fn()} imageUri={prefix + filename} />);

  expect(image().props.source).toEqual({ uri: prefix + 'thumbnails/' + filename });
  await fireEvent(image(), 'error');
  expect(image().props.source).toEqual({ uri: prefix + filename });
});
