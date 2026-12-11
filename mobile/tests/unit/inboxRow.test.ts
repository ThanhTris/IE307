import type { InboxItem } from '../../src/data/api/contracts';
import { inboxRowContent, inboxTime } from '../../src/features/inbox/services/inboxRow';

const base = { id: 'a', eventId: 'b', read: false, createdAt: '2026-12-09T10:00:00Z', metadata: {} };
const sentence = (patch: Partial<InboxItem>) => inboxRowContent({ ...base, type: 'friend_invite', title: 'Linh', body: 'muốn kết bạn với bạn', ...patch })
  .parts.map(part => (part.strong ? `*${part.text}*` : part.text)).join('');

test('the five notification kinds read as one sentence with the name or dish in bold', () => {
  expect(sentence({})).toBe('*Linh* muốn kết bạn với bạn');
  expect(sentence({ type: 'room_invite', title: 'Trí', body: 'rủ bạn đi ăn' })).toBe('*Trí* rủ bạn đi ăn');
  expect(sentence({ type: 'friend_accepted', title: 'Kết bạn thành công', body: 'Linh đã chấp nhận lời mời kết bạn của bạn' }))
    .toBe('*Linh* đã đồng ý kết bạn');
  expect(sentence({ type: 'room_result', title: 'Đã chốt món', body: 'Nhóm chọn: Cơm sườn' })).toBe('Nhóm đã chốt *Cơm sườn*');
  expect(sentence({ type: 'room_result', title: 'Chưa chốt được món', body: 'Phòng kết thúc mà chưa có món chung' }))
    .toBe('Phòng kết thúc, *chưa chốt được món*');
});

test('wording the app does not know is shown as the server wrote it', () => {
  expect(sentence({ type: 'room_result', title: 'Phòng đã có kết quả', body: 'Mở kết quả đã chốt' })).toBe('*Phòng đã có kết quả* · Mở kết quả đã chốt');
  expect(sentence({ title: 'Lời mời kết bạn', body: 'Có lời mời mới' })).toBe('Có lời mời mới');
});

test('time reads as minutes, hours, yesterday with the clock, then the date', () => {
  const now = new Date(2026, 11, 9, 20, 0).getTime();
  const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).toISOString();
  expect(inboxTime(at(9, 20, 0), now)).toBe('Vừa xong');
  expect(inboxTime(at(9, 19, 35), now)).toBe('25 phút trước');
  expect(inboxTime(at(9, 17, 0), now)).toBe('3 giờ trước');
  expect(inboxTime(at(8, 19, 40), now)).toBe('Hôm qua, 19:40');
  expect(inboxTime(at(1, 7, 5), now)).toBe('01/12, 07:05');
});
