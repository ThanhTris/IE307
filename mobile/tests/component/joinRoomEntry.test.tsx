import { createMockApiClient } from '../mocks/api/mockApiClient';
import { act } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createApiClient } from '../../src/data/api';
import type { JoinRoomResponse, ReadResult, WriteResult } from '../../src/data/api/contracts';
import { JoinRoomScreen, type JoinRoomEntryProps } from '../../src/features/rooms/screens/JoinRoomScreen';
import { createJoinPreviewFixture, type JoinRoomPublicPreview } from '../../src/features/rooms/services/joinPreview';
import { NativeQrScannerAdapter, SimulatedQrScannerAdapter } from '../../src/features/rooms/services/joinLinks';

const press = async (label: string) => { await fireEvent.press(screen.getByRole('button', { name: label })); };
const settled = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); }); };
const codeInputs = () => screen.getAllByLabelText(/Ký tự \d của mã phòng/);
const displayedCode = () => codeInputs().map(input => input.props.value).join('');
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
function props(): JoinRoomEntryProps { return { repository: createMockApiClient({ delayMs: 0 }), preview: createJoinPreviewFixture(), initialCode: 'gcd234', initialDisplayName: ' Minh ', onBack: jest.fn(), onEntered: jest.fn() }; }

test('preview shows count only, ignores supplied private fields, and confirmation is the only join mutation', async () => {
  const p = props(), client = p.repository as ReturnType<typeof createApiClient>;
  const join = jest.spyOn(client, 'joinRoom'), snapshot = jest.spyOn(client, 'getRoomSnapshot');
  p.preview = jest.fn().mockResolvedValue({ ok: true, data: { code: 'GCD234', memberCount: 2, capacity: 20, members: [{ displayName: 'PRIVATE ROSTER' }], ownVotes: { secret: 'WANT' } } });
  await render(<JoinRoomScreen {...p} />);
  expect(join).not.toHaveBeenCalled();
  await settled();
  expect(screen.getByText('2/20 thành viên')).toBeOnTheScreen();
  expect(screen.queryByText('PRIVATE ROSTER')).toBeNull();
  expect(snapshot).not.toHaveBeenCalled(); expect(join).not.toHaveBeenCalled();
  await press('Xác nhận vào phòng');
  expect(join).toHaveBeenCalledWith(expect.objectContaining({ code: 'GCD234', displayName: 'Minh' }));
  expect(p.onEntered).toHaveBeenCalledWith(expect.objectContaining({ role: 'member', code: 'GCD234' }));
});

test.each(['Quay lại', 'Nhập mã khác'])('%s on the confirm step keeps the code and offers to check it again', async label => {
  const p = props();
  await render(<JoinRoomScreen {...p} />); await settled();
  expect(screen.queryByRole('button', { name: 'Kiểm tra mã phòng' })).toBeNull();
  await press(label);
  expect(displayedCode()).toBe('GCD234');
  await press('Kiểm tra mã phòng'); await settled();
  expect(screen.getByRole('button', { name: 'Xác nhận vào phòng' })).toBeOnTheScreen();
});

test.each(['', 'ABC', 'ABC01I'])('invalid code %s never previews or joins', async initialCode => {
  const p = props(); p.initialCode = initialCode; p.preview = jest.fn();
  const join = jest.spyOn(p.repository, 'joinRoom');
  await render(<JoinRoomScreen {...p} />); await settled();
  // Only a full six-character code is checked; shorter input stays quiet. Either way nothing is previewed or joined.
  if (initialCode.length === 6) expect(screen.getByText('Mã cần đúng 6 chữ/số, không dùng I, O, 0 hoặc 1.')).toBeOnTheScreen();
  expect(p.preview).not.toHaveBeenCalled(); expect(join).not.toHaveBeenCalled();
});

test.each(['full', 'locked', 'expired', 'lost-session', 'network'] as const)('preview %s keeps inputs and never offers confirmation or joins', async scenario => {
  const p = props(); p.preview = createJoinPreviewFixture(scenario);
  const join = jest.spyOn(p.repository, 'joinRoom');
  await render(<JoinRoomScreen {...p} />); await settled();
  const expectedTitle = scenario === 'full' ? 'Phòng đã đủ 20 người'
    : scenario === 'expired' ? 'Phòng đã hết hạn'
      : scenario === 'locked' ? 'Phòng đã bắt đầu'
        : scenario === 'lost-session' ? 'Đăng nhập lại để tiếp tục.'
          : 'Không kết nối được máy chủ';
  expect(await screen.findByText(expectedTitle)).toBeOnTheScreen();
  await press('Quay lại');
  expect(displayedCode()).toBe('GCD234');
  expect(screen.queryByRole('button', { name: 'Xác nhận vào phòng' })).toBeNull(); expect(join).not.toHaveBeenCalled();
});

test('unknown join retry reuses frozen input/request ID; new route code and duplicate clicks cannot replace it', async () => {
  const p = props(), pending = deferred<WriteResult<JoinRoomResponse>>();
  const join = jest.spyOn(p.repository, 'joinRoom').mockReturnValueOnce(pending.promise).mockResolvedValue({ ok: true, data: { roomId: 'r', code: 'GCD234', version: 2, memberId: 'me' } });
  const view = await render(<JoinRoomScreen {...p} />); await settled(); await press('Xác nhận vào phòng'); await press('Xác nhận vào phòng');
  expect(join).toHaveBeenCalledTimes(1);
  await view.rerender(<JoinRoomScreen {...p} initialCode="XYZ789" />);
  await act(async () => pending.resolve({ ok: false, error: { messageKey: 'TIMEOUT' } }));
  expect(screen.getByText('Phòng GCD234')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Nhập mã khác' })).toBeDisabled();
  await press('Quay lại'); expect(p.onBack).not.toHaveBeenCalled();
  await press('Thử lại cùng yêu cầu vào phòng');
  expect(join).toHaveBeenCalledTimes(2);
  expect(join.mock.calls[1]?.[0]).toEqual(join.mock.calls[0]?.[0]); expect(p.onEntered).toHaveBeenCalledTimes(1);
});

test('a distinct confirmed intent after a definite error gets a new request ID', async () => {
  const p = props(); p.preview = async code => ({ ok: true, data: { code, memberCount: 2, capacity: 20 } });
  const join = jest.spyOn(p.repository, 'joinRoom').mockResolvedValue({ ok: false, error: { messageKey: 'ROOM_FULL' } });
  await render(<JoinRoomScreen {...p} />); await settled(); await press('Xác nhận vào phòng');
  await press('Nhập mã khác'); await fireEvent.changeText(screen.getByLabelText('Ký tự 1 của mã phòng'), 'XYZ789'); await settled(); await press('Xác nhận vào phòng');
  expect(join).toHaveBeenCalledTimes(2);
  expect(join.mock.calls[0]?.[0]?.requestId).not.toBe(join.mock.calls[1]?.[0]?.requestId);
});

test('cancel and warm incoming code invalidate preview without joining', async () => {
  const p = props(), join = jest.spyOn(p.repository, 'joinRoom');
  const view = await render(<JoinRoomScreen {...p} />); await settled(); await press('Nhập mã khác');
  expect(screen.queryByText('2/20 thành viên')).toBeNull();
  await settled();
  await view.rerender(<JoinRoomScreen {...p} initialCode="XYZ789" />);
  expect(screen.queryByText('2/20 thành viên')).toBeNull(); expect(join).not.toHaveBeenCalled();
});

test.each(['denied', 'unavailable', 'error', 'scanned'] as const)('QR %s always retains manual entry and never auto-joins', async status => {
  const p = props(), join = jest.spyOn(p.repository, 'joinRoom');
  p.onScan = status === 'error' ? jest.fn().mockRejectedValue(new Error('camera')) : jest.fn().mockResolvedValue(status === 'scanned' ? { status, code: 'gcd234' } : { status });
  p.initialCode = ''; p.preview = jest.fn();
  await render(<JoinRoomScreen {...p} />); await press('Quét mã QR'); await press('Thử quét QR');
  if (status !== 'scanned') await press('Nhập mã bằng tay');
  await settled();
  // A scanned code is checked automatically (preview only); nothing ever joins without the confirm tap.
  if (status === 'scanned') expect(p.preview).toHaveBeenCalledWith('GCD234'); else expect(codeInputs()).toHaveLength(6);
  if (status !== 'scanned') expect(p.preview).not.toHaveBeenCalled();
  expect(join).not.toHaveBeenCalled();
});

test('a missing live preview port stays unavailable without falling back to mock', async () => {
  const p = props(); p.preview = undefined;
  const join = jest.spyOn(p.repository, 'joinRoom');
  await render(<JoinRoomScreen {...p} />);
  expect(screen.queryByRole('button', { name: 'Tiếp tục →' })).toBeNull();
  expect(screen.queryByText('Mô phỏng · GM-09 · dữ liệu mẫu')).toBeNull(); expect(join).not.toHaveBeenCalled();
});

test.each([
  { code: 'FOREIGN', memberCount: 2, capacity: 20 },
  { code: 'GCD234', memberCount: 2, capacity: 21 },
  { code: 'GCD234', memberCount: -1, capacity: 20 },
])('malformed preview $code/$memberCount/$capacity never enables join', async data => {
  const p = props(); p.preview = jest.fn().mockResolvedValue({ ok: true, data });
  await render(<JoinRoomScreen {...p} />); await settled();
  expect(await screen.findByText('Máy chủ trả về dữ liệu lỗi')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Xác nhận vào phòng' })).toBeNull();
});

test('unmounted preview ignores a late private response', async () => {
  const p = props(), pending = deferred<ReadResult<JoinRoomPublicPreview>>(); p.preview = () => pending.promise;
  const view = await render(<JoinRoomScreen {...p} />); await settled(); await view.unmount();
  await act(async () => pending.resolve({ ok: true, data: { code: 'GCD234', memberCount: 2, capacity: 20 } }));
  expect(p.onEntered).not.toHaveBeenCalled();
});

test('Back can cancel a pending read without abandoning a join intent', async () => {
  const p = props(), pending = deferred<ReadResult<JoinRoomPublicPreview>>(); p.preview = () => pending.promise;
  const join = jest.spyOn(p.repository, 'joinRoom');
  await render(<JoinRoomScreen {...p} />); await settled();
  expect(screen.getByRole('button', { name: 'Quay lại' })).toBeEnabled();
  await press('Quay lại'); expect(p.onBack).toHaveBeenCalledTimes(1); expect(join).not.toHaveBeenCalled();
  await act(async () => pending.resolve({ ok: true, data: { code: 'GCD234', memberCount: 2, capacity: 20 } }));
  expect(screen.queryByText('2/20 thành viên')).toBeNull();
});

test('Back from confirmation returns to the entered code without a join', async () => {
  const p = props(), join = jest.spyOn(p.repository, 'joinRoom');
  await render(<JoinRoomScreen {...p} />); await settled();
  expect(screen.queryAllByLabelText(/Ký tự \d của mã phòng/)).toHaveLength(0);
  await press('Quay lại');
  expect(displayedCode()).toBe('GCD234');
  expect(p.onBack).not.toHaveBeenCalled(); expect(join).not.toHaveBeenCalled();
});

test('a guest without a received name can enter it; failed reads preserve the draft', async () => {
  const p = props(); p.initialCode = ''; p.initialDisplayName = ''; p.preview = createJoinPreviewFixture('network');
  await render(<JoinRoomScreen {...p} />);
  await fireEvent.changeText(screen.getByLabelText('Tên của bạn'), 'Tên khách');
  await fireEvent.changeText(screen.getByLabelText('Ký tự 1 của mã phòng'), 'gcd234');
  await settled(); await screen.findByText('Không kết nối được máy chủ');
  await press('Nhập mã khác');
  // The name draft is kept; the failed code is cleared so a different one can be typed.
  expect(screen.getByLabelText('Tên của bạn')).toHaveDisplayValue('Tên khách');
  expect(displayedCode()).toBe('');
});

test('link rejection displays blocked status notice and leaves code empty without previewing or joining', async () => {
  const p = props();
  p.initialCode = '';
  p.linkError = 'SUSPICIOUS_PAYLOAD';
  p.preview = jest.fn();
  const join = jest.spyOn(p.repository, 'joinRoom');

  await render(<JoinRoomScreen {...p} />);

  // Verifies blocked banner is displayed
  expect(screen.getByText('Liên kết bị chặn')).toBeOnTheScreen();
  expect(screen.getByText(/Liên kết chứa tham số không an toàn/)).toBeOnTheScreen();
  expect(displayedCode()).toBe('');

  // User manually enters code and proceeds
  await fireEvent.changeText(screen.getByLabelText('Ký tự 1 của mã phòng'), 'XYZ789');
  await settled();
  expect(p.preview).toHaveBeenCalledWith('XYZ789');
  expect(join).not.toHaveBeenCalled();
});

test('simulated QR scanner shows AVD badge, prevents auto-filling without input, and allows typing test code', async () => {
  const p = props();
  p.initialCode = '';
  const adapter = new SimulatedQrScannerAdapter('granted');
  p.qrScannerAdapter = adapter;

  await render(<JoinRoomScreen {...p} />);
  await press('Quét mã QR');

  // Verify AVD simulation badge
  expect(screen.getByText(/\[Mô phỏng AVD\]/)).toBeOnTheScreen();

  // Pressing scan with no test input does NOT navigate or auto-fill
  await press('Thử quét QR');
  expect(screen.getByText(/Chưa có mã QR hợp lệ/)).toBeOnTheScreen();
  expect(screen.queryAllByLabelText(/Ký tự \d của mã phòng/)).toHaveLength(0);

  // Type test code into simulation input
  const testInput = screen.getByLabelText('Mã hoặc URL test');
  await fireEvent.changeText(testInput, 'XYZ789');
  await press('Thử quét QR');

  // Successfully parsed and placed in code fields
  expect(codeInputs()).toHaveLength(6);
  expect(displayedCode()).toBe('XYZ789');
});

test('native QR scanner defaults to denied on AVD and directs user to manual entry', async () => {
  const p = props();
  p.initialCode = '';
  p.qrScannerAdapter = new NativeQrScannerAdapter();

  await render(<JoinRoomScreen {...p} />);
  await press('Quét mã QR');

  // Directs to denied view and manual entry
  expect(screen.getAllByText('Camera bị từ chối').length).toBeGreaterThanOrEqual(1);
  expect(screen.getByRole('button', { name: 'Nhập mã bằng tay' })).toBeOnTheScreen();

  await press('Nhập mã bằng tay');
  expect(codeInputs()).toHaveLength(6);
});

test('live camera: asks for permission when opened, then a scanned join link fills the code and is checked automatically', async () => {
  const p = props(); p.initialCode = '';
  const adapter = new SimulatedQrScannerAdapter('granted');
  jest.spyOn(adapter, 'getPermissionStatus').mockResolvedValue('undetermined');
  const ask = jest.spyOn(adapter, 'requestPermission');
  p.qrScannerAdapter = Object.assign(adapter, { isSimulated: false });
  p.preview = jest.fn().mockResolvedValue({ ok: true, data: { code: 'GCD234', memberCount: 2, capacity: 20 } });
  const { Pressable, Text } = jest.requireActual('react-native');
  p.renderScanner = onScanned => <Pressable accessibilityRole="button" accessibilityLabel="giả lập quét" onPress={() => onScanned('exp://192.168.1.5:8082/--/room/join?code=GCD234')}><Text>scan</Text></Pressable>;
  await render(<JoinRoomScreen {...p} />);
  await press('Quét mã QR');
  expect(ask).toHaveBeenCalledTimes(1);
  await press('giả lập quét'); await settled();
  expect(p.preview).toHaveBeenCalledWith('GCD234');
  expect(await screen.findByRole('button', { name: 'Xác nhận vào phòng' })).toBeOnTheScreen();
});

test('a first refusal on Android (can ask again) shows the denied view with Settings, never a black preview', async () => {
  const p = props(); p.initialCode = '';
  const adapter = new SimulatedQrScannerAdapter('granted');
  jest.spyOn(adapter, 'getPermissionStatus').mockResolvedValue('undetermined');
  // What mapCameraPermission returns after "Don't allow" while Android may still ask again.
  jest.spyOn(adapter, 'requestPermission').mockResolvedValue('undetermined');
  p.qrScannerAdapter = Object.assign(adapter, { isSimulated: false });
  const scanner = jest.fn(() => null);
  p.renderScanner = scanner;
  await render(<JoinRoomScreen {...p} />);
  await press('Quét mã QR');
  expect(screen.getByText('Camera bị từ chối')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Mở Cài đặt' })).toBeOnTheScreen();
  expect(scanner).not.toHaveBeenCalled();
});
