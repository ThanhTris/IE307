import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ReportErrorSheet } from '../../src/features/support/components/ReportErrorSheet';
import type { ErrorReport, ReportContext } from '../../src/shared/errors/errorReport';

const failure: ReportContext = { errorCode: 'NETWORK_ERROR', screen: 'room/lobby', action: 'start' };

test('a changed kind or attachment is a new report, an unchanged retry keeps its id', async () => {
  const send = jest.fn().mockResolvedValue({ status: 'rejected', reason: 'RATE_LIMITED' });
  await render(<ReportErrorSheet context={failure} onClose={jest.fn()} send={send} />);
  const sent = () => send.mock.calls.map(call => call[0] as ErrorReport);
  const press = async (count: number) => {
    await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() => expect(send).toHaveBeenCalledTimes(count));
  };

  await press(1);
  await press(2);
  await fireEvent.press(screen.getByRole('radio', { name: 'Báo cáo người dùng' }));
  await fireEvent.changeText(screen.getByLabelText('Mô tả vấn đề'), 'Bạn tên An đặt tên phản cảm');
  await press(3);

  const [first, retry, aboutPerson] = sent() as [ErrorReport, ErrorReport, ErrorReport];
  expect(first).toMatchObject({ errorCode: 'NETWORK_ERROR', screen: 'room/lobby', action: 'start' });
  expect(retry.clientReportId).toBe(first.clientReportId);
  expect(aboutPerson).toMatchObject({ errorCode: 'USER_REPORT', note: 'Bạn tên An đặt tên phản cảm' });
  expect(aboutPerson.action).toBeUndefined();
  expect(aboutPerson.clientReportId).not.toBe(first.clientReportId);
});

test('a sent report thanks the person and shows the code to copy', async () => {
  const send = jest.fn().mockResolvedValue({ status: 'sent', reportCode: 'GCD-0123456789' });
  await render(<ReportErrorSheet context={failure} onClose={jest.fn()} send={send} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
  expect(await screen.findByText('Đã gửi, cảm ơn bạn')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Sao chép mã báo lỗi GCD-0123456789' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Xong' })).toBeOnTheScreen();
});

test('attached error context uses friendly Vietnamese copy without raw enum codes and queued reports offer urgent email', async () => {
  const send = jest.fn().mockResolvedValue({ status: 'queued' });
  await render(<ReportErrorSheet context={failure} onClose={jest.fn()} send={send} />);
  expect(screen.getByText('Gửi kèm thông tin lỗi vừa gặp')).toBeOnTheScreen();
  expect(screen.queryByText(/NETWORK_ERROR/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Gửi' }));
  expect(await screen.findByText('Đã lưu, sẽ gửi khi có mạng')).toBeOnTheScreen();
  expect(screen.getByText('Báo lỗi sẽ tự động gửi ngay khi có kết nối mạng.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Gửi qua email nếu cần gấp' })).toBeOnTheScreen();
});
