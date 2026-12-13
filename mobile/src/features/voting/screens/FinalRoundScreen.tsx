import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ApiClient, ErrorCode, PoolDish, RoomResult } from '../../../data/api';
import {
  AppButton,
  DialogActions,
  ErrorRecovery,
  AppHeader,
  SheetDialog,
} from '../../../shared/ui';
import { describeError } from '../../../shared/errors/describeError';
import type { FailureExit } from '../../../shared/errors/failure';
import { useHelp } from '../../../shared/help/HelpContext';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import {
  FIXTURE_ROUND_TWO_CANDIDATES,
  type FinalScreenScenario,
} from '../fixtures';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { RoundTwoSkeleton } from '../components/RoundTwoSkeleton';
import type { VoteRepository } from '../services/voteRepository';
import { useRoundTwoVoting, type FinalChoice } from '../hooks/useRoundTwoVoting';
import { FinalRoundHeaderAndOutcome } from '../components/FinalRoundHeaderAndOutcome';
import { CandidateKeepRemoveCard } from '../components/CandidateKeepRemoveCard';
import { RoundTwoView } from '../components/RoundTwoView';
import { RoundWaitingView } from '../components/RoundWaitingView';
import { CONTAINER_STYLE, CONTAINER_GUTTER } from '../../../shared/ui/layout/ScreenContainer';
import { useWaitingRetryOffer } from '../hooks/useWaitingRetryOffer';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export type FinalRoundScreenProps = {
  candidates?: PoolDish[];
  roomId?: string;
  identityId?: string;
  initialChoices?: Record<string, FinalChoice>;
  api?: ApiClient;
  repository?: VoteRepository;
  initialScenario?: FinalScreenScenario;
  initialResult?: RoomResult | null;
  simulateError?: boolean;
  simulateDelayMs?: number;
  showScenarioPicker?: boolean;
  initialIsHost?: boolean;
  enforceCap?: boolean;
  onFinish?: (result: RoomResult) => void;
  onGoToResult?: (result: RoomResult) => void;
  onGoToNoConsensus?: (result?: RoomResult) => void;
  onBack?: () => void;
  onExit?: (exit: FailureExit) => void;
};

export function FinalRoundScreen({
  candidates: candidatesProp,
  roomId = 'room_demo_gm12',
  identityId = 'anonymous',
  initialChoices,
  api,
  repository,
  initialScenario = 'consensus',
  initialResult = null,
  simulateError = false,
  simulateDelayMs = 400,
  showScenarioPicker,
  initialIsHost = true,
  enforceCap = true,
  onFinish,
  onGoToResult,
  onGoToNoConsensus,
  onBack,
  onExit,
}: FinalRoundScreenProps) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const help = useHelp();
  const [confirmExit, setConfirmExit] = useState(false);
  const shouldShowScenarioPicker = showScenarioPicker ?? !repository;

  const {
    choices,
    scenario,
    setScenario,
    submissionState,
    confirmModalVisible,
    setConfirmModalVisible,
    errorMessage,
    capNotice,
    receipt,
    result,
    roomFinished,
    isWaitingForMembers,
    waitingError,
    isRetryingWaiting,
    needsWaitingTransition,
    eliminationCap,
    keptCount,
    removedCount,
    allRemoved,
    isLocked,
    waitingCountdown,
    isHost,
    setIsHost,
    totalRosterCount,
    rosterAcknowledgedCount,
    setRosterAcknowledgedCount,
    canHostEarlyFinish,
    isLoadingSnapshot,
    snapshotError,
    snapshotRetryCount,
    submitFailureCode,
    submitFailureRequestId,
    submitRetryCount,
    candidates: effectiveCandidates,
    fetchSnapshot,
    handleHostEarlyFinish,
    handleRetryWaiting,
    handleToggleChoice,
    handleSetAllKeep,
    handleSubmit,
  } = useRoundTwoVoting({
    candidates: candidatesProp ?? (repository ? undefined : FIXTURE_ROUND_TWO_CANDIDATES),
    roomId,
    identityId,
    initialChoices,
    api,
    repository,
    initialScenario,
    initialResult,
    simulateError,
    simulateDelayMs,
    initialIsHost,
    enforceCap,
    onFinish,
    onGoToResult,
    onGoToNoConsensus,
    onExit,
  });
  const offerWaitingRetry = useWaitingRetryOffer(waitingError, needsWaitingTransition);

  const candidates = effectiveCandidates;

  useEffect(() => {
    if (!repository || shouldShowScenarioPicker || !onBack) return;
    // Round 2 never navigates back to Round 1; hardware Back asks to return home.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (confirmExit) { setConfirmExit(false); return true; }
      setConfirmExit(true);
      return true;
    });
    return () => subscription.remove();
  }, [repository, shouldShowScenarioPicker, onBack, confirmExit]);

  const leaveDialog = onBack ? (
    <SheetDialog visible={confirmExit} presentation="dialog" showClose={false} title="Rời màn hình bình chọn?" onClose={() => setConfirmExit(false)} colors={colors}>
      <Text style={[styles.leaveBody, { color: colors.muted }]}>Bạn đang ở Vòng 2 và không thể quay lại Vòng 1. Bạn có muốn về Trang chủ không?</Text>
      <DialogActions>
        <AppButton label="Ở lại" variant="secondary" onPress={() => setConfirmExit(false)} colors={colors} />
        <AppButton label="Về trang chủ" onPress={() => { setConfirmExit(false); onBack(); }} colors={colors} />
      </DialogActions>
    </SheetDialog>
  ) : null;

  if (isLoadingSnapshot) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <RoundTwoSkeleton label="Đang tải Vòng 2" colors={colors} />
      </SafeAreaView>
    );
  }

  if (snapshotError && candidates.length === 0) {
    const desc = describeError({ messageKey: snapshotError as ErrorCode });
    const showHelp = help && desc.reportable && (snapshotRetryCount >= 2 || desc.code === 'MALFORMED_RESPONSE' || desc.code === 'CONTRACT_MISMATCH');
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <AppHeader variant="back" title="Vòng 2" centeredTitle hideDivider onPressBack={() => setConfirmExit(true)} colors={colors} />
        <View style={styles.loadingContainer}>
          <ErrorRecovery
            variant="empty"
            heading="Không thể tải dữ liệu Vòng 2"
            title={desc.title}
            message={desc.message}
            note={desc.message}
            actionLabel="Thử lại tải phòng"
            onAction={() => void fetchSnapshot()}
            onHelp={showHelp ? () => help.open({ errorCode: desc.code, screen: 'room/final-round', action: 'load_round_two' }) : undefined}
            colors={colors}
          />
        </View>
        {leaveDialog}
      </SafeAreaView>
    );
  }

  // Real room (repository) or a plain preview: the redesigned screen. The scenario picker keeps the QA layout below.
  if (!shouldShowScenarioPicker) {
    const sent = submissionState === 'pending' || submissionState === 'ack';
    const failed = submissionState === 'error';
    const showSubmitHelp = Boolean(failed && help && submitFailureCode && describeError({ messageKey: submitFailureCode }).reportable
      && (submitRetryCount >= 2 || submitFailureCode === 'MALFORMED_RESPONSE' || submitFailureCode === 'CONTRACT_MISMATCH'));
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        {failed && errorMessage ? <ToastNotice
          title="Chưa gửi được phiếu"
          message={errorMessage}
          tone="error"
          triggerKey={submitRetryCount}
          actionLabel={showSubmitHelp ? 'Báo lỗi' : undefined}
          actionAccessibilityLabel={showSubmitHelp ? 'Báo lỗi hoặc cần trợ giúp' : undefined}
          onAction={showSubmitHelp ? () => help!.open({ errorCode: submitFailureCode!, screen: 'room/final-round', action: 'submit_ballot', requestId: submitFailureRequestId }) : undefined}
        /> : null}
        {waitingError ? <ToastNotice title={waitingError} tone="error" /> : null}
        {sent ? (
          <>
            <RoundWaitingView
              pending={submissionState === 'pending'}
              waiting={isWaitingForMembers}
              needsRoundTwo={false}
              finished={roomFinished || Boolean(result && !isWaitingForMembers)}
              countdown={waitingCountdown}
              acknowledged={rosterAcknowledgedCount}
              total={totalRosterCount}
              isHost={isHost}
              canFinish={canHostEarlyFinish}
              onFinish={handleHostEarlyFinish}
              colors={colors}
            />
            {result && !isWaitingForMembers && onFinish ? <AppButton label="Xem kết quả" onPress={() => onFinish(result)} colors={colors} style={styles.sentButton} /> : null}
            {offerWaitingRetry ? (
              <AppButton label={isRetryingWaiting ? 'Đang thử lại…' : 'Thử lại vào phòng chờ'} disabled={isRetryingWaiting} variant="text" onPress={handleRetryWaiting} colors={colors} style={styles.sentButton} />
            ) : null}
          </>
        ) : (
          <RoundTwoView
            candidates={candidates}
            choices={choices}
            cap={enforceCap ? eliminationCap : candidates.length}
            removed={removedCount}
            locked={isLocked}
            submitting={false}
            failed={failed}
            allRemoved={allRemoved}
            onChoose={handleToggleChoice}
            onKeepAll={handleSetAllKeep}
            onSubmit={() => void handleSubmit(failed ? 'consensus' : undefined)}
            colors={colors}
          />
        )}
        {leaveDialog}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      <AppHeader variant="back" title="Bình chọn · Vòng 2" centeredTitle hideDivider onPressBack={onBack} colors={colors} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <FinalRoundHeaderAndOutcome
          showScenarioPicker={shouldShowScenarioPicker}
          submissionState={submissionState}
          scenario={scenario}
          setScenario={setScenario}
          receipt={receipt}
          candidatesLength={candidates.length}
          isWaitingForMembers={isWaitingForMembers}
          result={result}
          errorMessage={errorMessage}
          eliminationCap={eliminationCap}
          removedCount={removedCount}
          capNotice={capNotice}
          waitingCountdown={waitingCountdown}
          isHost={isHost}
          setIsHost={setIsHost}
          rosterAcknowledgedCount={rosterAcknowledgedCount}
          setRosterAcknowledgedCount={setRosterAcknowledgedCount}
          totalRosterCount={totalRosterCount}
          canHostEarlyFinish={canHostEarlyFinish}
          onHostEarlyFinish={handleHostEarlyFinish}
          onFinish={() => result && onFinish?.(result)}
          onRetryConsensus={() => {
            setScenario('consensus');
            void handleSubmit('consensus');
          }}
          colors={colors}
        />

        {/* Waiting error banner with retry (F4) */}
        {offerWaitingRetry ? (
          <View>
            {waitingError ? <ToastNotice title={waitingError} tone="error" /> : null}
            <AppButton
              label={isRetryingWaiting ? 'Đang thử lại…' : 'Thử lại vào hàng chờ Vòng 2'}
              disabled={isRetryingWaiting}
              variant="text"
              onPress={handleRetryWaiting}
              colors={colors}
            />
          </View>
        ) : null}

        <View style={styles.batchActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chọn giữ tất cả"
            accessibilityState={{ disabled: isLocked }}
            onPress={handleSetAllKeep}
            disabled={isLocked}
            style={[
              styles.batchButton,
              {
                borderColor: colors.primary,
                backgroundColor: colors.soft,
                opacity: isLocked ? 0.6 : 1,
              },
            ]}
          >
            <Text style={[styles.batchButtonText, { color: colors.primary }]}>
              ✓ Giữ tất cả ({candidates.length} món)
            </Text>
          </Pressable>

          <View style={[styles.capIndicator, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.capIndicatorText, { color: colors.muted }]}>
              Giới hạn loại: tối đa {eliminationCap} món (Cap 30%)
            </Text>
          </View>
        </View>

        <View style={styles.candidateList}>
          {candidates.map((dish, index) => (
            <CandidateKeepRemoveCard
              key={dish.roundDishId}
              dish={dish}
              index={index}
              currentChoice={choices[dish.roundDishId] || 'KEEP'}
              isLocked={isLocked}
              canRemove={!enforceCap || removedCount < eliminationCap}
              onToggleChoice={handleToggleChoice}
              colors={colors}
            />
          ))}
        </View>

        <View style={styles.submitSection}>
          <Text style={[styles.submitHint, { color: colors.muted }]}>
            {submissionState === 'ack'
              ? 'Lựa chọn Vòng 2 đã được nộp và ghi nhận trên hệ thống.'
              : allRemoved
              ? `Bạn đang chọn LOẠI TẤT CẢ các món (${removedCount}/${candidates.length}). Nhấn bên dưới để xác nhận.`
              : `Bạn đang giữ ${keptCount} món và loại ${removedCount}/${eliminationCap} món. Nhấn bên dưới để xác nhận.`}
          </Text>

          <AppButton
            label={
              submissionState === 'pending'
                ? 'Đang gửi phiếu Vòng 2…'
                : submissionState === 'ack'
                ? 'Đã nộp phiếu Vòng 2 (Đã xác nhận)'
                : submissionState === 'error'
                ? 'Thử lại nộp phiếu Vòng 2'
                : 'Xác nhận nộp Vòng 2'
            }
            disabled={isLocked}
            loading={submissionState === 'pending'}
            onPress={() => {
              if (submissionState === 'error') {
                void handleSubmit('consensus');
              } else {
                setConfirmModalVisible(true);
              }
            }}
            colors={colors}
          />
        </View>

        {onBack ? (
          <AppButton label="Quay lại Vòng 1" variant="text" onPress={onBack} colors={colors} />
        ) : null}
      </ScrollView>

      {/* Confirmation SheetDialog */}
      <SheetDialog
        visible={confirmModalVisible}
        title="Xác nhận nộp phiếu Vòng 2"
        onClose={() => setConfirmModalVisible(false)}
        colors={colors}
      >
        <View style={styles.modalBody}>
          <Text style={[styles.modalText, { color: colors.text }]}>
            Bạn đã chọn:
          </Text>
          <View style={[styles.modalSummaryBox, { backgroundColor: colors.soft }]}>
            <Text style={[styles.summaryItem, { color: colors.primary }]}>
              ✓ Giữ lại: <Text style={{ fontWeight: '800' }}>{keptCount}</Text> món
            </Text>
            <Text style={[styles.summaryItem, { color: colors.danger }]}>
              ✕ Đã loại: <Text style={{ fontWeight: '800' }}>{removedCount}</Text> / {eliminationCap} món tối đa
            </Text>
          </View>

          {allRemoved ? (
            <Text style={[styles.modalWarning, { color: colors.danger }]}>
              ⚠ Chú ý: Bạn đang chọn loại tất cả các món. Nếu cả nhóm cùng loại hết, phiên sẽ kết thúc mà chưa chốt được món.
            </Text>
          ) : (
            <Text style={[styles.modalHint, { color: colors.muted }]}>
              Món được giữ lại sẽ được hệ thống tính điểm đồng thuận để chọn ra quán quân. Sau khi gửi sẽ không thể hoàn tác.
            </Text>
          )}

          <View style={styles.modalActions}>
            <AppButton
              label="Quay lại chỉnh sửa"
              variant="text"
              onPress={() => setConfirmModalVisible(false)}
              colors={colors}
            />
            <AppButton
              label="Chốt phiếu ngay"
              onPress={() => void handleSubmit()}
              colors={colors}
            />
          </View>
        </View>
      </SheetDialog>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  sentButton: { marginHorizontal: 24, marginBottom: 24 },
  helpFooter: { paddingBottom: 16, alignItems: 'center' },
  leaveBody: { fontSize: 14, lineHeight: 20 },
  content: { padding: CONTAINER_GUTTER, gap: 16, ...CONTAINER_STYLE },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 },
  loadingText: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  batchActionsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  batchButton: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1.5 },
  batchButtonText: { fontSize: 13, fontWeight: '700' },
  capIndicator: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1 },
  capIndicatorText: { fontSize: 11, fontWeight: '600' },
  candidateList: { gap: 16 },
  submitSection: { gap: 8, marginTop: 8 },
  submitHint: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  modalBody: { gap: 14, paddingVertical: 8 },
  modalText: { fontSize: 14 },
  modalSummaryBox: { padding: 12, borderRadius: 8, backgroundColor: '#f5f5f5', gap: 6 },
  summaryItem: { fontSize: 14, fontWeight: '600' },
  modalWarning: { fontSize: 12, lineHeight: 17, fontWeight: '700' },
  modalHint: { fontSize: 12, lineHeight: 17 },
  modalActions: { gap: 8, marginTop: 12 },
});
