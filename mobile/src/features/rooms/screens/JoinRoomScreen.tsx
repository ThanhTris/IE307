import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, AppIcon, FormField, IconBadge, StatusNotice } from '../../../shared/ui';
import { describeError } from '../../../shared/errors/describeError';
import { destinationFor, type FailureExit } from '../../../shared/errors/failure';
import { recordLastFailure } from '../../../shared/errors/incident';
import { HomeFlowFrame } from '../../home/components/HomeFlowFrame';
import { RoomCodeField } from '../components/RoomCodeField';
import { JoinEntryProblem } from '../components/JoinEntryProblem';
import { useJoinRoomEntry } from '../hooks/useJoinRoomEntry';
import { validDisplayName, validRoomCode, type CameraAction, type RequestIdFactory, type RoomEntryReceipt, type RoomEntryRepository } from '../services/roomEntry';
import type { JoinRoomPreviewPort } from '../services/joinPreview';
import type { QrScannerAdapter } from '../services/joinLinks';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export type JoinRoomEntryProps = {
  repository: Pick<RoomEntryRepository, 'joinRoom'>;
  preview?: JoinRoomPreviewPort;
  initialCode?: string;
  initialDisplayName?: string;
  onScan?: CameraAction;
  qrScannerAdapter?: QrScannerAdapter;
  onEntered: (room: RoomEntryReceipt) => void;
  onBack: () => void;
  onExit?: (exit: FailureExit) => void;
  createRequestId?: RequestIdFactory;
  linkError?: string;
  onClearLinkError?: () => void;
  /** Shown above the code entry: a way back into the room this account was last in (ADR-027). */
  returnToRoom?: ReactNode;
  /** Live camera view; receives each scanned QR payload. Omitted in tests / when no camera is available. */
  renderScanner?: (onScanned: (raw: string) => void) => ReactNode;
};

export function JoinRoomScreen(props: JoinRoomEntryProps) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme();
  const { v, h, box, large } = useTextScale();
  const { textStyle } = useAppFonts();
  const [simulatedInput, setSimulatedInput] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const flow = useJoinRoomEntry(props);
  const { summary, submitted } = flow;
  // Check the room as soon as a full, valid code is in: no extra "continue" tap.
  const checked = useRef('');
  const exited = useRef(false);
  const { code: enteredCode, name: enteredName, read: readRoom } = flow;
  const activeError = flow.readError ?? submitted.error;

  useEffect(() => {
    if (!activeError || !props.onExit || exited.current) return;
    if (destinationFor(activeError, 'entry') === 'signIn' || activeError === 'AUTH_REQUIRED') {
      exited.current = true;
      props.onExit({ code: activeError });
    }
  }, [activeError, props]);

  useEffect(() => {
    if (!activeError) return;
    if (describeError({ messageKey: activeError }).reportable) {
      recordLastFailure({ errorCode: activeError, screen: 'room/join', action: summary ? 'join_room' : 'preview_room' });
    }
  }, [activeError, summary]);

  const idle = !flow.camera && !flow.summary && !flow.readBusy && !flow.readError && !flow.mutationLocked;
  useEffect(() => {
    if (!props.preview || !idle || enteredCode.length !== 6 || checked.current === enteredCode) return;
    if (validRoomCode(enteredCode) && !validDisplayName(enteredName)) return;
    checked.current = enteredCode;
    void readRoom();
  }, [props.preview, idle, enteredCode, enteredName, readRoom]);
  const problem = flow.readError && !['ROOM_NOT_FOUND', 'INVALID_INPUT', 'AUTH_REQUIRED'].includes(flow.readError) ? flow.readError : undefined;

  const handleOpenSettings = async () => {
    try {
      if (props.qrScannerAdapter?.openSettings) {
        await props.qrScannerAdapter.openSettings();
      } else {
        await Linking.openSettings();
      }
    } catch {
      // Ignore settings open failure
    }
  };

  return (
    <HomeFlowFrame
      title={flow.camera ? 'Quét mã QR' : summary ? 'Xác nhận phòng' : 'Tham gia phòng'}
      compact
      busy={flow.mutationLocked}
      onHome={flow.back}
    >
      {flow.camera ? (
        flow.cameraStatus === 'denied' || (flow.cameraStatus === 'unavailable' && !props.qrScannerAdapter?.isSimulated) ? (
          <>
            <View testID="join-room-camera-denied" style={[styles.deniedContainer, { backgroundColor: colors.warm, borderColor: colors.line }]}>
              <IconBadge size={80} iconSize={36} name="cameraOff" color={colors.text} backgroundColor={dark ? colors.surface : '#FFFFFF'} borderColor={colors.line} borderWidth={1} style={styles.deniedBadge} />
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }, textStyle(700)]}>
                {flow.cameraStatus === 'unavailable' ? 'Camera không khả dụng' : 'Camera bị từ chối'}
              </Text>
              <Text accessibilityLiveRegion="polite" style={[styles.deniedBody, { color: colors.muted }, textStyle(400)]}>
                {flow.cameraStatus === 'unavailable' ? flow.cameraMessage : 'Cấp quyền camera trong Cài đặt để quét mã QR.'}
              </Text>
            </View>
            <View style={styles.spacer} />
            <View style={styles.actions}>
              {flow.cameraStatus === 'denied' ? <AppButton testID="join-room-open-settings-btn" label="Mở Cài đặt" onPress={handleOpenSettings} colors={colors} /> : null}
              <AppButton testID="join-room-manual-code-btn" label="Nhập mã bằng tay" variant={flow.cameraStatus === 'denied' ? 'text' : 'primary'} onPress={flow.closeCamera} colors={colors} />
            </View>
          </>
        ) : (
          // Figma node 268:2019 — Vào phòng · Quét QR
          <>
            <View style={[styles.camera, { backgroundColor: colors.warm, borderColor: colors.line }]}>
              {props.qrScannerAdapter?.isSimulated ? (
                <View style={[styles.simulatedBadge, { backgroundColor: dark ? colors.surface : '#FFFFFF', borderColor: colors.line }]}>
                  <Text style={[styles.simulatedLabel, { color: colors.primary }, textStyle(600)]}>
                    [Mô phỏng AVD] Camera quét QR mô phỏng cho AVD testing
                  </Text>
                </View>
              ) : null}
              {props.renderScanner && !props.qrScannerAdapter?.isSimulated ? props.renderScanner(flow.acceptScanned) : (
                <View style={[styles.viewfinder, { borderColor: colors.primary }]}>
                  <AppIcon name="qr" size={36} color={colors.text} />
                </View>
              )}
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }, textStyle(700)]}>
                Quét mã QR
              </Text>
              <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.muted }, textStyle(400)]}>
                {flow.cameraMessage}
              </Text>
              {props.qrScannerAdapter?.isSimulated ? (
                <View style={styles.simulatedInputContainer}>
                  <FormField
                    label="Mã hoặc URL test"
                    value={simulatedInput}
                    onChangeText={setSimulatedInput}
                    placeholder="Ví dụ: GCD234 hoặc link mời"
                    colors={colors}
                  />
                </View>
              ) : null}
            </View>
            <View style={styles.spacer} />
            <View style={styles.actions}>
              {props.renderScanner && !props.qrScannerAdapter?.isSimulated ? null : (
                <AppButton
                  label="Thử quét QR"
                  loading={flow.readBusy}
                  onPress={() => {
                    void flow.scan(props.qrScannerAdapter?.isSimulated ? simulatedInput : undefined);
                  }}
                  colors={colors}
                />
              )}
              <AppButton label="Nhập mã bằng tay" variant="text" onPress={flow.closeCamera} colors={colors} />
            </View>
          </>
        )
      ) : summary ? (
        // Figma node 268:2081 — Vào phòng · Xác nhận
        <>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }, textStyle(700)]}>
            {`Phòng ${summary.code}`}
          </Text>
          <View style={[styles.summary, { backgroundColor: dark ? colors.surface : '#FFFFFF', borderColor: colors.line }]}>
            <View style={[styles.row, box(72, 20), { borderBottomColor: colors.warm, borderBottomWidth: 1 }]}>
              <Text style={[styles.body, { color: colors.muted }, textStyle(400)]}>Mã phòng</Text>
              <Text selectable style={[styles.value, { color: colors.text }, textStyle(600)]}>{summary.code}</Text>
            </View>
            <View style={[styles.row, box(72, 20)]}>
              <Text style={[styles.body, { color: colors.muted }, textStyle(400)]}>Thành viên</Text>
              <Text style={[styles.value, { color: colors.text }, textStyle(600)]}>{`${summary.memberCount}/${summary.capacity} thành viên`}</Text>
            </View>
          </View>
          {submitted.error ? <ToastNotice title={describeError({ messageKey: submitted.error }).title} message={describeError({ messageKey: submitted.error }).message} tone="error" /> : null}
          <View style={styles.spacer} />
          <View style={styles.actions}>
            <AppButton
              testID="join-room-confirm-btn"
              label={submitted.uncertain ? 'Thử lại cùng yêu cầu vào phòng' : submitted.accepted ? 'Đã vào phòng' : 'Xác nhận vào phòng'}
              loading={submitted.busy}
              disabled={submitted.accepted}
              onPress={() => { void flow.join(); }}
              colors={colors}
            />
            <AppButton label="Nhập mã khác" variant="text" disabled={flow.disabled} onPress={() => { setRetryCount(0); flow.edit(); }} colors={colors} />
          </View>
        </>
      ) : problem ? (
        <JoinEntryProblem code={flow.code} error={problem} busy={flow.readBusy} retryCount={retryCount}
          onRetry={() => { setRetryCount(c => c + 1); void flow.read(); }}
          onEdit={() => { setRetryCount(0); flow.edit(); flow.editCode(''); checked.current = ''; }}
          onHome={props.onBack} />
      ) : (
        <>
          {props.returnToRoom ? <View style={{ marginBottom: v(24) }}>{props.returnToRoom}</View> : null}
          {props.linkError ? (
            <ToastNotice
              title="Liên kết bị chặn"
              message="Liên kết chứa tham số không an toàn hoặc không hợp lệ. Bạn có thể nhập mã phòng bằng tay để tiếp tục."
              tone="warning"
            />
          ) : null}
          {!validDisplayName(props.initialDisplayName ?? '') ? (
            <FormField label="Tên của bạn" value={flow.name} onChangeText={flow.editName} editable={!flow.disabled} colors={colors} />
          ) : null}
          <RoomCodeField value={flow.code} onChange={value => { if (props.linkError && value !== flow.code) props.onClearLinkError?.(); setRetryCount(0); flow.editCode(value); }} disabled={flow.disabled} error={flow.validation ?? (flow.readError ? describeError({ messageKey: flow.readError }).message : undefined)} />
          {flow.dismissed && validRoomCode(flow.code) && validDisplayName(flow.name) ? (
            <AppButton testID="join-room-check-btn" label="Kiểm tra mã phòng" loading={flow.readBusy} disabled={flow.disabled} onPress={() => { void flow.read(); }} colors={colors} />
          ) : null}
          <Pressable
            testID="join-room-scan-qr-btn"
            accessibilityRole="button"
            accessibilityLabel="Quét mã QR"
            accessibilityState={{ disabled: flow.disabled }}
            disabled={flow.disabled}
            onPress={flow.openCamera}
            style={[styles.scanCard, { padding: h(16), gap: h(14) }, { borderColor: colors.line, backgroundColor: dark ? colors.surface : '#FFFFFF' }]}
          >
            <IconBadge size={56} iconSize={26} radius={16} name="qr" color={colors.text} backgroundColor={colors.warm} />
            <View style={styles.scanCopy}>
              <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 })} style={[styles.heading, { color: colors.text }, textStyle(700)]}>Quét mã QR</Text>
              <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 })} style={[styles.scanHint, { color: colors.muted }, textStyle(400)]}>Dùng camera để vào phòng</Text>
            </View>
            <Text accessible={false} style={[styles.chevron, { color: colors.primary }]}>›</Text>
          </Pressable>
          {!props.preview ? (
            <StatusNotice title="Xem trước phòng chưa sẵn sàng" message="Bạn có thể quay lại trang chủ. Chưa có yêu cầu vào phòng nào được gửi." colors={colors} />
          ) : null}
        </>
      )}
    </HomeFlowFrame>
  );
}

const baseStyles = StyleSheet.create({
  title: { fontSize: 28, lineHeight: 36, marginBottom: 24 },
  heading: { fontSize: 20, lineHeight: 28 },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  hint: { fontSize: 14, lineHeight: 21, marginTop: 24 },
  value: { fontSize: 17, lineHeight: 24 },
  scanCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 20, padding: 16, marginTop: 40, marginBottom: 20 },
  scanCopy: { flex: 1, minWidth: 0, gap: 4 },
  scanHint: { fontSize: 15, lineHeight: 22 },
  chevron: { fontSize: 32 },
  summary: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 20 },
  row: { minHeight: 72, paddingVertical: 20, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  camera: { minHeight: 380, padding: 24, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  viewfinder: { width: 140, height: 140, borderWidth: 2, borderRadius: 24, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  deniedContainer: { minHeight: 380, padding: 24, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  deniedBadge: { marginBottom: 8 },
  deniedIcon: { fontSize: 36 },
  deniedBody: { fontSize: 14, lineHeight: 22, textAlign: 'center', paddingHorizontal: 16 },
  simulatedBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1, marginBottom: 8 },
  simulatedLabel: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  simulatedInputContainer: { width: '100%', marginTop: 8 },
  spacer: { flexGrow: 1, minHeight: 32 },
  actions: { gap: 16 },
});
