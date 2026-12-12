import { MockApiClient } from '../mocks/api/mockApiClient';
import { AccessibilityInfo, PanResponder, type GestureResponderEvent, type PanResponderGestureState } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { TutorialScreen } from '../../src/features/home/screens/TutorialScreen';


const press = async (label: string) => { await fireEvent.press(screen.getByRole('button', { name: label })); };
const reach = async (step: number) => { for (let index = 1; index < step; index += 1) await press('Tiếp'); };
const event = {} as GestureResponderEvent;
const drag = (dx: number): PanResponderGestureState => ({ stateID: 1, dx, dy: 2, vx: 0, vy: 0, moveX: dx, moveY: 2, x0: 0, y0: 0, numberActiveTouches: 1 });
// The practice card's own gestures: a release past the threshold is a swipe, two native presses are a double tap.
const swipe = async (dx: number) => {
  const callbacks = (PanResponder.create as jest.Mock).mock.calls.at(-1)![0];
  await act(() => callbacks.onPanResponderGrant?.(event, drag(0)));
  await act(() => callbacks.onPanResponderRelease?.(event, drag(dx)));
};
const doubleTap = async () => {
  const card = screen.getByRole('button', { name: 'Mở món Phở bò' });
  await fireEvent.press(card, { nativeEvent: { timestamp: 1000 } }); await fireEvent.press(card, { nativeEvent: { timestamp: 1100 } });
};
const tryAllGestures = async () => { await swipe(-80); await swipe(80); await doubleTap(); };
beforeEach(() => {
  jest.spyOn(PanResponder, 'create');
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => { jest.restoreAllMocks(); });

test('tutorial walks five steps and finishes once without touching a room', async () => {
  const create = jest.spyOn(MockApiClient.prototype, 'createRoom'), join = jest.spyOn(MockApiClient.prototype, 'joinRoom');
  const submit = jest.spyOn(MockApiClient.prototype, 'submitBallot'), start = jest.spyOn(MockApiClient.prototype, 'startRound');
  const onComplete = jest.fn(), onExit = jest.fn();
  try {
    await render(<TutorialScreen onComplete={onComplete} onExit={onExit} />);
    for (const [index, title] of ['Tạo hoặc vào phòng', 'Chọn khẩu vị rồi bắt đầu', 'Vòng 1: chọn món', 'Vòng 2: loại bớt món'].entries()) {
      expect(screen.getByLabelText(`Bước ${index + 1} trên 5`)).toBeOnTheScreen();
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
      if (index === 2) await tryAllGestures();
      await press('Tiếp');
    }
    expect(screen.getByRole('header', { name: 'Chốt món, đi ăn' })).toBeOnTheScreen();
    await press('Xong'); await press('Xong');
    expect(onComplete).toHaveBeenCalledTimes(1); expect(onExit).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled(); expect(join).not.toHaveBeenCalled(); expect(start).not.toHaveBeenCalled(); expect(submit).not.toHaveBeenCalled();
  } finally { create.mockRestore(); join.mockRestore(); submit.mockRestore(); start.mockRestore(); }
});

test('round 1 practice shows the last choice and keeps the card height', async () => {
  await render(<TutorialScreen onExit={jest.fn()} />); await reach(3);
  expect(screen.queryByText(/^Đã chọn/)).toBeNull();
  expect(screen.getByText('Vuốt trái')).toBeOnTheScreen();
  await press('Không ăn');
  expect(screen.getByText('Đã chọn: Không ăn')).toBeOnTheScreen();
  // The gesture lines carry no tick, which used to change their width and height.
  expect(screen.queryByTestId('tutorial-tried-NO', { includeHiddenElements: true })).toBeNull();
  // Two native card presses, rather than the equivalent vote button.
  await doubleTap();
  expect(screen.getByText('Đã chọn: Muốn ăn')).toBeOnTheScreen();
});

test('Next stays shut until the card was swiped both ways and double-tapped; the buttons do not count', async () => {
  await render(<TutorialScreen onExit={jest.fn()} />); await reach(3);
  const next = () => screen.getByTestId('tutorial-next-btn');
  expect(next()).toBeDisabled();
  expect(screen.getByText('Thử đủ 3 thao tác (0/3)')).toBeOnTheScreen();
  for (const label of ['Không ăn', 'Muốn ăn', 'Ăn được']) await press(label);
  expect(screen.getByText('Thử đủ 3 thao tác (0/3)')).toBeOnTheScreen();
  await swipe(-80); expect(screen.getByText('Thử đủ 3 thao tác (1/3)')).toBeOnTheScreen();
  await swipe(-80); expect(screen.getByText('Thử đủ 3 thao tác (1/3)')).toBeOnTheScreen();
  await swipe(80); expect(screen.getByText('Thử đủ 3 thao tác (2/3)')).toBeOnTheScreen();
  await doubleTap();
  expect(screen.getByText('Tiếp')).toBeOnTheScreen();
  expect(next()).toBeEnabled();
  // Going back is never blocked.
  await press('Quay lại');
  expect(screen.getByLabelText('Bước 2 trên 5')).toBeOnTheScreen();
});

test('someone who cannot swipe is not stuck: Next opens after 25 seconds', async () => {
  jest.useFakeTimers();
  try {
    await render(<TutorialScreen onExit={jest.fn()} />); await reach(3);
    expect(screen.getByTestId('tutorial-next-btn')).toBeDisabled();
    await act(async () => { jest.advanceTimersByTime(24_000); });
    expect(screen.getByTestId('tutorial-next-btn')).toBeDisabled();
    await act(async () => { jest.advanceTimersByTime(1_500); });
    expect(screen.getByTestId('tutorial-next-btn')).toBeEnabled();
    expect(screen.getByText('Tiếp')).toBeOnTheScreen();
  } finally {
    jest.useRealTimers();
  }
});

test('with a screen reader on, the three buttons count as the practice', async () => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
  await render(<TutorialScreen onExit={jest.fn()} />); await reach(3);
  for (const label of ['Không ăn', 'Muốn ăn', 'Ăn được']) await press(label);
  expect(screen.getByTestId('tutorial-next-btn')).toBeEnabled();
});

test('round 2 practice ticks one dish at a time', async () => {
  await render(<TutorialScreen onExit={jest.fn()} />); await reach(3); await tryAllGestures(); await press('Tiếp');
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
