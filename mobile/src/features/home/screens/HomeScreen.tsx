import { useCallback, useRef, useState } from 'react';
import { ReturnToRoomCard } from '../../rooms/components/ReturnToRoomCard';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import type { RoomSnapshot, SessionUser } from '../../../data/api/contracts';
import { useInboxBadge } from '../../../shared/lib/inboxBadge';
import { FailureNotice } from '../../../shared/ui/feedback/FailureNotice';
import { describeError } from '../../../shared/errors/describeError';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { AppBottomNavigation, AppButton, AppHeader, AppIcon, AvatarRow, AvatarRowSkeleton, BrandBanner, FormField, LoadingState, SheetDialog, StatusNotice } from '../../../shared/ui';
import { radii, spacing, typography } from '../../../shared/theme/tokens';
import { useRead } from '../../rooms/hooks/useRoomEntry';
import { validDisplayName, type RoomEntryReceipt, type RoomEntryRepository } from '../../rooms/services/roomEntry';
import type { SessionIssue, SessionStatus } from '../../rooms/services/sessionState';
import { useHomeRoom } from '../hooks/useHomeRoom';
import { GuestSessionExpiredScreen } from './GuestSessionExpiredScreen';
import { CONTAINER_STYLE, CONTAINER_GUTTER } from '../../../shared/ui/layout/ScreenContainer';
import { useTextScale } from '../../../shared/lib/textScale';
import { QuickFriendsList } from '../components/QuickFriendsList';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export type HomeLiveSession = {
  status: SessionStatus;
  issue: SessionIssue;
  user: SessionUser | null;
  lastKnownGuest?: boolean;
  isInitializing: boolean;
  ensureSession: (displayName: string) => Promise<boolean>;
  restoreSession: () => Promise<boolean>;
  logout: () => Promise<boolean>;
};

export type HomeScreenProps = {
  repository: RoomEntryRepository;
  liveSession: HomeLiveSession;
  activeRoom?: RoomEntryReceipt | null;
  /** Back into the account's last room (lobby or round 1) after a dropped connection (ADR-027). */
  onReturnToRoom?: (room: RoomSnapshot) => void;
  roomRevision?: number;
  onCreate: () => void;
  onJoin: () => void;
  onResume: () => void;
  onFriends?: () => void;
  /** Quick room with one friend: setup opens with that friend invited. */
  onQuickInvite?: (friendUserId: string) => void;
  onHistory?: () => void;
  onInbox?: () => void;
  onProfile?: () => void;
  onSignIn?: () => void;
  /** Opens sign-in from a guest card; unlike onSignIn it keeps the guest session until the person signs in. */
  onGuestSignIn?: () => void;
  onTutorial?: () => void;
};


export function HomeScreen({ repository, liveSession, activeRoom, onReturnToRoom, roomRevision, onCreate, onJoin, onResume, onFriends, onQuickInvite, onHistory, onInbox, onProfile, onSignIn, onGuestSignIn, onTutorial }: HomeScreenProps) {
  const homeStyles = useScaledStyles(baseHomeStyles);
  const { colors, dark } = useShellTheme();
  const { unread: unreadInbox } = useInboxBadge();
  const { textStyle } = useAppFonts();
  const insets = useSafeAreaInsets();
  const { large, huge, box } = useTextScale();
  const [dismissedExpiry, setDismissedExpiry] = useState<HomeLiveSession>();
  const [panel, setPanel] = useState<string>();
  const [guestDestination, setGuestDestination] = useState<'create' | 'join'>();
  const [guestName, setGuestName] = useState('');
  const [guestError, setGuestError] = useState('');
  const [guestBusy, setGuestBusy] = useState(false);
  const guestLock = useRef(false);
  const sessionUser = liveSession.user;
  const isGuest = sessionUser?.isGuest === true;
  // While a launch without network cannot confirm the session, only a known account gets the account-only controls.
  const hasAccountUi = sessionUser ? !isGuest : liveSession.lastKnownGuest === false;
  const sessionLoading = liveSession.isInitializing;
  const sessionReady = !!sessionUser && !sessionLoading && liveSession.status === 'active' && liveSession.issue === 'none';
  const room = useHomeRoom(repository, activeRoom, sessionUser?.id, sessionReady, roomRevision);
  // A failed server call is a toast, never a block on the page. Tạo phòng and Tham gia phòng stay tappable and
  // try again, so nothing is stuck once the toast has gone.
  const sessionUnreachable = !sessionLoading && !sessionReady
    && (liveSession.issue === 'restore-unavailable' || liveSession.issue === 'session-recovery-required');
  const roomCheckFailed = sessionReady && !!room.error && !room.unavailable;
  const [retries, setRetries] = useState(0);
  const retryLock = useRef(false);
  const [retryBusy, setRetryBusy] = useState(false);
  // Bumped when the person opens another screen, so a slow retry cannot push Create/Join over it later.
  const entryEpoch = useRef(0);
  const retrySession = async () => {
    if (retryLock.current) return false;
    retryLock.current = true;
    setRetryBusy(true);
    try {
      const restored = await liveSession.restoreSession();
      if (!restored) setRetries(count => count + 1);
      return restored;
    } finally {
      retryLock.current = false;
      setRetryBusy(false);
    }
  };
  const retryRoom = () => {
    setRetries(count => count + 1);
    room.retry();
  };
  const loadFriends = useCallback(async () => {
    if (!sessionUser) return { ok: false as const, error: { messageKey: 'AUTH_REQUIRED' as const } };
    return repository.listFriends();
  }, [repository, sessionUser]);
  const friends = useRead(loadFriends, sessionReady && !isGuest && !guestDestination, roomRevision);
  const leaving = (open: () => void) => () => { entryEpoch.current += 1; open(); };
  const openFriends = leaving(onFriends ?? (() => setPanel('Bạn bè')));
  const openInbox = leaving(onInbox ?? (() => setPanel('Thông báo')));
  const openHistory = leaving(onHistory ?? (() => setPanel('Lịch sử')));
  const openProfile = leaving(onProfile ?? (() => setPanel('Cá nhân')));
  const closeGuestSheet = () => {
    if (guestBusy) return;
    setGuestDestination(undefined);
    setGuestError('');
    setGuestName('');
  };
  const openEntry = (destination: 'create' | 'join') => {
    if (entryDisabled) return;
    if (roomCheckFailed) {
      retryRoom();
      return;
    }
    if (sessionUnreachable) {
      const epoch = entryEpoch.current;
      void retrySession().then(restored => {
        if (restored && !activeRoom && epoch === entryEpoch.current) (destination === 'create' ? onCreate : onJoin)();
      });
      return;
    }
    if (sessionReady) {
      (destination === 'create' ? onCreate : onJoin)();
      return;
    }
    if (liveSession.issue === 'no-session') {
      setGuestDestination(destination);
      setGuestError('');
    }
  };
  const startGuest = async () => {
    if (guestLock.current) return;
    if (!validDisplayName(guestName)) {
      setGuestError('Tên cần từ 1 đến 24 ký tự.');
      return;
    }
    guestLock.current = true;
    setGuestBusy(true);
    setGuestError('');
    try {
      const ready = await liveSession.ensureSession(guestName.trim());
      if (!ready) {
        setGuestError('Chưa tạo được phiên. Kiểm tra trạng thái bên dưới trước khi thử lại.');
        return;
      }
      const destination = guestDestination;
      setGuestDestination(undefined);
      setGuestName('');
      if (destination === 'create') onCreate();
      else if (destination === 'join') onJoin();
    } catch {
      setGuestError('Chưa tạo được phiên. Hãy kiểm tra kết nối rồi thử lại.');
    } finally {
      guestLock.current = false;
      setGuestBusy(false);
    }
  };
  const revokedWasAccount = liveSession.user?.isGuest === false || liveSession.lastKnownGuest === false;
  // The states below need a reset by the person, so they stay on the page with their action
  // (docs/design/FEEDBACK_TOAST_NOTIFICATION.md). Connection errors are toasts, see `sessionUnreachable`.
  const sessionNotice = !liveSession.isInitializing && !sessionReady
    ? liveSession.issue === 'no-session'
      ? <StatusNotice title="Chưa có phiên" message="Chọn Tạo phòng hoặc Tham gia phòng để bắt đầu với tên của bạn." colors={colors} />
      : sessionUnreachable
        ? <ToastNotice title={liveSession.issue === 'restore-unavailable' ? 'Chưa kết nối được máy chủ' : 'Cần mở lại phiên làm việc'} message="Kiểm tra mạng rồi thử lại." tone="error" actionLabel="Thử lại" onAction={() => { void retrySession(); }} triggerKey={retries} />
        : liveSession.issue === 'session-revoked' || liveSession.status === 'lost'
            ? revokedWasAccount && onSignIn
              ? <StatusNotice colors={colors} title="Phiên đăng nhập đã hết hạn" message="Đăng nhập lại để tiếp tục." actionLabel="Đăng nhập lại" onAction={onSignIn} tone="warning" />
              : <StatusNotice colors={colors} title="Phiên đăng nhập đã hết hạn" message="Bắt đầu lại để tiếp tục sử dụng ứng dụng." actionLabel="Bắt đầu lại" onAction={() => { void liveSession.logout(); }} tone="warning" />
            : liveSession.issue === 'storage-unavailable' || liveSession.issue === 'unknown-error'
              ? <StatusNotice colors={colors} title="Không đọc được phiên đã lưu" message="Bắt đầu lại để tiếp tục sử dụng ứng dụng." actionLabel="Bắt đầu lại" onAction={() => { void liveSession.logout(); }} tone="error" />
              : liveSession.issue === 'signup-uncertain' || liveSession.status === 'blocked'
                ? <StatusNotice colors={colors} title="Chưa xác nhận được lần tạo trước" message="Bắt đầu lại để tiếp tục mà không bị trùng tài khoản." actionLabel="Bắt đầu lại" onAction={() => { void liveSession.logout(); }} tone="error" />
                : null
    : null;
  const entryDisabled = sessionLoading
    || (!sessionReady && liveSession.issue !== 'no-session' && !sessionUnreachable)
    || (room.blocksEntry && !roomCheckFailed);
  const quickFriends = friends.data ?? [];
  const bottomTabs = [
    { id: 'home', label: 'Trang chủ', icon: 'home' as const, onPress: () => undefined },
    { id: 'friends', label: 'Bạn bè', icon: 'friends' as const, onPress: openFriends },
    { id: 'history', label: 'Lịch sử', icon: 'history' as const, onPress: openHistory },
    { id: 'profile', label: 'Cá nhân', icon: 'profile' as const, onPress: openProfile },
  ];

  if (liveSession.issue === 'session-revoked' && !liveSession.isInitializing && !revokedWasAccount && dismissedExpiry !== liveSession) {
    return <GuestSessionExpiredScreen onReset={liveSession.logout} onHome={() => setDismissedExpiry(liveSession)} />;
  }

  return <SafeAreaView testID="home-screen" edges={['top', 'left', 'right']} style={[homeStyles.root, { backgroundColor: colors.background }]}>
    <AppHeader colors={colors} onInbox={openInbox} inboxBadge={unreadInbox} showFriends={false} showInbox={hasAccountUi} showProfile={false} allowTitleWrap hideDivider hideBrandText={huge} brandTextStyle={textStyle(700)} />
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={homeStyles.content}>
      <FailureNotice destination="home" colors={colors} />
      {sessionNotice}
      {room.loading ? <LoadingState label="Đang kiểm tra phòng đã lưu" rows={1} colors={colors} /> : null}
      {room.active && room.data ? <StatusNotice title={`Phòng #${room.data.code}`} message="Bạn có thể tiếp tục phiên hiện tại." actionLabel="Quay lại phòng" onAction={onResume} colors={colors} /> : null}
      {room.error && room.unavailable ? <ToastNotice title="Không thể tiếp tục phòng đã lưu" message={describeError({ messageKey: room.error }).message} tone="info" /> : null}
      {roomCheckFailed ? <ToastNotice title="Chưa kiểm tra được phòng đã lưu" message={describeError({ messageKey: room.error! }).message} tone="error" actionLabel="Kiểm tra lại phòng" onAction={retryRoom} triggerKey={retries} /> : null}
      {room.data && !room.active ? <ToastNotice title={room.data.state === 'EXPIRED' ? 'Phòng đã hết hạn' : 'Phòng đã kết thúc'} message="Bạn có thể tạo hoặc tham gia một phòng khác." tone="info" /> : null}

      <View style={homeStyles.intro}>
        <Text accessibilityRole="header" style={[homeStyles.title, large && homeStyles.titleLarge, { color: colors.text }, textStyle(700)]}>{'Hôm nay\ncả nhóm ăn gì?'}</Text>
      </View>

      <BrandBanner colors={colors} dark={dark} titleTextStyle={textStyle(700)} illustrationSource={require('../../../../assets/brand/home/friends-dining-slot.png')} showIllustration={!huge} smallIllustration={large} />

      <View style={homeStyles.entryGroup}>
      <View style={[homeStyles.actions, large && homeStyles.actionsStacked]}>
        <AppButton
          testID="home-create-room-btn"
          label="Tạo phòng"
          onPress={() => openEntry('create')}
          disabled={entryDisabled}
          loading={retryBusy}
          icon="plus"
          iconSize={large ? 24 : 32}
          iconTintColor={colors.onPrimary}
          iconLayout={large ? 'inline' : 'stacked'}
          textStyle={{ fontSize: 18, lineHeight: 25, ...(large ? { paddingHorizontal: 0, flexShrink: 1, textAlign: 'left' } : { minHeight: 25 }), ...textStyle(700) }}
          style={[large ? [homeStyles.actionRow, box(64, 12)] : homeStyles.actionTile, { borderColor: colors.green }]}
          colors={colors}
        />
        <AppButton
          testID="home-join-room-btn"
          label="Tham gia phòng"
          variant="secondary"
          onPress={() => openEntry('join')}
          disabled={entryDisabled}
          loading={retryBusy}
          icon="join"
          iconSize={large ? 24 : 32}
          iconTintColor={colors.text}
          iconLayout={large ? 'inline' : 'stacked'}
          textStyle={{ fontSize: 18, lineHeight: 25, ...(large ? { paddingHorizontal: 0, flexShrink: 1, textAlign: 'left' } : { minHeight: 25 }), ...textStyle(700) }}
          style={[large ? [homeStyles.actionRow, box(64, 12)] : homeStyles.actionTile, { borderColor: colors.line }]}
          colors={colors}
        />
      </View>
      </View>
      {!activeRoom && onReturnToRoom ? <ReturnToRoomCard repository={repository} userId={sessionUser?.id} enabled={sessionReady} revision={roomRevision} onReturn={onReturnToRoom} /> : null}

      <View style={[homeStyles.quickCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <View style={homeStyles.quickHeading}>
          <AppIcon name="lightning" size={16} color={colors.text} />
          <Text style={[homeStyles.quickTitle, large && homeStyles.quickTitleLarge, { color: colors.text }, textStyle(700)]}>Kèo nhanh với bạn</Text>
          {hasAccountUi && !large ? <Pressable accessibilityRole="button" accessibilityLabel="Tất cả bạn bè" onPress={openFriends} style={homeStyles.allFriends}>
            <Text style={[homeStyles.allFriendsText, { color: colors.text }, textStyle(500)]}>{friends.data ? `Tất cả (${quickFriends.length}) ›` : 'Tất cả ›'}</Text>
          </Pressable> : null}
        </View>
        {isGuest || liveSession.lastKnownGuest === true ? <>
          <Text style={[homeStyles.emptyFriends, { color: colors.muted }, textStyle(400)]}>Đăng nhập để mở kèo nhanh với bạn bè.</Text>
          {onGuestSignIn ? <AppButton testID="home-guest-sign-in-btn" label="Đăng nhập" variant="secondary" onPress={onGuestSignIn} colors={colors} /> : null}
        </> : <>
        {friends.loading ? large ? <LoadingState label="Đang tải bạn bè" colors={colors} /> : <AvatarRowSkeleton label="Đang tải bạn bè" colors={colors} /> : null}
        {friends.error ? <>
          <ToastNotice title="Chưa tải được bạn bè" message={describeError({ messageKey: friends.error }).message} tone="error" />
          <AppButton label="Tải lại bạn bè" variant="text" onPress={friends.retry} colors={colors} />
        </> : null}
        {friends.data && sessionReady && quickFriends.length === 0 ? <Text style={[homeStyles.emptyFriends, { color: colors.muted }, textStyle(400)]}>Mời bạn để bắt đầu kèo nhanh.</Text> : null}
        {sessionReady && !friends.loading && !friends.error ? large
          ? <QuickFriendsList friends={quickFriends.map(friend => ({ id: friend.friendUserId, label: friend.displayName }))} total={friends.data ? quickFriends.length : undefined} onSelect={onQuickInvite} onAll={openFriends} onAdd={openFriends} textStyle={textStyle} colors={colors} />
          : <AvatarRow items={quickFriends.slice(0, 4).map(friend => ({ id: friend.friendUserId, label: friend.displayName }))} onAdd={openFriends} onSelect={onQuickInvite} labelTextStyle={textStyle(600)} colors={colors} /> : null}
        </>}
      </View>

      {sessionLoading ? <LoadingState label="Đang khôi phục phiên" rows={1} colors={colors} /> : null}
    </ScrollView>
    <AppBottomNavigation items={bottomTabs} activeId="home" bottomInset={insets.bottom} labelTextStyle={textStyle(500)} colors={colors} />
    <SheetDialog visible={!!guestDestination} title={guestDestination === 'join' ? 'Đặt tên để vào phòng' : 'Đặt tên để tạo phòng'} onClose={closeGuestSheet} colors={colors}>
      <FormField label="Tên khách" value={guestName} onChangeText={value => { setGuestName(value); setGuestError(''); }} editable={!guestBusy} placeholder="Mọi người gọi bạn là…" helperText="1–24 ký tự" colors={colors} />
      {guestError ? <ToastNotice title={guestError} tone="error" /> : null}
      <AppButton label={guestDestination === 'join' ? 'Tiếp tục vào phòng' : 'Tiếp tục tạo phòng'} onPress={() => { void startGuest(); }} loading={guestBusy} colors={colors} />
      {(liveSession.issue === 'signup-uncertain' || liveSession.issue === 'storage-unavailable' || liveSession.issue === 'unknown-error' || liveSession.status === 'blocked')
        ? <AppButton label="Bắt đầu lại" variant="danger" disabled={guestBusy} onPress={() => { void liveSession.logout(); setGuestError(''); }} colors={colors} />
        : null}
    </SheetDialog>
    <SheetDialog visible={!!panel} title={panel ?? 'Thông tin'} onClose={() => setPanel(undefined)} colors={colors}>
      <Text style={[homeStyles.dialogBody, { color: colors.text }, textStyle(500)]}>Tính năng này đang được hoàn thiện.</Text>
      {panel === 'Cá nhân' && onTutorial ? <AppButton label="Xem lại hướng dẫn" onPress={() => { setPanel(undefined); onTutorial(); }} colors={colors} /> : null}
    </SheetDialog>
  </SafeAreaView>;
}


const baseHomeStyles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, padding: CONTAINER_GUTTER, paddingTop: spacing.xs, paddingBottom: spacing.xxl, gap: spacing.xxl, ...CONTAINER_STYLE },
  modeLabel: { alignSelf: 'flex-start', overflow: 'hidden', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.pill, fontSize: 12, lineHeight: 18 },
  intro: { gap: spacing.sm },
  title: { fontSize: 36, lineHeight: 44, fontWeight: '700' },
  titleLarge: { fontSize: 28, lineHeight: 36 },
  entryGroup: { gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.lg, alignItems: 'stretch' },
  actionsStacked: { flexDirection: 'column', gap: spacing.md },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: spacing.md, minHeight: 64, borderRadius: radii.xl, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  actionTile: { flex: 1, minWidth: 0, aspectRatio: 1, minHeight: 0, maxHeight: 200, borderRadius: radii.xl, padding: spacing.md },
  // The 48dp heading already gives air above the title, so the top padding is smaller than the bottom one.
  quickCard: { borderWidth: 1.5, borderRadius: radii.xl, paddingHorizontal: spacing.xl, paddingTop: spacing.sm, paddingBottom: spacing.xl, gap: spacing.sm },
  quickHeading: { minHeight: 48, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  quickTitle: { flex: 1, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  quickTitleLarge: { fontSize: 15, lineHeight: 21 },
  allFriends: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.xs },
  allFriendsText: { fontSize: 12, lineHeight: 18 },
  emptyFriends: { ...typography.body },
  dialogBody: { ...typography.body },
});
