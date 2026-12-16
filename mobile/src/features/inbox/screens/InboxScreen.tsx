import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { ErrorCode, InboxItem } from '../../../data/api/contracts';
import { describeError, shouldOfferHelp } from '../../../shared/errors/describeError';
import { recordLastFailure } from '../../../shared/errors/incident';
import { httpStatusOf } from '../../../shared/errors/errorReport';
import { useHelp } from '../../../shared/help/HelpContext';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, IconBadge, CollectionState, LoadingState, ApiFeatureFrame } from '../../../shared/ui';
import { useTextScale } from '../../../shared/lib/textScale';
import { useInboxBadge } from '../../../shared/lib/inboxBadge';
import { errorMessage } from '../../friends/screens/FriendsScreen';
import { createDurableRequestId } from '../../rooms/services/roomRepository';
import type { InboxRepository } from '../services/inboxRepository';
import { findInboxEventById, acceptedRoomPath, roomDestinationPath } from '../services/notificationInboxResolver';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { InboxRow } from '../components/InboxRow';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

type Props = {
  repository: InboxRepository;
  displayName: string;
  onNavigate: (path: string) => void;
  onHome: () => void;
  onAuthExpired?: () => void;
  onPushSettings?: () => void;
  isSessionCurrent?: () => boolean;
  openEventId?: string;
  notificationStatus?: string;
  /** Shown above the list (for example the reminder to allow notifications). */
  topNotice?: ReactNode;
};
type AnswerKind = 'accept' | 'reject';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function InboxScreen({ repository, displayName, onNavigate, onHome, onAuthExpired, onPushSettings, isSessionCurrent, openEventId, notificationStatus, topNotice }: Props) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const help = useHelp();
  const { large, huge, v, box } = useTextScale();
  const { setUnread, syncFriends, revision } = useInboxBadge();
  const seenRevision = useRef(revision);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [loadFailures, setLoadFailures] = useState(0);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [message, setMessage] = useState('');
  const [messageDetail, setMessageDetail] = useState<string>();
  const [notificationRetry, setNotificationRetry] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationRetryRevision, setNotificationRetryRevision] = useState(0);
  const lock = useRef(false);
  const cursorRef = useRef(cursor);
  const itemsRef = useRef(items);
  const targetedItemRef = useRef<InboxItem | null>(null);
  const loadingMoreRef = useRef(loadingMore);
  const markAllRequestId = useRef<string | null>(null);
  const newItems = items.filter(item => !item.read);
  // The bell follows this list as soon as something is read or answered. Opened from a push, the list holds only that
  // one item until the full list has been read, so it must not overwrite the real count.
  const listLoaded = useRef(false);
  useEffect(() => { if (!loading && !error && (listLoaded.current || !openEventId)) setUnread(items.filter(item => !item.read).length); }, [items, loading, error, setUnread, openEventId]);
  useEffect(() => { cursorRef.current = cursor; }, [cursor]);
  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => { loadingMoreRef.current = loadingMore; }, [loadingMore]);

  /** `silent` re-reads the list in place (a new notification arrived): no skeleton, and a failed read keeps what is shown. */
  const load = useCallback(async (more = false, silent = false) => {
    const pageCursor = cursorRef.current;
    if (more && (!pageCursor || loadingMoreRef.current)) return;
    if (more) setLoadingMore(true);
    else if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const known = more ? new Set(itemsRef.current.map(item => item.eventId)) : new Set<string>();
      let append = more;
      let result = await repository.list(more ? pageCursor : undefined, known);
      // The row the next page started from was removed (retention, a withdrawn invitation): read the newest again.
      if (more && !result.ok && result.error.messageKey === 'NOT_MEMBER') {
        append = false;
        result = await repository.list(undefined, new Set<string>());
      }
      if (!result.ok) {
        if (result.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
        if (!silent) {
          setItems([]); setCursor(undefined); setError(result.error.messageKey); setLoadFailures(count => count + 1);
          recordLastFailure({ errorCode: result.error.messageKey, httpStatus: httpStatusOf(result.error), screen: 'inbox', action: 'list', occurredAt: new Date().toISOString() });
        }
      } else {
        setLoadFailures(0);
        listLoaded.current = true;
        setItems(current => {
          if (append) return [...current, ...result.data.items];
          const targeted = targetedItemRef.current;
          if (silent) {
            // Keep the older pages the person already loaded; only put the newest rows in front.
            const freshIds = new Set(result.data.items.map(item => item.eventId));
            return [...result.data.items, ...current.filter(item => !freshIds.has(item.eventId))];
          }
          return targeted && targeted.eventId === openEventId
            ? [targeted, ...result.data.items.filter(item => item.id !== targeted.id)]
            : result.data.items;
        });
        if (!(silent && !more && itemsRef.current.length > result.data.items.length)) setCursor(result.data.nextCursor);
      }
    } catch {
      if (!silent) {
        setItems([]); setCursor(undefined); setError('NETWORK_ERROR'); setLoadFailures(count => count + 1);
        recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'inbox', action: 'list', occurredAt: new Date().toISOString() });
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [onAuthExpired, openEventId, repository]);

  const markAllRead = async () => {
    if (lock.current || itemsRef.current.length === 0) return;
    const requestId = markAllRequestId.current ?? createDurableRequestId('inbox_read_all');
    markAllRequestId.current = requestId;
    lock.current = true;
    setBusy(true);
    setMessage('');
    setMessageDetail(undefined);
    try {
      const result = await repository.markAllRead(requestId);
      if (!result.ok) {
        setMessage('Chưa đánh dấu được');
        setMessageDetail(errorMessage(result.error.messageKey));
        await load();
        return;
      }
      markAllRequestId.current = null;
      setItems(current => current.map(item => ({ ...item, read: true })));
      await load();
    } catch {
      // Keep the request ID: a retry must replay the server ACK if it committed.
      setMessage('Chưa rõ đã đánh dấu được chưa');
      setMessageDetail('Hãy thử lại.');
      await load();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  // A new notification arrived while this list is open: refresh it quietly.
  useEffect(() => {
    if (revision === seenRevision.current) return;
    seenRevision.current = revision;
    if (!openEventId && !lock.current) void load(false, true);
  }, [revision, load, openEventId]);

  useEffect(() => {
    if (openEventId) return;
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load, openEventId]);

  useEffect(() => {
    if (!openEventId) return;
    if (!UUID.test(openEventId)) {
      const timer = setTimeout(() => {
        setNotificationRetry(false);
        setMessage('Liên kết thông báo không hợp lệ.');
        setLoading(false);
      }, 0);
      return () => clearTimeout(timer);
    }
    let active = true;
    const isCurrent = () => active && (!isSessionCurrent || isSessionCurrent());
    if (targetedItemRef.current?.eventId !== openEventId) targetedItemRef.current = null;
    const timer = setTimeout(() => {
      if (!isCurrent()) return;
      setNotificationLoading(true);
      setNotificationRetry(false);
      setMessage('');
      void (async () => {
      try {
        const found = await findInboxEventById(repository, openEventId);
        if (!isCurrent()) return;
        if (!found.ok) {
          const retryable = ['NETWORK_ERROR', 'TIMEOUT', 'RATE_LIMITED', 'NOT_READY'].includes(found.error.messageKey);
          setNotificationRetry(retryable);
          setMessage(retryable
            ? 'Chưa tải được thông báo. Hãy thử lại.'
            : 'Thông báo này không còn nữa.');
          return;
        }
        setError('');
        if (!found.data) {
          setMessage('Thông báo này không còn nữa.');
          return;
        }

        const item = found.data;
        if (item.type === 'friend_invite' || item.type === 'room_invite') {
          targetedItemRef.current = item;
          setItems([item]);
          return;
        }

        const reference = readRoomResultReference(item);
        if (!reference) {
          setMessage('Không mở được kết quả này.');
          return;
        }
        const resolved = await repository.resolveRoomResult(reference.roomId, reference.resultId, reference.contractVersion);
        if (!isCurrent()) return;
        if (!resolved.ok) {
          const retryable = ['NETWORK_ERROR', 'TIMEOUT', 'RATE_LIMITED', 'NOT_READY'].includes(resolved.error.messageKey);
          setNotificationRetry(retryable);
          setMessage(retryable
            ? 'Chưa tải được kết quả. Hãy thử lại.'
            : 'Kết quả này không còn xem được.');
          return;
        }
        onNavigate(roomDestinationPath(resolved.data));
      } catch {
        if (isCurrent()) {
          setNotificationRetry(true);
          setMessage('Mất kết nối. Hãy thử lại.');
        }
      } finally {
        if (active) {
          setNotificationLoading(false);
          setLoading(false);
        }
      }
      })();
    }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [openEventId, repository, isSessionCurrent, onNavigate, notificationRetryRevision]);

  const notificationMessage = notificationStatus === 'unavailable'
      ? 'Thông báo này không còn nữa.'
      : !openEventId && notificationStatus === 'retry'
        ? 'Chưa tải được thông báo. Hãy tải lại.'
      : openEventId && !UUID.test(openEventId)
        ? 'Liên kết thông báo không hợp lệ.'
        : '';
  const displayedMessage = notificationMessage || message;

  const answer = async (item: InboxItem, kind: AnswerKind) => {
    if (lock.current) return;
    const pending = { item, kind };
    const invitationId = readInvitationId(pending.item);
    if (!invitationId) {
      setMessage('Lời mời này không còn dùng được.');
      return;
    }
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      if (pending.item.type === 'room_invite' && pending.kind === 'accept') {
        const result = await repository.acceptRoom(invitationId, displayName);
        if (!result.ok) {
          if (result.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
          setMessage(errorMessage(result.error.messageKey));
          recordLastFailure({ errorCode: result.error.messageKey, httpStatus: httpStatusOf(result.error), screen: 'inbox', action: 'accept_room', occurredAt: new Date().toISOString() });
          if (['INVITE_EXPIRED', 'INVITE_CANCELLED', 'INVITE_REJECTED', 'ROOM_EXPIRED', 'ROOM_TERMINAL', 'ROOM_NOT_FOUND'].includes(result.error.messageKey)) {
            repository.markHandled(pending.item.eventId);
            setItems(current => current.filter(entry => entry.eventId !== pending.item.eventId));
          }
          await load();
          return;
        }
        repository.markHandled(pending.item.eventId);
        if (targetedItemRef.current?.eventId === pending.item.eventId) targetedItemRef.current = null;
        setItems(current => current.filter(item => item.eventId !== pending.item.eventId));
        const room = result.data;
        const resolved = await repository.resolveAcceptedRoom(room.roomId);
        if (!resolved.ok) {
          if (resolved.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
          if (resolved.error.messageKey === 'NETWORK_ERROR' || resolved.error.messageKey === 'TIMEOUT') {
            onNavigate(`/room/lobby?roomId=${encodeURIComponent(room.roomId)}`);
            return;
          }
          setMessage(`Đã nhận lời mời. ${describeError({ messageKey: resolved.error.messageKey }).message}`);
          recordLastFailure({ errorCode: resolved.error.messageKey, httpStatus: httpStatusOf(resolved.error), screen: 'inbox', action: 'resolve_accepted_room', occurredAt: new Date().toISOString() });
          await load();
          return;
        }
        onNavigate(acceptedRoomPath(resolved.data));
        return;
      }
      const result = pending.item.type === 'friend_invite'
        ? pending.kind === 'accept'
          ? await repository.acceptFriend(invitationId)
          : await repository.rejectFriend(invitationId)
        : await repository.rejectRoom(invitationId);
      if (!result.ok) {
        if (result.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
        setMessage(errorMessage(result.error.messageKey));
        recordLastFailure({ errorCode: result.error.messageKey, httpStatus: httpStatusOf(result.error), screen: 'inbox', action: `${pending.item.type}_${pending.kind}`, occurredAt: new Date().toISOString() });
        await load();
        return;
      }
      repository.markHandled(pending.item.eventId);
      if (targetedItemRef.current?.eventId === pending.item.eventId) targetedItemRef.current = null;
      setItems(current => current.filter(item => item.eventId !== pending.item.eventId));
      if (pending.item.type === 'friend_invite' && pending.kind === 'accept') syncFriends();
      await load();
    } catch {
      setMessage('Chưa rõ đã gửi được chưa. Hộp thư vừa được tải lại.');
      recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'inbox', action: 'answer_invite', occurredAt: new Date().toISOString() });
      await load();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  /** Opening or tapping a notification marks it as read, here and on the server. */
  const markOneRead = (item: InboxItem) => {
    if (item.read) return;
    setItems(current => current.map(entry => (entry.eventId === item.eventId ? { ...entry, read: true } : entry)));
    void repository.markRead(item.eventId).catch(() => undefined);
  };

  const openRoomResult = async (item: InboxItem) => {
    markOneRead(item);
    const reference = readRoomResultReference(item);
    if (!reference) {
      setMessage('Không mở được kết quả này.');
      return;
    }
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    setMessageDetail(undefined);
    try {
      const result = await repository.resolveRoomResult(reference.roomId, reference.resultId, reference.contractVersion);
      if (!result.ok) {
        if (result.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
        setMessage('Chưa mở được kết quả');
        setMessageDetail(result.error.messageKey === 'ROOM_EXPIRED'
          ? 'Phòng này đã đóng. Bạn xem lại bữa ăn trong Lịch sử.'
          : describeError({ messageKey: result.error.messageKey }).message);
        recordLastFailure({ errorCode: result.error.messageKey, httpStatus: httpStatusOf(result.error), screen: 'inbox', action: 'open_room_result', occurredAt: new Date().toISOString() });
        return;
      }
      onNavigate(roomDestinationPath(result.data));
    } catch {
      setMessage('Mất kết nối');
      setMessageDetail('Hãy thử lại khi có mạng.');
      recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'inbox', action: 'open_room_result', occurredAt: new Date().toISOString() });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const visible = tab === 'unread' ? newItems : items;
  const groups = groupByDay(visible);
  return (
    <ApiFeatureFrame active="inbox" title="Thông báo" onNavigate={onNavigate} onHome={onHome}
      headerAction={items.length > 0 && !loading && !error ? { label: 'Đánh dấu tất cả đã đọc', icon: 'readAll', onPress: () => { void markAllRead(); }, disabled: busy || loadingMore || newItems.length === 0 } : undefined}>
      {topNotice}
      {loading ? <LoadingState label="Đang tải thông báo" colors={colors} /> : null}
      {!loading && error ? <CollectionState state="error" title="Chưa tải được thông báo" message={errorMessage(error)} actionLabel="Thử lại" onAction={() => { void load(); }}
        onHelp={help && shouldOfferHelp(error as ErrorCode, loadFailures) ? () => help.open({ errorCode: error as ErrorCode, screen: 'inbox', action: 'list', occurredAt: new Date().toISOString() }) : undefined}
        colors={colors} /> : null}
      {!openEventId && !loading && !error && items.length === 0 ? <View style={styles.emptyWrap}>
        <IconBadge size={72} iconSize={32} name="bell" color={colors.text} backgroundColor={colors.warm} />
        <Text accessibilityRole="header" style={[styles.emptyTitle, { color: colors.text }]}>Chưa có thông báo</Text>
      </View> : null}
      {!loading && !error && items.length > 0 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={[styles.tabBar, { backgroundColor: colors.soft }]} contentContainerStyle={styles.tabs}>
        {([['all', 'Tất cả'], ['unread', newItems.length ? `Chưa đọc · ${newItems.length}` : 'Chưa đọc']] as const).map(([id, label]) => (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)}
            style={[styles.tab, box(36), tab === id && { backgroundColor: colors.surface }]}>
            <Text numberOfLines={1} style={[styles.tabText, { color: tab === id ? colors.text : colors.muted }]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView> : null}
      {!loading && !error && items.length > 0 && visible.length === 0 ? <Text style={[styles.empty, { color: colors.muted }]}>Không có thông báo chưa đọc</Text> : null}
      {!loading && !error ? groups.map(group => <View key={group.key} style={[styles.section, { gap: v(6) }]}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.muted }]}>{group.label}</Text>
        {group.items.map(item => renderInboxItem(item))}
      </View>) : null}
      {!loading && !error && cursor ? <AppButton label="Tải thông báo cũ hơn" variant="text" onPress={() => { void load(true); }} disabled={loadingMore || busy} loading={loadingMore} colors={colors} /> : null}
      {displayedMessage ? <ToastNotice title={displayedMessage} message={notificationMessage ? undefined : messageDetail} tone="error" /> : null}
      {openEventId && notificationRetry ? <AppButton label="Thử lại tải thông báo" variant="text" onPress={() => setNotificationRetryRevision(value => value + 1)} disabled={notificationLoading || busy} loading={notificationLoading} colors={colors} /> : null}
    </ApiFeatureFrame>
  );

  function renderInboxItem(item: InboxItem) {
    // Very large text: the two buttons stack at full width instead of breaking "Vào phòng" in half a line.
    const pill = [styles.pill, box(40), large && styles.pillHalf, box(48, 8), huge && styles.pillFull];
    const invitation = item.type === 'friend_invite' || item.type === 'room_invite';
    const invitationId = invitation ? readInvitationId(item) : undefined;
    const resultReference = item.type === 'room_result' ? readRoomResultReference(item) : undefined;
    const problem = invitation && !invitationId ? 'Lời mời này không còn dùng được.'
      : item.type === 'room_result' && !resultReference ? 'Không mở được kết quả này.' : undefined;
    // Room invites say "Vào phòng", friend invites say "Đồng ý" (Figma 286:2245).
    const acceptLabel = item.type === 'room_invite' ? 'Vào phòng' : 'Đồng ý';
    const off = busy || !invitationId;
    const reject = (
      <Pressable key="reject" accessibilityRole="button" accessibilityLabel="Từ chối" accessibilityState={{ disabled: off }} disabled={off} onPress={() => { void answer(item, 'reject'); }}
        style={({ pressed }) => [pill, { backgroundColor: pressed ? colors.soft : colors.surface, borderColor: colors.line, opacity: busy ? 0.5 : 1 }]}>
        <Text numberOfLines={large ? undefined : 1} style={[styles.pillText, { color: colors.text }]}>Từ chối</Text>
      </Pressable>
    );
    const accept = (
      <Pressable key="accept" accessibilityRole="button" accessibilityLabel={acceptLabel} accessibilityState={{ disabled: off }} disabled={off} onPress={() => { void answer(item, 'accept'); }}
        style={({ pressed }) => [pill, { backgroundColor: colors.primary, borderColor: colors.primary, opacity: busy ? 0.5 : pressed ? 0.85 : 1 }]}>
        <Text numberOfLines={large ? undefined : 1} style={[styles.pillText, { color: colors.onPrimary }]}>{acceptLabel}</Text>
      </Pressable>
    );
    // Stacked (very large text): the main action comes first in the tree, so it is on top and TalkBack reads it first.
    const actions = invitation ? (huge ? [accept, reject] : [reject, accept]) : undefined;
    const content = <InboxRow item={item} colors={colors} actions={actions} problem={problem} />;
    if (item.type === 'friend_accepted') {
      return <Pressable key={item.eventId} accessibilityRole="button" accessibilityLabel={`${item.title}. ${item.body}. Mở bạn bè`} onPress={() => { markOneRead(item); onNavigate('/friends'); }}>{content}</Pressable>;
    }
    if (item.type === 'room_result') {
      return <Pressable key={item.eventId} accessibilityRole="button" accessibilityLabel={`Mở kết quả: ${item.title}`} accessibilityHint={item.body} onPress={() => { void openRoomResult(item); }} disabled={busy || !resultReference}>{content}</Pressable>;
    }
    // Invitations: tapping the row only marks it read; the buttons answer it.
    return <Pressable key={item.eventId} accessibilityRole="summary" onPress={() => markOneRead(item)}>{content}</Pressable>;
  }
}

function dayKey(value: string): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** "Hôm nay", "Hôm qua", then the date, newest first. */
function groupByDay(items: InboxItem[]): { key: string; label: string; items: InboxItem[] }[] {
  const today = dayKey(new Date().toISOString()), yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  const map = new Map<string, InboxItem[]>();
  for (const item of [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    const key = dayKey(item.createdAt);
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return [...map.entries()].map(([key, list]) => {
    const date = new Date(list[0]!.createdAt);
    const label = key === today ? 'Hôm nay' : key === yesterday ? 'Hôm qua'
      : `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
    return { key, label, items: list };
  });
}

function readInvitationId(item: InboxItem): string | undefined {
  const value = item.metadata?.invitationId;
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readRoomResultReference(item: InboxItem): { roomId: string; resultId: string; contractVersion?: string } | undefined {
  const roomId = item.metadata?.roomId;
  const resultId = item.metadata?.resultId;
  if (typeof roomId !== 'string' || !UUID.test(roomId) || typeof resultId !== 'string' || !UUID.test(resultId)) return undefined;
  // The exact legacy projection intentionally has no version discriminator. The
  // inbox adapter has already rejected extra or unsupported metadata fields.
  return { roomId, resultId, ...(typeof item.metadata?.contractVersion === 'string' ? { contractVersion: item.metadata.contractVersion } : {}) };
}

const baseStyles = StyleSheet.create({
  emptyWrap: { flexGrow: 1, minHeight: 580, alignItems: 'center', justifyContent: 'center', gap: 16 },
  emptyTitle: { fontFamily: 'InterBold', fontSize: 20, lineHeight: 28 },
  tabBar: { flexGrow: 0, borderRadius: 999 },
  tabs: { flexGrow: 1, flexDirection: 'row', padding: 4 },
  tab: { flexGrow: 1, minHeight: 36, paddingHorizontal: 16, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: 'InterSemiBold', fontSize: 14, lineHeight: 20 },
  empty: { fontFamily: 'InterRegular', fontSize: 14, textAlign: 'center', paddingVertical: 32 },
  section: { gap: 4 },
  sectionTitle: { fontFamily: 'InterSemiBold', fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 4 },
  pill: { minHeight: 40, minWidth: 84, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pillHalf: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: 24, paddingHorizontal: 8, paddingVertical: 8 },
  pillFull: { flex: 0, alignSelf: 'stretch', paddingHorizontal: 16 },
  pillText: { fontFamily: 'InterSemiBold', fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
