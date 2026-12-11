import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import type { InboxItem } from '../../src/data/api/contracts';
import { InboxRow } from '../../src/features/inbox/components/InboxRow';
import { getThemeColors } from '../../src/shared/theme/tokens';

const item: InboxItem = { id: 'a', eventId: 'b', type: 'friend_invite', title: 'Vy Hàng Xóm', body: 'muốn kết bạn với bạn', read: false, createdAt: '2026-12-09T10:00:00Z', metadata: {} };
const layout = async (testID: string, width: number) => fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height: 40 } } });
const direction = () => StyleSheet.flatten(screen.getByTestId('inbox-row-body').props.style).flexDirection ?? 'column';

async function renderRow() {
  await render(<InboxRow item={item} colors={getThemeColors('light')} actions={<><Text>Từ chối</Text><Text>Đồng ý</Text></>} />);
}

test('buttons stay under the sentence until both widths are known', async () => {
  await renderRow();
  expect(direction()).toBe('column');
  await layout('inbox-row-body', 600);
  expect(direction()).toBe('column');
});

test('a phone-width row keeps the buttons under the sentence instead of squeezing it', async () => {
  await renderRow();
  // 360dp phone: the row body is about 230dp and the two buttons need about 176dp.
  await layout('inbox-row-body', 230);
  await layout('inbox-row-actions', 176);
  expect(direction()).toBe('column');
});

test('a wide row puts the buttons beside the sentence', async () => {
  await renderRow();
  await layout('inbox-row-body', 560);
  await layout('inbox-row-actions', 176);
  expect(direction()).toBe('row');
});

test('very large text stacks the buttons at full width without reversing them (the screen puts the main action first)', async () => {
  const { Dimensions } = jest.requireActual<typeof import('react-native')>('react-native');
  const window = Dimensions.get('window');
  const actions = () => StyleSheet.flatten(screen.getByTestId('inbox-row-actions').props.style).flexDirection ?? 'column';
  try {
    Dimensions.set({ window: { ...window, fontScale: 1.3 } });
    await renderRow();
    expect(actions()).toBe('row');
    Dimensions.set({ window: { ...window, fontScale: 2 } });
    await renderRow();
    expect(actions()).toBe('column');
  } finally {
    Dimensions.set({ window });
  }
});
