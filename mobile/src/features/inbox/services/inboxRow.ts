import type { InboxItem } from '../../../data/api/contracts';
import type { AppIconName } from '../../../shared/ui/icons/AppIcon';

/** One part of a notification sentence; `strong` marks the name or dish the person is scanning for. */
export interface SentencePart { text: string; strong?: boolean }

export interface InboxRowContent {
  parts: SentencePart[];
  /** Initial of the person; results have no person and show a meal icon. */
  initial?: string;
  badge: AppIconName;
  /** A finished room without a dish is shown muted, not as a success. */
  muted?: boolean;
}

/** The server falls back to these titles when it cannot name the sender (ADR-026). */
const GENERIC_TITLES = new Set(['Lời mời kết bạn', 'Lời mời vào phòng']);
const ACCEPTED = /^(.+) đã chấp nhận lời mời kết bạn của bạn$/;
const CHOSEN = /^Nhóm chọn:\s*(.+)$/;

const initialOf = (name: string) => name.trim().charAt(0).toLocaleUpperCase('vi') || '•';

/** Turns the server's title and body into one sentence. Unknown wording is shown as the server wrote it. */
export function inboxRowContent(item: InboxItem): InboxRowContent {
  if (item.type === 'friend_invite' || item.type === 'room_invite') {
    const badge: AppIconName = item.type === 'room_invite' ? 'meal' : 'inviteUser';
    if (GENERIC_TITLES.has(item.title)) return { parts: [{ text: item.body }], initial: '•', badge };
    return { parts: [{ text: item.title, strong: true }, { text: ` ${item.body}` }], initial: initialOf(item.title), badge };
  }
  if (item.type === 'friend_accepted') {
    const name = ACCEPTED.exec(item.body)?.[1];
    return name
      ? { parts: [{ text: name, strong: true }, { text: ' đã đồng ý kết bạn' }], initial: initialOf(name), badge: 'check' }
      : { parts: [{ text: item.body }], initial: '•', badge: 'check' };
  }
  const dish = CHOSEN.exec(item.body)?.[1];
  if (dish) return { parts: [{ text: 'Nhóm đã chốt ' }, { text: dish, strong: true }], badge: 'check' };
  if (item.title === 'Chưa chốt được món') {
    return { parts: [{ text: 'Phòng kết thúc, ' }, { text: 'chưa chốt được món', strong: true }], badge: 'minus', muted: true };
  }
  return {
    parts: [{ text: item.title, strong: true }, { text: ` · ${item.body}` }],
    badge: item.metadata?.status === 'DECIDED' ? 'check' : 'bell',
  };
}

const two = (value: number) => String(value).padStart(2, '0');
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Vừa xong", "25 phút trước", "3 giờ trước", "Hôm qua, 19:40", then "08/11, 19:40". */
export function inboxTime(createdAt: string, now = Date.now()): string {
  const date = new Date(createdAt), today = new Date(now);
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60_000));
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  if (sameDay(date, today)) return `${Math.floor(minutes / 60)} giờ trước`;
  const clock = `${two(date.getHours())}:${two(date.getMinutes())}`;
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  return sameDay(date, yesterday) ? `Hôm qua, ${clock}` : `${two(date.getDate())}/${two(date.getMonth() + 1)}, ${clock}`;
}
