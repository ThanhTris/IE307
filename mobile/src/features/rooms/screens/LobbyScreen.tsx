import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import type { ErrorCode, Friend, RoomSnapshot } from '../../../data/api';
import { AppButton, AppIcon, DialogActions, IconBadge, LoadingState, SheetDialog, StatusNotice, SwipeToDeleteRow, type AppIconName } from '../../../shared/ui';
import { ChoiceIconView } from '../../../shared/ui/icons/ChoiceIcon';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { createJoinRoomShareMessage } from '../services/joinLinks';
import { lobbyMealSummary, lobbyPreferenceRows } from '../services/lobbyPresentation';
import { useLobby, type LobbyRepository } from '../hooks/useLobby';
import { RoomQrModal } from '../components/RoomQrModal';
import { LobbyMealEditor, type MealField } from '../components/LobbyMealEditor';
import type { DishSetupGateway } from '../../context/services/dishSetupGateway';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { ErrorRecovery } from '../../../shared/ui/feedback/ErrorRecovery';
import { useHelp } from '../../../shared/help/HelpContext';
import { describeError } from '../../../shared/errors/describeError';
import type { FailureExit } from '../../../shared/errors/failure';
import { CONTAINER_STYLE, CONTAINER_GUTTER, ICON_BUTTON_INSET } from '../../../shared/ui/layout/ScreenContainer';
import { keepLastWordsTogether, useTextScale } from '../../../shared/lib/textScale';
import { formatFriendCode } from '../../../shared/lib/friendCode';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

type Colors = ReturnType<typeof useShellTheme>['colors'];

export type LobbyScreenProps = {
  /** False while another screen is in front of this one; its hardware Back button then belongs to that screen. */
  focused?: boolean;
  onNavigate?: (path: string) => void;
  onHome: () => void;
  /** Leave the room because this person cannot use it any more. */
  onExit?: (exit: FailureExit) => void;
  repository: LobbyRepository;
  roomId?: string;
  currentUserId?: string;
  createRequestId?: (action: string) => string;
  onStartRound?: (snapshot: RoomSnapshot) => void;
  /** Edits one meal setting in place from the lobby card (host only). */
  settingsGateway?: DishSetupGateway;
  onEditPreferences?: (snapshot: RoomSnapshot) => void;
  /** Friends chosen while creating the room: invited once, one at a time, when the lobby is ready. */
  autoInvite?: string[];
  canInviteFriends?: boolean;
};

/** Figma 68:429 (chủ phòng), 368:11865 (thành viên), 368:12840 (menu chủ phòng). */
export function LobbyScreen({
  focused = true,
  onNavigate,
  onHome,
  onExit,
  repository,
  roomId,
  currentUserId,
  createRequestId,
  onStartRound,
  settingsGateway,
  onEditPreferences,
  autoInvite,
  canInviteFriends = true,
}: LobbyScreenProps) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const { textStyle } = useAppFonts();
  const insets = useSafeAreaInsets();
  const { large, scale, v, h, box } = useTextScale();
  // Avatars grow with the text, up to a point.
  const avatarSize = Math.round(36 * Math.max(1, Math.min(scale, 1.35)));
  const avatarFrame = { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2 };
  const [showQr, setShowQr] = useState(false);
  const [editField, setEditField] = useState<MealField | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const lobby = useLobby({ repository, roomId, currentUserId, createRequestId, onStartRound, onHome, onExit });
  const help = useHelp();
  const { snapshot, displaySnapshot, loadError, loadState, confirm, setConfirm, notice, busy, busyRef, eligibilityError, viewer, isHost, reload, runWrite } = lobby;

  useEffect(() => {
    if (!focused) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (busyRef.current) return true;
      if (!snapshot || !viewer || snapshot.state !== 'LOBBY') return false;
      if (confirm) { setConfirm(null); return true; }
      setConfirm(isHost ? 'cancel' : 'leave');
      return true;
    });
    return () => subscription.remove();
  }, [busyRef, confirm, focused, isHost, setConfirm, snapshot, viewer]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const room = displaySnapshot ?? snapshot;
  const invited = useRef(new Set<string>());
  useEffect(() => {
    if (!autoInvite?.length || !snapshot || snapshot.state !== 'LOBBY' || !isHost || busy || !viewer) return;
    const next = autoInvite.find(id => !invited.current.has(id) && !snapshot.members.some(member => member.userId === id));
    if (!next) return;
    invited.current.add(next);
    void runWrite('invite', next);
  }, [autoInvite, snapshot, isHost, busy, viewer, runWrite]);
  const ready = Boolean(room && loadState === 'ready' && viewer);
  const inLobby = room?.state === 'LOBBY';
  // Members who are still choosing their taste (ADR-028): the host can start only when nobody is.
  const waitingFor = room ? room.members.filter(member => member.userId !== room.hostUserId && (member as { ready?: boolean }).ready === false).length : 0;
  const needsMoreMembers = Boolean(room && room.members.length < 2);
  const exitLabel = isHost ? 'Hủy phòng' : 'Rời phòng';
  const copyCode = () => { if (!room) return; void Clipboard.setStringAsync(room.code).catch(() => undefined); setCopied(true); };
  const share = () => { if (room) void Share.share({ title: 'Mời vào phòng', message: createJoinRoomShareMessage(room.code) }, { dialogTitle: 'Mời vào phòng' }).catch(() => undefined); };

  return (
    <SafeAreaView testID="lobby-screen" edges={['top', 'left', 'right']} style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <IconButton label={ready && inLobby ? exitLabel : 'Về trang chủ'} disabled={busy} onPress={() => { if (ready && inLobby) setConfirm(isHost ? 'cancel' : 'leave'); else onHome(); }} colors={colors}>
          <Svg width={20} height={20} viewBox="0 0 20 20"><Path d="M4 4l12 12M16 4L4 16" stroke={colors.text} strokeWidth={2} strokeLinecap="round" /></Svg>
        </IconButton>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: colors.text }, textStyle(700)]}>Phòng chờ</Text>
        <View style={styles.iconButton} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { gap: v(16) }]}>
        {loadState === 'loading' ? <LoadingState label="Đang tải phòng" colors={colors} /> : null}
        {loadState === 'error' ? <LoadFailure code={loadError as ErrorCode} failureCount={lobby.loadFailureCount} onRetry={reload} colors={colors} /> : null}
        {room && loadState === 'ready' && !viewer ? currentUserId ? (
          <StatusNotice title="Bạn không thuộc phòng này" message="Bạn không còn trong danh sách của phòng." tone="error" colors={colors} />
        ) : <LoadingState label="Đang khôi phục phiên" colors={colors} /> : null}

        {room && ready ? <>
          <View style={[styles.codeCard, { padding: h(16), gap: v(10) }, { backgroundColor: colors.warm, borderColor: colors.line }]}>
            <Text style={[styles.caption, { color: colors.muted }, textStyle(500)]}>Mã phòng</Text>
            <View style={styles.codeRow}>
              <Text testID="lobby-room-code" accessibilityLabel={`Mã phòng ${room.code}`} selectable style={[styles.code, { color: colors.text }, textStyle(700)]}>{room.code}</Text>
              <IconButton label={copied ? 'Đã sao chép mã' : 'Sao chép mã'} onPress={copyCode} colors={colors}>
                <AppIcon name={copied ? 'check' : 'copy'} size={20} color={copied ? colors.primary : colors.text} />
              </IconButton>
            </View>
            <View style={[styles.codeActions, large && styles.codeActionsLarge, { gap: v(10) }]}>
              <CardAction label="Chia sẻ" stacked={large} onPress={share} disabled={busy} colors={colors} icon={<AppIcon name="share" size={18} color={colors.text} />} />
              <CardAction label="Hiện QR" stacked={large} onPress={() => setShowQr(true)} disabled={busy} colors={colors} icon={<AppIcon name="qr" size={18} color={colors.text} />} />
            </View>
          </View>

          <MealCard room={room} canEdit={isHost && inLobby && Boolean(settingsGateway)} disabled={busy} onEdit={setEditField} colors={colors} />

          <View style={[styles.sectionHeader, large && styles.sectionHeaderLarge]}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text }, textStyle(700)]}>{`Thành viên (${room.members.length})`}</Text>
            {isHost && inLobby && canInviteFriends ? <Pressable accessibilityRole="button" accessibilityLabel="Mời thêm" disabled={busy || room.members.length >= 20} onPress={() => setInviteOpen(true)} style={[styles.linkButton, box(44)]}>
              <Text style={[styles.link, { color: colors.text }, textStyle(600)]}>+  Mời thêm</Text>
            </Pressable> : null}
          </View>
          {room.members.map(member => {
            const you = member.userId === viewer?.userId;
            const host = member.userId === room.hostUserId;
            const row = <View key={member.userId} style={[styles.memberRow, { minHeight: v(64), paddingHorizontal: h(16), paddingVertical: v(12), gap: h(12) }, { borderColor: colors.line, backgroundColor: colors.surface }]}>
              <View style={[styles.avatar, avatarFrame, { backgroundColor: host ? colors.warm : colors.soft, borderColor: colors.line }]}>
                <Text style={[styles.avatarText, { color: colors.text }, textStyle(600)]}>{(member.displayName.trim() || '?').slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={styles.memberCopy}>
                <Text style={[styles.memberName, { color: colors.text }, textStyle(600)]}>{you ? `${member.displayName} (Bạn)` : member.displayName}</Text>
                {host ? <Text style={[styles.caption, { color: colors.muted }, textStyle(400)]}>Chủ phòng</Text> : null}
                {large && !host && inLobby ? <ReadyBadge below ready={(member as { ready?: boolean }).ready !== false} colors={colors} /> : null}
              </View>
              {!large && !host && inLobby ? <ReadyBadge ready={(member as { ready?: boolean }).ready !== false} colors={colors} /> : null}
            </View>;
            // The host swipes a member's row to reveal "Xóa"; removing someone still asks first.
            return isHost && inLobby && !host && Boolean(repository.removeRoomMember)
              ? <SwipeToDeleteRow key={member.userId} accessibilityLabel={`Xóa ${member.displayName} khỏi phòng`} disabled={busy} onDelete={() => { void runWrite('remove', member.userId); }} colors={colors}>{row}</SwipeToDeleteRow>
              : row;
          })}

          <PreferencesCard room={room} disabled={busy || !inLobby || !onEditPreferences} onEdit={() => onEditPreferences?.(room)} colors={colors} />

          {notice ? <ToastNotice
            title={notice.split(' · ')[0]!}
            message={notice.split(' · ').slice(1).join(' · ') || undefined}
            tone={lobby.noticeTone}
            triggerKey={lobby.actionFailureCount}
            actionLabel={lobby.actionFailure && help && (lobby.actionFailureCount >= 2 || lobby.actionFailure.errorCode === 'MALFORMED_RESPONSE' || lobby.actionFailure.errorCode === 'CONTRACT_MISMATCH') ? 'Báo lỗi' : undefined}
            actionAccessibilityLabel="Báo lỗi hoặc cần trợ giúp"
            onAction={lobby.actionFailure && help ? () => help.open(lobby.actionFailure) : undefined}
          /> : null}
          {eligibilityError ? <ToastNotice title="Chưa thể bắt đầu" message={describeError({ messageKey: eligibilityError as ErrorCode }).message} tone="error" /> : null}
        </> : null}
      </ScrollView>

      {room && ready ? <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.background }]}>
        {isHost
          ? <View style={styles.startColumn}>
            {inLobby && needsMoreMembers ? <Text style={[styles.startHint, { color: colors.muted }, textStyle(500)]}>{keepLastWordsTogether('Cần ít nhất 2 người để bắt đầu')}</Text> : null}
            {inLobby && !needsMoreMembers && waitingFor > 0 ? <Text style={[styles.startHint, { color: colors.muted }, textStyle(500)]}>{keepLastWordsTogether(`Chờ ${waitingFor} người chọn khẩu vị`)}</Text> : null}
            <AppButton testID="lobby-start-btn" label="Bắt đầu chọn món" onPress={() => void runWrite('start')} disabled={!inLobby || Boolean(eligibilityError) || needsMoreMembers || waitingFor > 0} loading={busy} colors={colors} textStyle={textStyle(600)} />
          </View>
          : <AppButton label="Đang chờ chủ phòng" disabled onPress={() => undefined} colors={colors} textStyle={textStyle(600)} />}
      </View> : null}

      {room ? <RoomQrModal visible={showQr} code={room.code} onClose={() => setShowQr(false)} onCopyLink={async link => { await Clipboard.setStringAsync(link); }} /> : null}

      {settingsGateway ? <LobbyMealEditor field={editField} gateway={settingsGateway} onClose={() => setEditField(null)} onSaved={reload} /> : null}

      {room && isHost && canInviteFriends ? <RoomInviteSheet visible={inviteOpen} onClose={() => setInviteOpen(false)} repository={repository} snapshot={room} invitedIds={lobby.invitedIds} busy={busy} colors={colors} onInvite={partnerId => { setInviteOpen(false); void runWrite('invite', partnerId); }} onFindFriends={onNavigate ? () => { setInviteOpen(false); onNavigate('/friends?from=lobby'); } : undefined} /> : null}

      <SheetDialog visible={confirm !== null} presentation="dialog" showClose={false} title={confirm === 'cancel' ? 'Xác nhận hủy phòng?' : 'Xác nhận rời phòng?'} onClose={() => setConfirm(null)} colors={colors}>
        <Text style={[styles.body, { color: colors.muted }, textStyle(400)]}>{confirm === 'cancel' ? 'Phòng sẽ đóng với mọi thành viên.' : 'Bạn có thể vào lại bằng mã phòng khi phòng còn mở.'}</Text>
        <DialogActions>
          <AppButton label="Đóng" variant="secondary" onPress={() => setConfirm(null)} colors={colors} />
          <AppButton label={confirm === 'cancel' ? 'Hủy phòng' : 'Rời phòng'} variant="danger" onPress={() => { const action = confirm; setConfirm(null); if (action) void runWrite(action); }} colors={colors} />
        </DialogActions>
      </SheetDialog>
    </SafeAreaView>
  );
}

/** The lobby could not be read: stay here, offer the one next step, and report only after repeated server problems. */
function LoadFailure({ code, failureCount, onRetry, colors }: { code: ErrorCode; failureCount: number; onRetry: () => void; colors: Colors }) {
  const help = useHelp();
  const description = describeError({ messageKey: code });
  const showHelp = description.reportable && help && (failureCount >= 2 || code === 'MALFORMED_RESPONSE' || code === 'CONTRACT_MISMATCH');
  return <ErrorRecovery variant="empty" heading="Không tải được phòng" title={description.title} message={description.message}
    note={description.message} actionLabel="Thử lại" onAction={onRetry}
    onHelp={showHelp ? () => help.open({ errorCode: description.code, screen: 'room/lobby', action: 'load_room' }) : undefined}
    colors={colors} />;
}

function ReadyBadge({ ready, below, colors }: { ready: boolean; /** Under the name instead of beside it (large text). */ below?: boolean; colors: Colors }) {
  const styles = useScaledStyles(baseStyles);
  const tint = ready ? colors.green : colors.warning;
  return <View accessibilityLabel={ready ? 'Sẵn sàng' : 'Đang chọn khẩu vị'} style={[styles.readyBadge, below && styles.readyBadgeBelow, { borderColor: tint, backgroundColor: ready ? colors.warm : 'transparent' }]}>
    <View style={[styles.readyDot, { backgroundColor: tint }]} />
    <Text style={[styles.readyText, { color: tint }]}>{ready ? 'Sẵn sàng' : 'Đang chọn khẩu vị'}</Text>
  </View>;
}

function IconButton({ label, onPress, disabled, colors, children }: { label: string; onPress: () => void; disabled?: boolean; colors: Colors; children: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: colors.soft }]}>
    {children}
  </Pressable>;
}

function CardAction({ label, icon, onPress, disabled, stacked, colors }: { label: string; icon: ReactNode; onPress: () => void; disabled?: boolean; stacked?: boolean; colors: Colors }) {
  const styles = useScaledStyles(baseStyles);
  const { textStyle } = useAppFonts(), { v, h } = useTextScale();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.cardAction, stacked && styles.cardActionStacked, { minHeight: v(48), paddingHorizontal: h(12), paddingVertical: v(stacked ? 10 : 0), gap: h(8) }, { borderColor: colors.line, backgroundColor: pressed ? colors.soft : colors.surface }]}>
    {icon}<Text style={[styles.cardActionText, { color: colors.text }, textStyle(600)]}>{keepLastWordsTogether(label)}</Text>
  </Pressable>;
}

function MealCard({ room, canEdit, disabled, onEdit, colors }: { room: RoomSnapshot; canEdit: boolean; disabled: boolean; onEdit: (field: MealField) => void; colors: Colors }) {
  const styles = useScaledStyles(baseStyles);
  const { textStyle } = useAppFonts();
  const { large, huge, v, h } = useTextScale();
  const summary = lobbyMealSummary(room);
  const when = summary.scheduled ? `${summary.timeLabel} · ${summary.dayLabel}` : 'Ăn ngay';
  const tiles: { field: MealField; icon: AppIconName; label: string; value: string }[] = [
    { field: 'meal', icon: summary.meal.icon, label: 'Buổi ăn', value: summary.meal.label },
    { field: 'time', icon: summary.scheduled ? 'calendar' : 'lightning', label: 'Thời gian', value: when },
    { field: 'count', icon: 'bowl', label: 'Số món', value: summary.dishCount ? `${summary.dishCount} món` : 'Chưa rõ' },
    { field: 'budget', icon: 'coins', label: 'Ngân sách', value: summary.budgetLabel ?? 'Không giới hạn' },
  ];
  const label = (tile: typeof tiles[number]) => `${tile.label}: ${tile.value}${canEdit ? ', chạm để thay đổi' : ''}`;
  return <View style={[styles.card, { padding: h(16), gap: v(12), borderColor: colors.line, backgroundColor: colors.surface }]}>
    <Text accessibilityRole="header" style={[styles.cardTitle, { color: colors.text }, textStyle(700)]}>{summary.title}</Text>
    {huge
      // Very large text: one column of list rows, split by lines rather than boxed, so the words get the full width.
      ? <View testID="lobby-meal-list">
        {tiles.map((tile, index) => <Pressable key={tile.field} accessibilityRole={canEdit ? 'button' : 'text'} accessibilityLabel={label(tile)}
          disabled={!canEdit || disabled} onPress={() => onEdit(tile.field)}
          style={({ pressed }) => [styles.mealLine, { paddingVertical: v(12), gap: h(12), borderTopWidth: index ? StyleSheet.hairlineWidth : 0, borderColor: colors.line, backgroundColor: pressed ? colors.soft : 'transparent' }]}>
          <AppIcon name={tile.icon} size={22} color={colors.muted} />
          <View style={styles.mealCopy}>
            <Text style={[styles.mealCaption, { color: colors.muted }, textStyle(500)]}>{tile.label}</Text>
            <Text style={[styles.mealLabel, { color: colors.text }, textStyle(700)]}>{keepLastWordsTogether(tile.value)}</Text>
          </View>
          {canEdit ? <AppIcon name="next" size={18} color={colors.muted} /> : null}
        </Pressable>)}
      </View>
      // Two columns: everything in a tile is centred. Large text drops the tile borders (no box inside a box) and lets
      // the value wrap instead of shrinking it.
      : <View testID="lobby-meal-grid" style={[styles.mealGrid, { gap: v(8) }]}>
        {[tiles.slice(0, 2), tiles.slice(2)].map((pair, row) => <View key={row} style={[styles.mealRow, { gap: h(8) }]}>
          {pair.map(tile => <Pressable key={tile.field} accessibilityRole={canEdit ? 'button' : 'text'} accessibilityLabel={label(tile)}
            disabled={!canEdit || disabled} onPress={() => onEdit(tile.field)}
            style={({ pressed }) => [styles.mealItem, large && styles.mealItemLarge, { paddingHorizontal: h(large ? 10 : 12), paddingVertical: v(14), gap: v(4), backgroundColor: pressed ? colors.soft : large ? colors.soft : colors.background, borderColor: colors.line }]}>
            <View style={styles.mealCaptionRow}>
              <AppIcon name={tile.icon} size={14} color={colors.muted} />
              <Text style={[styles.mealCaption, styles.centerText, { color: colors.muted }, textStyle(500)]}>{tile.label}</Text>
            </View>
            <Text testID="lobby-meal-value" {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.75 })} style={[styles.mealLabel, styles.centerText, { color: colors.text }, textStyle(700)]}>{large ? keepLastWordsTogether(tile.value) : tile.value}</Text>
          </Pressable>)}
        </View>)}
      </View>}
  </View>;
}

function PreferencesCard({ room, disabled, onEdit, colors }: { room: RoomSnapshot; disabled: boolean; onEdit: () => void; colors: Colors }) {
  const styles = useScaledStyles(baseStyles);
  const { textStyle } = useAppFonts();
  const { large, v, h } = useTextScale();
  const rows = lobbyPreferenceRows(room.ownPreferences);
  return <Pressable accessibilityRole="button" accessibilityLabel="Khẩu vị của bạn, sửa" accessibilityState={{ disabled }} disabled={disabled} onPress={onEdit} style={({ pressed }) => [styles.card, { padding: h(16), gap: v(12) }, { borderColor: colors.line, backgroundColor: pressed ? colors.soft : colors.surface }]}>
    <View style={[styles.cardHeader, large && styles.cardHeaderLarge]}>
      <Text style={[styles.cardTitle, { color: colors.text }, textStyle(700)]}>Khẩu vị của bạn</Text>
      {disabled ? null : <View style={styles.editInline}><Text style={[styles.link, { color: colors.text }, textStyle(600)]}>Sửa</Text><AppIcon name="next" size={16} color={colors.text} /></View>}
    </View>
    {rows.length === 0
      ? <View style={styles.anythingRow}>
        <View style={[styles.anythingIcon, { backgroundColor: colors.warm }]}><ChoiceIconView icon={{ food: 'silverware-fork-knife' }} size={20} color={colors.primary} /></View>
        <View style={styles.mealCopy}>
          <Text style={[styles.memberName, { color: colors.text }, textStyle(600)]}>Ăn gì cũng được</Text>
        </View>
      </View>
      : rows.map(row => <View key={row.label} style={[styles.prefRow, large && styles.prefRowLarge, large && { gap: v(8) }]}>
        <Text style={[styles.prefLabel, large && styles.prefLabelLarge, { color: colors.muted }, textStyle(400)]}>{row.label}</Text>
        <View style={[styles.chips, large && styles.chipsLarge]}>{row.values.map(value => <View key={value} style={[styles.chip, { backgroundColor: colors.warm, borderColor: colors.line }]}><Text style={[styles.chipText, { color: colors.text }, textStyle(500)]}>{value}</Text></View>)}</View>
      </View>)}
  </Pressable>;
}

function RoomInviteSheet({ visible, onClose, repository, snapshot, invitedIds, busy, colors, onInvite, onFindFriends }: {
  visible: boolean;
  onClose: () => void;
  repository?: LobbyRepository;
  snapshot: RoomSnapshot;
  invitedIds: string[];
  busy: boolean;
  colors: Colors;
  onInvite: (partnerId: string) => void;
  onFindFriends?: () => void;
}) {
  const styles = useScaledStyles(baseStyles);
  const { textStyle } = useAppFonts();
  const { large, v, h, box } = useTextScale();
  // null = not loaded for this opening yet; reset from event handlers so the effect only sets state asynchronously.
  const [loaded, setLoaded] = useState<{ friends: Friend[]; error: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!visible || !repository) return;
    let alive = true;
    void repository.listFriends().then(result => {
      if (alive) setLoaded(result.ok ? { friends: result.data, error: '' } : { friends: [], error: result.error.messageKey });
    });
    return () => { alive = false; };
  }, [visible, repository, attempt]);
  const reload = () => { setLoaded(null); setAttempt(value => value + 1); };
  const close = () => { setLoaded(null); onClose(); };
  const friends = loaded?.friends ?? [], error = loaded?.error ?? '';
  const loading = visible && !!repository && loaded === null;
  const existing = new Set(snapshot.members.map(member => member.userId));
  const eligible = friends.filter(friend => !existing.has(friend.friendUserId));
  const full = snapshot.members.length >= 20;
  return <SheetDialog scrollable={large && (loading || Boolean(error) || eligible.length === 0)} visible={visible} title="Mời thêm bạn" onClose={() => { if (!busy) close(); }} showClose={false} colors={colors}>
    {loading ? <LoadingState label="Đang tải bạn bè" colors={colors} /> : null}
    {error ? <StatusNotice title="Không tải được bạn bè" message={describeError({ messageKey: error as ErrorCode }).message} tone="error" actionLabel="Tải lại" onAction={reload} colors={colors} /> : null}
    {!loading && !error && eligible.length === 0 ? <View style={styles.inviteEmpty}>
      <IconBadge size={64} iconSize={28} name={full ? 'friends' : 'inviteUser'} color={colors.primary} backgroundColor={colors.warm} style={styles.inviteEmptyIcon} />
      <Text accessibilityRole="header" style={[styles.cardTitle, styles.centerText, { color: colors.text }, textStyle(700)]}>
        {full ? 'Phòng đã đủ 20 người' : friends.length === 0 ? 'Bạn chưa có bạn bè' : 'Bạn bè đều đã ở trong phòng'}
      </Text>
      <Text style={[styles.body, styles.centerText, { color: colors.muted }, textStyle(400)]}>
        {full ? 'Không thể mời thêm người vào phòng này.' : friends.length === 0 ? 'Kết bạn để lần sau mời nhanh hơn. Bạn vẫn có thể chia sẻ mã phòng ở trên.' : 'Chia sẻ mã phòng ở trên để mời thêm người khác.'}
      </Text>
      {!full && friends.length === 0 && onFindFriends ? <AppButton label="Tìm bạn bè" onPress={onFindFriends} colors={colors} /> : null}
    </View> : null}
    {!loading && !error && eligible.length > 0 ? <ScrollView style={styles.inviteList} contentContainerStyle={[styles.inviteListContent, { gap: v(8) }]} showsVerticalScrollIndicator={false}>
      {eligible.map(friend => { const sent = invitedIds.includes(friend.friendUserId); return <View key={friend.id} style={[styles.inviteRow, { minHeight: v(60), paddingHorizontal: h(16), paddingVertical: v(12), gap: h(12) }, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <View style={[styles.avatar, { backgroundColor: colors.soft, borderColor: colors.line }]}>
          <Text style={[styles.avatarText, { color: colors.text }, textStyle(600)]}>{(friend.displayName.trim() || '?').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={styles.memberCopy}>
          <Text numberOfLines={large ? undefined : 1} style={[styles.memberName, { color: colors.text }, textStyle(600)]}>{friend.displayName}</Text>
          <Text numberOfLines={large ? undefined : 1} style={[styles.caption, { color: colors.muted }, textStyle(400)]}>{formatFriendCode(friend.friendCode)}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={sent ? `Đã mời ${friend.displayName}` : `Mời ${friend.displayName}`} accessibilityState={{ disabled: sent || busy || full }} disabled={sent || busy || full}
          onPress={() => { setLoaded(null); onInvite(friend.friendUserId); }}
          style={({ pressed }) => [styles.inviteButton, box(36), { backgroundColor: sent ? colors.soft : pressed ? colors.soft : colors.primary, opacity: !sent && (busy || full) ? 0.5 : 1 }]}>
          <Text style={[styles.inviteButtonText, { color: sent ? colors.muted : colors.onPrimary }, textStyle(600)]}>{sent ? 'Đã mời' : 'Mời'}</Text>
        </Pressable>
      </View>; })}
    </ScrollView> : null}
  </SheetDialog>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: CONTAINER_GUTTER - ICON_BUTTON_INSET, minHeight: 72, ...CONTAINER_STYLE },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, lineHeight: 24 },
  iconButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: CONTAINER_GUTTER, paddingTop: 8, paddingBottom: 24, gap: 14, ...CONTAINER_STYLE },
  codeCard: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 8 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  code: { fontSize: 36, lineHeight: 44, letterSpacing: 1 },
  codeActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  codeActionsLarge: { flexDirection: 'column' },
  cardAction: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
  cardActionStacked: { flex: 0, paddingVertical: 8 },
  cardActionText: { flexShrink: 1, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  qrIcon: { width: 18, height: 18 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardHeaderLarge: { flexWrap: 'wrap', columnGap: 12 },
  cardTitle: { fontSize: 17, lineHeight: 24 },
  mealLine: { flexDirection: 'row', alignItems: 'center' },
  mealGrid: { alignSelf: 'stretch' },
  mealRow: { flexDirection: 'row' },
  mealItem: { flex: 1, flexBasis: 0, minWidth: 0, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  mealItemLarge: { borderWidth: 0 },
  mealCaptionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 6 },
  mealCopy: { flex: 1, minWidth: 0, gap: 2 },
  mealCaption: { fontSize: 12, lineHeight: 16 },
  editInline: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  anythingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  anythingIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  inviteList: { maxHeight: 320 },
  inviteListContent: { gap: 8 },
  inviteRow: { minHeight: 60, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  inviteButton: { minHeight: 36, minWidth: 64, borderRadius: 18, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  inviteButtonText: { fontSize: 14, lineHeight: 20 },
  inviteEmpty: { alignItems: 'stretch', gap: 12, paddingVertical: 8 },
  inviteEmptyIcon: { alignSelf: 'center' },
  centerText: { textAlign: 'center' },
  mealLabel: { fontSize: 14, lineHeight: 20 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  // Large text: the link moves under the title only when both do not fit on one line.
  sectionHeaderLarge: { flexWrap: 'wrap', columnGap: 12 },
  sectionTitle: { fontSize: 18, lineHeight: 26 },
  linkButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  link: { fontSize: 14, lineHeight: 20 },
  memberRow: { minHeight: 64, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 15, lineHeight: 20 },
  memberCopy: { flex: 1, gap: 2 },
  memberName: { fontSize: 15, lineHeight: 21 },
  prefRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prefLabel: { width: 72, fontSize: 13, lineHeight: 18 },
  prefRowLarge: { flexDirection: 'column', alignItems: 'flex-start', gap: 6 },
  prefLabelLarge: { width: 'auto' },
  chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipsLarge: { flex: 0, alignSelf: 'stretch' },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 13, lineHeight: 18 },
  startColumn: { gap: 8 }, startHint: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  readyBadgeBelow: { alignSelf: 'flex-start' },
  readyBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  readyDot: { width: 7, height: 7, borderRadius: 4 }, readyText: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  footer: { paddingHorizontal: CONTAINER_GUTTER, paddingTop: 12, ...CONTAINER_STYLE },
});
