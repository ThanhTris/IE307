import { MockApiClient } from '../mocks/api/mockApiClient';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { TutorialScreen } from '../../src/features/home/screens/TutorialScreen';


const press = async (label: string) => { await fireEvent.press(screen.getByRole('button', { name: label })); };
const reach = async (step: number) => { for (let index = 1; index < step; index += 1) await press('Tiếp'); };

test('tutorial walks five steps and finishes once without touching a room', async () => {
  const create = jest.spyOn(MockApiClient.prototype, 'createRoom'), join = jest.spyOn(MockApiClient.prototype, 'joinRoom');
  const submit = jest.spyOn(MockApiClient.prototype, 'submitBallot'), start = jest.spyOn(MockApiClient.prototype, 'startRound');
  const onComplete = jest.fn(), onExit = jest.fn();
  try {
    await render(<TutorialScreen onComplete={onComplete} onExit={onExit} />);
    for (const [index, title] of ['Tạo hoặc vào phòng', 'Chọn khẩu vị rồi bắt đầu', 'Vòng 1: chọn món', 'Vòng 2: loại bớt món'].entries()) {
      expect(screen.getByLabelText(`Bước ${index + 1} trên 5`)).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
      await press('Tiếp');
    }
    expect(screen.getByRole('header', { name: 'Chốt món, đi ăn' })).toBeOnTheScreen();
    await press('Xong'); await press('Xong');
    expect(onComplete).toHaveBeenCalledTimes(1); expect(onExit).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled(); expect(join).not.toHaveBeenCalled(); expect(start).not.toHaveBeenCalled(); expect(submit).not.toHaveBeenCalled();
  } finally { create.mockRestore(); join.mockRestore(); submit.mockRestore(); start.mockRestore(); }
});

test('round 1 practice ticks the gestures tried and never blocks Next', async () => {
  await render(<TutorialScreen onExit={jest.fn()} />); await reach(3);
  expect(screen.getByRole('button', { name: 'Tiếp' })).toBeEnabled();
  expect(screen.queryByTestId('tutorial-tried-NO', { includeHiddenElements: true })).toBeNull();
  await press('Không ăn');
  expect(screen.getByText('Đã chọn: Không ăn')).toBeOnTheScreen();
  expect(screen.getByTestId('tutorial-tried-NO', { includeHiddenElements: true })).toBeOnTheScreen();
  // Two native card presses, rather than the equivalent vote button.
  const card = screen.getByRole('button', { name: 'Mở món Phở bò' });
  await fireEvent.press(card, { nativeEvent: { timestamp: 1000 } }); await fireEvent.press(card, { nativeEvent: { timestamp: 1100 } });
  expect(screen.getByText('Đã chọn: Muốn ăn')).toBeOnTheScreen();
  expect(screen.getByTestId('tutorial-tried-WANT', { includeHiddenElements: true })).toBeOnTheScreen();
});

test('round 2 practice ticks one dish at a time', async () => {
  await render(<TutorialScreen onExit={jest.fn()} />); await reach(4);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Loại Phở bò' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Loại Bún bò Huế' }));
  expect(screen.getByRole('checkbox', { name: 'Loại Phở bò' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Loại Bún bò Huế' })).toBeChecked();
});

test('Back moves within tutorial first, then exits without completion; there is no Skip', async () => {
  const exit = jest.fn(), complete = jest.fn();
  await render(<TutorialScreen onExit={exit} onComplete={complete} />);
  await reach(3); await press('Quay lại');
  expect(screen.getByLabelText('Bước 2 trên 5')).toBeOnTheScreen();
  await press('Quay lại'); await press('Quay lại');
  expect(exit).toHaveBeenCalledTimes(1);
  expect(complete).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Bỏ qua hướng dẫn' })).toBeNull();
  expect(screen.queryByText('Bỏ qua')).toBeNull();
});

test('the practice buttons stand in the same order as round 1', async () => {
  await render(<TutorialScreen onExit={jest.fn()} />); await reach(3);
  const order = screen.getAllByRole('button').map(node => node.props.accessibilityLabel).filter(label => ['Không ăn', 'Muốn ăn', 'Ăn được'].includes(label));
  expect(order).toEqual(['Không ăn', 'Muốn ăn', 'Ăn được']);
});
