import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { FriendRequestRow } from '../../src/features/friends/components/FriendRequestRow';
import { lightColors } from '../../src/shared/theme/tokens';

const direction = () => StyleSheet.flatten(screen.getByTestId('friend-request-body').props.style).flexDirection ?? 'column';
const layout = (testID: string, width: number) => fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } });

test('a long name keeps the full width on a phone; the buttons sit beside it only on a wide screen', async () => {
  await render(<FriendRequestRow colors={lightColors} avatar={null} name="Vy Hàng Xóm Cùng Chung Cư" caption="Muốn kết bạn · 5 phút" actions={<Text>Đồng ý</Text>} />);
  // The name is never cut: it wraps instead.
  expect(screen.getByText('Vy Hàng Xóm Cùng Chung Cư').props.numberOfLines).toBeUndefined();
  expect(direction()).toBe('column');
  // 360dp phone: about 270dp for text and buttons, 170dp of them buttons.
  await layout('friend-request-body', 270);
  await layout('friend-request-actions', 170);
  expect(direction()).toBe('column');
  await layout('friend-request-body', 640);
  expect(direction()).toBe('row');
});
