import { fireEvent, render, screen } from '@testing-library/react-native';
import { ImageCredits } from '../../src/features/result/components/ImageCredits';

test('photo credit is kept behind one button, in full', async () => {
  await render(<ImageCredits credits={[{ name: 'Phở bò', attribution: 'Ảnh tạo bằng AI' }, { name: 'Cơm gà', attribution: 'Ảnh: A. Nguyen · CC BY-SA 4.0 · đã cắt khung' }]} />);
  expect(screen.queryByText('Ảnh tạo bằng AI')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Nguồn ảnh' }));
  expect(screen.getByText('Ảnh tạo bằng AI')).toBeOnTheScreen();
  expect(screen.getByText('Ảnh: A. Nguyen · CC BY-SA 4.0 · đã cắt khung')).toBeOnTheScreen();
});

test('no credit, no button', async () => {
  await render(<ImageCredits credits={[]} />);
  expect(screen.queryByRole('button', { name: 'Nguồn ảnh' })).toBeNull();
});
