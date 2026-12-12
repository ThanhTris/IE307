import { fireEvent, render, screen } from '@testing-library/react-native';
import { ErrorReportHistoryScreen } from '../../src/features/support/screens/ErrorReportHistoryScreen';
import { ReportStatusBar } from '../../src/features/support/components/ReportStatusBar';
import { lightColors } from '../../src/shared/theme/tokens';
import type { ReportHistoryItem } from '../../src/shared/errors/errorReportHistory';

const item = (overrides: Partial<ReportHistoryItem>): ReportHistoryItem => ({
  clientReportId: 'a1', reportCode: 'GCD-AAAAAAAAAA', errorCode: 'UNKNOWN_ERROR', screen: 'room/vote', note: 'không chọn món được',
  createdAt: '2026-12-12T03:00:00.000Z', status: 'new', ...overrides,
});

test('lists each report with its code, note, state and the team reply', async () => {
  const items = [
    item({ clientReportId: 'a1', status: 'fixed', reply: 'Đã sửa ở bản 1.0.1' }),
    item({ clientReportId: 'a2', reportCode: undefined, status: 'queued', note: 'chưa có mạng' }),
  ];
  await render(<ErrorReportHistoryScreen onBack={jest.fn()} load={async () => items} refresh={async () => ({ items, offline: false })} />);
  expect(await screen.findByText('Mã GCD-AAAAAAAAAA')).toBeOnTheScreen();
  expect(screen.getByText('không chọn món được')).toBeOnTheScreen();
  expect(screen.getByText('Phản hồi của nhóm')).toBeOnTheScreen();
  expect(screen.getByText('Đã sửa ở bản 1.0.1')).toBeOnTheScreen();
  expect(screen.getByLabelText('Có lỗi xảy ra, Đã sửa')).toBeOnTheScreen();
  expect(screen.getByLabelText('Có lỗi xảy ra, Chờ gửi')).toBeOnTheScreen();
  expect(screen.getByText('Báo lỗi sẽ tự gửi khi có mạng.')).toBeOnTheScreen();
});

test('a report the phone gave up on says it was not sent', async () => {
  const items = [item({ clientReportId: 'u1', reportCode: undefined, status: 'unsent' })];
  await render(<ErrorReportHistoryScreen onBack={jest.fn()} load={async () => items} refresh={async () => ({ items, offline: false })} />);
  expect(await screen.findByText('Báo lỗi này chưa gửi được. Hãy gửi lại từ Trợ giúp hoặc gửi qua email.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Có lỗi xảy ra, Chưa gửi được')).toBeOnTheScreen();
});

test('says so when the state could not be refreshed, and an empty history explains itself', async () => {
  await render(<ErrorReportHistoryScreen onBack={jest.fn()} load={async () => [item({})]} refresh={async () => ({ items: [item({})], offline: true })} />);
  expect(await screen.findByText('Chưa cập nhật được trạng thái')).toBeOnTheScreen();
});

test('an empty history shows what it is for', async () => {
  await render(<ErrorReportHistoryScreen onBack={jest.fn()} load={async () => []} refresh={async () => ({ items: [], offline: false })} />);
  expect(await screen.findByText('Chưa có báo lỗi nào')).toBeOnTheScreen();
});

test('Back returns to the screen before', async () => {
  const onBack = jest.fn();
  await render(<ErrorReportHistoryScreen onBack={onBack} load={async () => []} refresh={async () => ({ items: [], offline: false })} />);
  await fireEvent.press(await screen.findByRole('button', { name: /quay lại|back/i }));
  expect(onBack).toHaveBeenCalledTimes(1);
});

describe('status bar', () => {
  test.each([
    ['queued', 'Trạng thái: Chờ gửi', 0],
    ['unsent', 'Trạng thái: Chưa gửi được', 0],
    ['new', 'Trạng thái: Đã gửi, bước 1 trên 3', 1],
    ['seen', 'Trạng thái: Đang xem xét, bước 2 trên 3', 2],
    ['fixed', 'Trạng thái: Đã sửa, bước 3 trên 3', 3],
    ['ignored', 'Trạng thái: Đã đóng, bước 3 trên 3', 3],
  ] as const)('%s is read as "%s"', async (status, label, filled) => {
    await render(<ReportStatusBar status={status} colors={lightColors} />);
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
    const lines = [0, 1, 2].map(index => screen.getByTestId(`report-step-${index}`).props.style);
    const flat = lines.map(style => (Array.isArray(style) ? Object.assign({}, ...style) : style).backgroundColor as string);
    expect(flat.filter(color => color !== lightColors.line)).toHaveLength(filled);
  });
});
