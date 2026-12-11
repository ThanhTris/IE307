import { render, screen } from '@testing-library/react-native';
import { RoundWaitingView } from '../../src/features/voting/components/RoundWaitingView';
import { getThemeColors } from '../../src/shared/theme/tokens';

const base = getThemeColors('light');
const colors = { ...base, background: base.bg, border: base.line };
const props = { pending: false, needsRoundTwo: false, acknowledged: 2, total: 2, isHost: true, canFinish: true, onFinish: jest.fn(), colors };

test('while others vote it says so and shows the count', async () => {
  await render(<RoundWaitingView {...props} waiting countdown={41} acknowledged={1} />);
  expect(screen.getByText('Đã gửi phiếu')).toBeOnTheScreen();
  expect(screen.getByText('Đang chờ các thành viên khác chọn xong.')).toBeOnTheScreen();
  expect(screen.getByText('1/2 thành viên đã gửi phiếu')).toBeOnTheScreen();
});

test('once the room has ended it stops saying the others are still choosing', async () => {
  // The room may have ended with no dish (no consensus), so the words must not claim a winner.
  await render(<RoundWaitingView {...props} waiting countdown={41} finished />);
  expect(screen.getByText('Đã có kết quả')).toBeOnTheScreen();
  expect(screen.getByText('Đang mở kết quả…')).toBeOnTheScreen();
  expect(screen.queryByText(/chốt món/)).toBeNull();
  expect(screen.queryByText('Đang chờ các thành viên khác chọn xong.')).toBeNull();
  expect(screen.queryByText('2/2 thành viên đã gửi phiếu')).toBeNull();
  expect(screen.queryByTestId('round-waiting-finish-btn')).toBeNull();
});

test('sending wins over finished', async () => {
  await render(<RoundWaitingView {...props} pending waiting={false} finished />);
  expect(screen.getByText('Đang gửi phiếu…')).toBeOnTheScreen();
});
