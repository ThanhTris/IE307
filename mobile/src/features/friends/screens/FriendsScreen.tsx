import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import type { ErrorCode, Friend, InboxItem, SocialIdentity } from '../../../data/api/contracts';
import { describeError, shouldOfferHelp } from '../../../shared/errors/describeError';
import { recordLastFailure } from '../../../shared/errors/incident';
import { httpStatusOf } from '../../../shared/errors/errorReport';
import { useHelp } from '../../../shared/help/HelpContext';
import { useInboxBadge } from '../../../shared/lib/inboxBadge';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, AppIcon, IconBadge, DialogActions, FormField, SkeletonBlock, type AppIconName, LoadingState, SheetDialog, StatusNotice, ApiFeatureFrame, SwipeToDeleteRow } from '../../../shared/ui';
import type { InboxRepository } from '../../inbox/services/inboxRepository';
import type { FriendCodeOwner, SocialRepository } from '../services/socialRepository';
import { ToastNotice, useToast } from '../../../shared/ui/feedback/Toast';
import { FriendRequestRow } from '../components/FriendRequestRow';
import { useTextScale } from '../../../shared/lib/textScale';
import { formatFriendCode, parseFriendCode } from '../../../shared/lib/friendCode';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

type Props = {
  repository: SocialRepository;
  inboxRepository?: InboxRepository;
  onNavigate: (path: string) => void;
  onHome: () => void;
  onAuthExpired?: () => void;
  /** Set when opened from the lobby so Back returns there. */
  onBack?: () => void;
  /** Pre-filled search, e.g. a friend code from a shared link. */
  initialSearch?: string;
};
type PendingAction = { kind: 'unfriend'; friend: Friend } | null;

export function FriendsScreen({ repository, inboxRepository, onNavigate, onHome, onAuthExpired, onBack, initialSearch = '' }: Props) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const help = useHelp();
  const { large: largeText, huge, v, h, box } = useTextScale();
  const rowRoom = { minHeight: v(64), paddingVertical: v(10), gap: h(12), rowGap: v(10) };
  const [identity, setIdentity] = useState<SocialIdentity | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [incoming, setIncoming] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [loadFailures, setLoadFailures] = useState(0);
  const [inboxError, setInboxError] = useState('');
  const [inboxFailures, setInboxFailures] = useState(0);
  // A shared link fills the box with the code in its two groups.
  const [search, setSearch] = useState(() => formatFriendCode(initialSearch.trim().toUpperCase()));
  const [copied, setCopied] = useState(false);
  const [action, setAction] = useState<PendingAction>(null);
  // The swiped row stays out until the confirm dialog is answered: true removes it, false slides it back.
  const swipeAnswer = useRef<((removed: boolean) => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageDetail, setMessageDetail] = useState<string>();
  // Result of the last action: green for a done add/delete, red for a server problem.
  const [messageTone, setMessageTone] = useState<'success' | 'error'>('error');
  const lock = useRef(false);
  const toast = useToast();
  const { syncFriends, revision } = useInboxBadge();
  const seenRevision = useRef(revision);
  // Who a typed friend code belongs to: undefined = looking it up, null = no such code.
  const [owner, setOwner] = useState<{ code: string; value: FriendCodeOwner | null | undefined }>();
  const query = normalizeSearch(search);
  const visibleFriends = query
    ? friends.filter(friend => normalizeSearch(`${friend.displayName} ${friend.friendCode} ${formatFriendCode(friend.friendCode)}`).includes(query))
    : friends;

  const load = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    setInboxError('');
    try {
      const [who, list, inbox] = await Promise.all([
        repository.getIdentity(),
        repository.listFriends(),
        inboxRepository?.list(),
      ]);
      if (!who.ok) {
        if (who.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
        setIdentity(null); setFriends([]); setError(who.error.messageKey); setLoadFailures(count => count + 1);
        recordLastFailure({ errorCode: who.error.messageKey, httpStatus: httpStatusOf(who.error), screen: 'friends', action: 'load', occurredAt: new Date().toISOString() });
      } else if (!list.ok) {
        if (list.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
        setIdentity(who.data); setFriends([]); setError(list.error.messageKey); setLoadFailures(count => count + 1);
        recordLastFailure({ errorCode: list.error.messageKey, httpStatus: httpStatusOf(list.error), screen: 'friends', action: 'list_friends', occurredAt: new Date().toISOString() });
      } else {
        setIdentity(who.data);
        setFriends(list.data);
        setLoadFailures(0);
        if (inbox) {
          if (inbox.ok) { setIncoming(inbox.data.items.filter(item => item.type === 'friend_invite')); setInboxFailures(0); }
          else { setIncoming([]); setInboxError(inbox.error.messageKey); setInboxFailures(count => count + 1); }
        } else { setIncoming([]); setInboxFailures(0); }
      }
    } catch {
      setIdentity(null);
      setFriends([]);
      setIncoming([]);
      setError('NETWORK_ERROR');
      setLoadFailures(count => count + 1);
      recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'friends', action: 'load', occurredAt: new Date().toISOString() });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [inboxRepository, onAuthExpired, repository]);

  // A friend request arrived or was accepted while this list is open: refresh it.
  useEffect(() => {
    if (revision === seenRevision.current) return;
    seenRevision.current = revision;
    if (!lock.current) void load(true);
  }, [revision, load]);

  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const run = async (job: () => Promise<boolean>, okMessage: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    setMessageDetail(undefined);
    try {
      if (await job()) { setMessage(okMessage); setMessageDetail(undefined); setMessageTone('success'); await load(true); }
    } catch {
      setMessage('Không kết nối được máy chủ'); setMessageDetail('Hãy tải lại trước khi thử tiếp.'); setMessageTone('error');
      recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'friends', action: 'friend_action', occurredAt: new Date().toISOString() });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const invite = (code: string, name: string) => run(async () => {
    const result = await repository.invite({ friendCode: code });
    if (!result.ok) {
      if (result.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return false; }
      setMessage(`Chưa hoàn tất · ${errorMessage(result.error.messageKey)}`); setMessageTone('error');
      recordLastFailure({ errorCode: result.error.messageKey, httpStatus: httpStatusOf(result.error), screen: 'friends', action: 'invite_friend', occurredAt: new Date().toISOString() });
      return false;
    }
    setSearch('');
    // Said straight away (not through the shared message state) so it always shows.
    toast?.show({ title: 'Đã gửi lời mời kết bạn', message: `${name} cần đồng ý lời mời của bạn.`, tone: 'success' });
    return true;
  }, '');
  const answerSwipe = (removed: boolean) => {
    swipeAnswer.current?.(removed);
    swipeAnswer.current = null;
  };
  const askUnfriend = (friend: Friend) => new Promise<boolean>(resolve => {
    answerSwipe(false);
    swipeAnswer.current = resolve;
    setAction({ kind: 'unfriend', friend });
  });
  const closeUnfriend = () => {
    if (busy) return;
    setAction(null);
    answerSwipe(false);
  };

  const confirm = () => {
    if (action?.kind !== 'unfriend') return;
    const friend = action.friend;
    setAction(null);
    const answer = swipeAnswer.current;
    swipeAnswer.current = null;
    let removed = false;
    void run(async () => {
      const result = await repository.removeFriend(friend.friendUserId);
      if (!result.ok) {
        if (result.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return false; }
        setMessage(`Chưa hoàn tất · ${errorMessage(result.error.messageKey)}`); setMessageTone('error');
        recordLastFailure({ errorCode: result.error.messageKey, httpStatus: httpStatusOf(result.error), screen: 'friends', action: 'remove_friend', occurredAt: new Date().toISOString() });
        return false;
      }
      removed = true;
      return true;
    }, 'Đã xóa khỏi danh sách bạn bè.').finally(() => answer?.(removed));
  };

  const answerIncoming = async (item: InboxItem, kind: 'accept' | 'reject') => {
    if (!inboxRepository || lock.current) return;
    const invitationId = item.metadata?.invitationId;
    if (typeof invitationId !== 'string') { setMessage('Lời mời này không còn hợp lệ. Hãy tải lại.'); setMessageTone('error'); return; }
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = kind === 'accept'
        ? await inboxRepository.acceptFriend(invitationId)
        : await inboxRepository.rejectFriend(invitationId);
      if (!result.ok) {
        if (result.error.messageKey === 'AUTH_REQUIRED' && onAuthExpired) { onAuthExpired(); return; }
        setMessage(errorMessage(result.error.messageKey)); setMessageTone('error');
        recordLastFailure({ errorCode: result.error.messageKey, httpStatus: httpStatusOf(result.error), screen: 'friends', action: `friend_${kind}`, occurredAt: new Date().toISOString() });
        await load(true);
        return;
      }
      if (kind === 'accept') syncFriends();
      inboxRepository.markHandled(item.eventId);
      await load(true);
    } catch {
      setMessage('Chưa rõ máy chủ đã nhận thao tác chưa. Tải lại danh sách để kiểm tra.'); setMessageTone('error');
      recordLastFailure({ errorCode: 'NETWORK_ERROR', screen: 'friends', action: `friend_${kind}`, occurredAt: new Date().toISOString() });
      await load(true);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const copyCode = () => {
    if (!identity?.friendCode) return;
    void Clipboard.setStringAsync(identity.friendCode).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const shareLink = async () => {
    if (!identity?.friendCode) return;
    let link = '';
    try { link = Linking.createURL('/friends', { queryParams: { code: identity.friendCode } }); } catch { /* no link available */ }
    try {
      await Share.share({ message: `Kết bạn với mình trên Gì Cũng Được! Mã bạn bè: ${identity.friendCode}${link ? `\n${link}` : ''}` });
    } catch {
      setMessage('Chưa mở được chia sẻ'); setMessageDetail('Bạn có thể sao chép mã ở thẻ bên dưới.'); setMessageTone('error');
    }
  };
  const codeQuery = parseFriendCode(search);
  const newFriendCode = codeQuery && codeQuery !== identity?.friendCode && !friends.some(friend => friend.friendCode === codeQuery) ? codeQuery : '';
  const lookup = repository.lookupFriendCode;
  useEffect(() => {
    if (!newFriendCode || !lookup) return;
    let active = true;
    const timer = setTimeout(() => {
      setOwner({ code: newFriendCode, value: undefined });
      void lookup(newFriendCode).then(result => { if (active) setOwner({ code: newFriendCode, value: result.ok ? result.data : undefined }); }).catch(() => { if (active) setOwner({ code: newFriendCode, value: undefined }); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [newFriendCode, lookup]);
  const found = newFriendCode && owner?.code === newFriendCode ? owner.value : undefined;
  const lookingUp = Boolean(newFriendCode && lookup && (owner?.code !== newFriendCode || owner.value === undefined));

  const avatarTint = (name: string) => avatarColors[(name.charCodeAt(0) || 0) % avatarColors.length]!;
  const emptyTitle = friends.length === 0 && !query ? 'Chưa có bạn bè' : 'Không tìm thấy bạn';
  const emptyHint = friends.length === 0 && !query ? 'Nhập mã bạn bè ở ô tìm kiếm để kết bạn.' : 'Thử tên khác, hoặc nhập đủ mã 8 ký tự để kết bạn.';

  return (
    <ApiFeatureFrame active="friends" title="Bạn bè" onNavigate={onNavigate} onHome={onHome} onBack={onBack}>
      <View style={[styles.content, { gap: v(20) }]}>
        {!onBack ? <Text accessibilityRole="header" style={[styles.pageTitle, { color: colors.text }]}>Bạn bè</Text> : null}
        <View style={[styles.search, box(48), { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <AppIcon name="search" size={20} color={colors.muted} />
          <View style={styles.searchField}><FormField hideLabel label="Tìm bạn hoặc nhập mã bạn bè" value={search} onChangeText={setSearch} autoCorrect={false} autoCapitalize="none" placeholder={huge ? 'Tên hoặc mã' : largeText ? 'Tên hoặc mã bạn' : 'Tìm bạn hoặc nhập mã bạn bè'} colors={colors} inputStyle={styles.searchInput} /></View>
          {search ? <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm kiếm" hitSlop={8} onPress={() => setSearch('')} style={[styles.clear, { backgroundColor: colors.soft }]}>
            <AppIcon name="close" size={14} color={colors.text} />
          </Pressable> : null}
        </View>

        {identity?.friendCode ? <View style={styles.myCode}>
          <Text numberOfLines={largeText ? undefined : 1} style={[styles.myCodeText, { color: colors.muted }]}>
            Mã của bạn:{largeText ? '\n' : ' '}<Text selectable style={[styles.myCodeValue, { color: colors.text }]}>{formatFriendCode(identity.friendCode)}</Text>
          </Text>
          <IconAction label={copied ? 'Đã sao chép mã' : 'Sao chép mã'} icon={copied ? 'check' : 'copy'} tint={copied ? colors.primary : colors.text} onPress={copyCode} colors={colors} />
          <IconAction label="Chia sẻ link kết bạn" icon="share" tint={colors.text} onPress={() => { void shareLink(); }} colors={colors} />
        </View> : null}

        {newFriendCode ? found === null ? <View style={styles.empty}>
          <IconBadge size={56} iconSize={26} name="search" color={colors.primary} backgroundColor={colors.warm} style={styles.emptyIcon} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Không tìm thấy mã này</Text>
          <Text style={[styles.emptyHint, !largeText && styles.emptyHintNarrow, { color: colors.muted }]}>Kiểm tra lại mã bạn bè rồi thử lại.</Text>
        </View> : <View style={[styles.row, box(64, 8), rowRoom, largeText && styles.rowLarge]}>
          <View style={[styles.avatar, { backgroundColor: found ? avatarTint(found.displayName) : colors.warm }]}>
            {found ? <Text style={[styles.avatarText, { color: AVATAR_INK }]}>{initialFrom(found.displayName)}</Text> : <AppIcon name="inviteUser" size={20} color={colors.primary} />}
          </View>
          <View style={styles.rowCopy}>
            {lookingUp ? <SkeletonBlock width="55%" height={16} colors={colors} /> : <Text numberOfLines={largeText ? undefined : 1} style={[styles.name, { color: colors.text }]}>{found?.displayName ?? formatFriendCode(newFriendCode)}</Text>}
            <Text numberOfLines={largeText ? undefined : 1} style={[styles.caption, { color: colors.muted }]}>{found?.self ? 'Đây là mã của bạn' : found?.alreadyFriends ? 'Đã là bạn bè' : `Mã bạn bè · ${formatFriendCode(newFriendCode)}`}</Text>
          </View>
          {found?.self || found?.alreadyFriends ? null : <RowAction below={largeText}><PillButton label="Kết bạn" below={largeText} onPress={() => { void invite(newFriendCode, found?.displayName ?? newFriendCode); }} disabled={busy || lookingUp} colors={colors} /></RowAction>}
        </View> : null}

        {loading ? <LoadingState label="Đang tải bạn bè" colors={colors} /> : null}
        {!loading && error ? <StatusNotice title="Chưa tải được bạn bè" message={errorMessage(error)} tone="error" actionLabel="Thử lại" onAction={() => { void load(true); }}
          onHelp={help && shouldOfferHelp(error as ErrorCode, loadFailures) ? () => help.open({ errorCode: error as ErrorCode, screen: 'friends', action: 'load', occurredAt: new Date().toISOString() }) : undefined}
          colors={colors} /> : null}
        {inboxError && !loading && !error ? <StatusNotice title="Không tải được lời mời" message={errorMessage(inboxError)} tone="error" actionLabel="Tải lại" onAction={() => { void load(true); }}
          onHelp={help && shouldOfferHelp(inboxError as ErrorCode, inboxFailures) ? () => help.open({ errorCode: inboxError as ErrorCode, screen: 'friends', action: 'list_invites', occurredAt: new Date().toISOString() }) : undefined}
          colors={colors} /> : null}

        {!loading && !error && incoming.length > 0 ? <View style={[styles.section, { gap: v(4) }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.muted }]}>{`Lời mời kết bạn · ${incoming.length}`}</Text>
          {incoming.map(item => <FriendRequestRow key={item.eventId} colors={colors} name={item.title}
            caption={`${item.body.charAt(0).toLocaleUpperCase('vi')}${item.body.slice(1)} · ${shortAgo(item.createdAt)}`}
            avatar={<View style={[styles.avatar, { backgroundColor: avatarTint(item.title) }]}><Text style={[styles.avatarText, { color: AVATAR_INK }]}>{initialFrom(item.title)}</Text></View>}
            actions={<>
              <PillButton label="Từ chối" variant="secondary" half={largeText} onPress={() => { void answerIncoming(item, 'reject'); }} disabled={busy} colors={colors} />
              <PillButton label="Đồng ý" half={largeText} onPress={() => { void answerIncoming(item, 'accept'); }} disabled={busy} colors={colors} />
            </>} />)}
        </View> : null}

        {!loading && !error ? <View style={[styles.section, { gap: v(4) }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.muted }]}>{query ? `Kết quả · ${visibleFriends.length}` : `Bạn bè · ${friends.length}`}</Text>
          {visibleFriends.length === 0 ? (newFriendCode ? null : <View style={styles.empty}>
            <IconBadge size={56} iconSize={26} name={friends.length === 0 && !query ? 'friends' : 'search'} color={colors.primary} backgroundColor={colors.warm} style={styles.emptyIcon} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{emptyTitle}</Text>
            <Text style={[styles.emptyHint, !largeText && styles.emptyHintNarrow, { color: colors.muted }]}>{emptyHint}</Text>
          </View>) : visibleFriends.map(friend => (
            <SwipeToDeleteRow key={friend.id} accessibilityLabel={`Xóa ${friend.displayName}`} disabled={busy} onDelete={() => askUnfriend(friend)} colors={colors}>
              <View style={[styles.row, box(64, 8), rowRoom, largeText && styles.rowLarge]}>
                <View style={[styles.avatar, { backgroundColor: avatarTint(friend.displayName) }]}><Text style={[styles.avatarText, { color: AVATAR_INK }]}>{initialFrom(friend.displayName)}</Text></View>
                <View style={styles.rowCopy}><Text numberOfLines={largeText ? undefined : 1} style={[styles.name, { color: colors.text }]}>{friend.displayName}</Text></View>
                <RowAction below={largeText}><PillButton label="Rủ ăn" below={largeText} onPress={() => onNavigate(`/room/setup?invite=${encodeURIComponent(friend.friendUserId)}`)} disabled={busy} colors={colors} /></RowAction>
              </View>
            </SwipeToDeleteRow>
          ))}
        </View> : null}
        {message ? <ToastNotice title={message} message={messageDetail} tone={messageTone} /> : null}
      </View>

      <SheetDialog visible={action !== null} title={`Xóa ${action?.friend.displayName ?? 'bạn'} khỏi bạn bè?`} presentation="dialog" showHandle={false} showClose={false} onClose={closeUnfriend} colors={colors}>
        <Text style={[styles.dialogText, { color: colors.muted }]}>Hai bạn sẽ không còn trong danh sách bạn bè của nhau. Phòng đang chơi không bị ảnh hưởng.</Text>
        <DialogActions>
          <AppButton label="Hủy" variant="secondary" disabled={busy} onPress={closeUnfriend} colors={colors} singleLine />
          <AppButton label="Xác nhận xóa bạn" variant="danger" onPress={confirm} loading={busy} colors={colors} singleLine />
        </DialogActions>
      </SheetDialog>
    </ApiFeatureFrame>
  );
}

const avatarColors = ['#FDE7C8', '#D9F2DD', '#DCEBFF', '#F7DCEB', '#E9E1FB', '#FFF1B8'];
/** The avatar tints stay pastel in dark mode too, so their letter keeps the light theme's dark ink. */
const AVATAR_INK = '#043B22';

function IconAction({ label, icon, tint, onPress, disabled, colors }: { label: string; icon: AppIconName; tint: string; onPress: () => void; disabled?: boolean; colors: ReturnType<typeof useShellTheme>['colors'] }) {
  const styles = useScaledStyles(baseStyles);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} hitSlop={4} onPress={onPress}
    style={({ pressed }) => [styles.iconAction, { backgroundColor: pressed ? colors.soft : 'transparent', opacity: disabled ? 0.5 : 1 }]}>
    <AppIcon name={icon} size={20} color={tint} />
  </Pressable>;
}

function PillButton({ label, accessibilityLabel, onPress, disabled, variant = 'primary', half, below, colors }: { label: string; accessibilityLabel?: string; onPress: () => void; disabled?: boolean; variant?: 'primary' | 'secondary'; /** Half of a full-width pair (large text). */ half?: boolean; /** On its own line, aligned with the name (large text). */ below?: boolean; colors: ReturnType<typeof useShellTheme>['colors'] }) {
  const styles = useScaledStyles(baseStyles);
  const { box } = useTextScale();
  const primary = variant === 'primary';
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.pill, box(36), half && styles.pillHalf, box(48, 8), below && styles.pillBelow, box(44), { backgroundColor: primary ? colors.primary : colors.soft, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}>
    <Text numberOfLines={half || below ? undefined : 1} style={[styles.pillText, { color: primary ? colors.onPrimary : colors.text }]}>{label}</Text>
  </Pressable>;
}

/** With large text a row's button drops to its own line under the name. */
function RowAction({ below, children }: { below: boolean; children: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  return below ? <View style={styles.belowName}>{children}</View> : <>{children}</>;
}

function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function shortAgo(value: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60_000));
  if (minutes < 1) return 'vừa xong';
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} giờ` : `${Math.floor(hours / 24)} ngày`;
}

function initialFrom(value: string): string {
  return value.trim().charAt(0).toLocaleUpperCase() || '•';
}

export function errorMessage(key: string): string {
  return describeError({ messageKey: key as ErrorCode }).message;
}

const baseStyles = StyleSheet.create({
  content: { gap: 20 },
  pageTitle: { fontFamily: 'InterBold', fontSize: 30, lineHeight: 40 },
  search: { minHeight: 48, borderWidth: 1, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 8 },
  searchField: { flex: 1 },
  searchInput: { backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: 0, minHeight: 44, fontSize: 15 },
  clear: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  myCode: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -8 },
  myCodeText: { flex: 1, fontFamily: 'InterRegular', fontSize: 14, lineHeight: 20 },
  myCodeValue: { fontFamily: 'InterSemiBold', letterSpacing: 1 },
  section: { gap: 4 },
  sectionTitle: { fontFamily: 'InterSemiBold', fontSize: 13, lineHeight: 20, marginBottom: 4 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rowCopy: { flex: 1, minWidth: 0, gap: 6 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: 'InterSemiBold', fontSize: 17, lineHeight: 24 },
  name: { fontFamily: 'InterSemiBold', fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: 'InterRegular', fontSize: 12, lineHeight: 18 },
  pill: { minHeight: 36, minWidth: 72, paddingHorizontal: 14, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pillHalf: { flex: 1, minWidth: 0, minHeight: 48, borderRadius: 24, paddingHorizontal: 8, paddingVertical: 8 },
  pillBelow: { minHeight: 44, borderRadius: 22 },
  // Indented by the avatar and the row gap, so the button lines up with the name.
  belowName: { width: '100%', paddingLeft: 56, alignItems: 'flex-start' },
  rowLarge: { flexWrap: 'wrap' },
  pillText: { fontFamily: 'InterSemiBold', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  iconAction: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dialogText: { fontFamily: 'InterRegular', fontSize: 14, lineHeight: 20 },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 32 },
  emptyIcon: { marginBottom: 6 },
  emptyTitle: { fontFamily: 'InterSemiBold', fontSize: 16, lineHeight: 22 },
  emptyHint: { fontFamily: 'InterRegular', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  emptyHintNarrow: { maxWidth: 280 },
});
