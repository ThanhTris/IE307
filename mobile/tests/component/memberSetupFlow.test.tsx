import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { DishSetupFlow } from '../../src/features/context/screens/DishSetupFlow';
import { createDishSetupPreview } from '../fixtures/setup/dishSetupPreview';

// These flows start from "now": pin it to a lunch hour (UTC+7) so the dish groups shown do not depend on the wall clock.
const NOON_VN = Date.UTC(2026, 10, 12, 5, 0, 0);
beforeEach(() => { jest.spyOn(Date, 'now').mockReturnValue(NOON_VN); });
afterEach(() => { jest.restoreAllMocks(); });

// Members join an existing room and skip room settings: /room/setup?roomId=…&stage=preferences.
async function openAsMember() {
  const gateway = createDishSetupPreview('member');
  const write = jest.spyOn(gateway, 'write');
  const onExit = jest.fn(), onLobby = jest.fn();
  await render(<DishSetupFlow gateway={gateway} initialStage="preferences" onExit={onExit} onLobby={onLobby} />);
  await screen.findByText('Loại món');
  return { write, onExit, onLobby };
}

test('member starts on preferences, saves once and reaches the lobby without touching room settings', async () => {
  const { write, onLobby } = await openAsMember();
  expect(screen.queryByText('Buổi ăn')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Cơm' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Vào phòng chờ →' }));
  // No "saved" screen in between: the lobby opens straight away.
  await waitFor(() => expect(onLobby).toHaveBeenCalledWith(expect.objectContaining({ id: 'ui-room', code: 'MCK234' }), expect.any(Array)));
  expect(screen.getByTestId('setup-opening-lobby')).toBeOnTheScreen();
  expect(screen.queryByText('Đã lưu khẩu vị')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Mở phòng chờ' })).toBeNull();
  expect(write).toHaveBeenCalledTimes(1);
  expect(write.mock.calls[0]![0]).toMatchObject({ kind: 'preferences' });
});

test('member leaving the first preferences pass exits instead of showing room settings', async () => {
  const { write, onExit } = await openAsMember();
  await fireEvent.press(screen.getByLabelText('Quay lại'));
  await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
  expect(screen.queryByText('Buổi ăn')).toBeNull();
  expect(write).not.toHaveBeenCalled();
});

test('member with unsaved choices confirms discarding before leaving', async () => {
  const { onExit } = await openAsMember();
  await fireEvent.press(screen.getByRole('button', { name: 'Cơm' }));
  await fireEvent.press(screen.getByLabelText('Quay lại'));
  expect(await screen.findByText('Bỏ thay đổi khẩu vị?')).toBeOnTheScreen();
  expect(onExit).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Bỏ thay đổi'));
  await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
  expect(screen.queryByText('Buổi ăn')).toBeNull();
});
