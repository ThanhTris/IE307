import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, DishCount, StatusNotice } from '../../../shared/ui';
import { DishSetupFrame } from '../components/DishSetupFrame';
import { ChoiceGrid } from '../components/ChoiceGrid';
import { SetupChoice } from '../components/SetupChoice';
import { SetupSection } from '../components/SetupSection';
import { SetupCheckboxRow } from '../components/SetupCheckboxRow';
import { SetupInvitees } from '../components/SetupInvitees';
import { SetupTimeMode } from '../components/SetupTimeMode';
import { SetupScheduleSummary } from '../components/SetupScheduleSummary';
import { budgetOptions, changeSetupMeal, mealOptions, setupValidation, shortageStep, switchToNow, type SetupDraft, type SetupFriend } from '../services/dishSetup';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';

export function DishSetupScreen({ draft, onChange, onBack, onContinue, onSchedule, scheduleOpen, onFriends, guard, friends = [], hasRecentHistory, busy = false, readOnly = false, submitDisabled, notice, noticeTone = 'error', noticeTriggerKey, onReportError, extra, now = Date.now }: {
  draft: SetupDraft; onChange: (patch: Partial<SetupDraft>) => void; onBack: () => void; onContinue: () => void;
  onSchedule?: () => void; /** The schedule sheet is open: the time tab stays on "Hẹn giờ". */ scheduleOpen?: boolean; guard?: (draft: SetupDraft) => void; onFriends?: () => void; busy?: boolean; readOnly?: boolean; submitDisabled?: boolean; notice?: string; /** Red (server problem) or amber (offline, stale, blocked form). */ noticeTone?: 'error' | 'warning'; noticeTriggerKey?: number; onReportError?: () => void; extra?: React.ReactNode; now?: () => number;
  friends?: SetupFriend[]; hasRecentHistory?: boolean;
}) {
  const { colors } = useShellTheme();
  const invalid = setupValidation(draft, now());
  const disabled = busy || readOnly;
  return <DishSetupFrame title="Tạo phòng" onBack={onBack} busy={busy} footer={<AppButton testID="dish-setup-continue-btn" label="Chọn khẩu vị →" colors={colors} disabled={!!invalid || busy || submitDisabled} loading={busy} onPress={onContinue} />}>
    {notice ? <ToastNotice
      title={notice}
      tone={noticeTone}
      triggerKey={noticeTriggerKey}
      actionLabel={onReportError ? 'Báo lỗi' : undefined}
      actionAccessibilityLabel={onReportError ? 'Báo lỗi hoặc cần trợ giúp' : undefined}
      onAction={onReportError}
    /> : null}
    {readOnly ? <StatusNotice title="Chỉ chủ phòng được sửa thiết lập" message="Bạn vẫn có thể chọn khẩu vị riêng." colors={colors} /> : null}
    {invalid ? <ToastNotice title={invalid} tone="warning" /> : null}
    <SetupSection title="Buổi ăn" required><ChoiceGrid>{mealOptions.map(item => <SetupChoice key={item.id} fill label={item.label} icon={item.icon} stacked compact selected={draft.mealSlot === item.id} disabled={disabled} onPress={() => { if (guard) guard({ ...draft, mealSlot: item.id }); else onChange(changeSetupMeal(draft, item.id, now())); }} />)}</ChoiceGrid></SetupSection>
    <SetupSection title="Thời gian" required><SetupTimeMode scheduled={draft.timeMode === 'scheduled'} scheduleOpen={scheduleOpen} disabled={disabled} onNow={() => onChange(switchToNow(draft, now()))} onSchedule={onSchedule} />
      {draft.timeMode === 'scheduled' && draft.desiredAt && Number.isFinite(Date.parse(draft.desiredAt)) ? <SetupScheduleSummary value={draft.desiredAt} onEdit={onSchedule} disabled={disabled} /> : null}</SetupSection>
    <SetupSection title={draft.dishCount < 10 ? `Số món để lựa chọn · còn ${draft.dishCount} món phù hợp` : 'Số món để lựa chọn · 10–20'} required><DishCount value={draft.dishCount} min={Math.min(10, draft.dishCount)} onChange={dishCount => onChange({ dishCount: shortageStep(draft.dishCount, dishCount) })} disabled={disabled} colors={colors} layout="inline" /></SetupSection>
    <SetupSection title="Ngân sách mỗi người"><ChoiceGrid>{budgetOptions.map(item => <SetupChoice key={item.id ?? 'none'} fill label={item.label} icon={item.icon} selected={draft.budget === item.id} disabled={disabled} onPress={() => onChange({ budget: item.id })} />)}</ChoiceGrid></SetupSection>
    <SetupCheckboxRow label="Ưu tiên món khác 3 bữa gần đây" checked={hasRecentHistory === true && draft.avoidRecent} disabled={disabled || hasRecentHistory !== true} helper={hasRecentHistory === true ? 'Tránh 3 món đã chốt gần nhất của bạn.' : hasRecentHistory === false ? 'Cần ít nhất một bữa đã chốt trong Lịch sử.' : 'Chưa có dữ liệu lịch sử được cấp quyền.'} onPress={() => onChange({ avoidRecent: !draft.avoidRecent })} />
    {onFriends ? <SetupSection title="Rủ bạn ăn cùng"><SetupInvitees ids={draft.inviteeIds} friends={friends} onEdit={onFriends} disabled={disabled} /></SetupSection> : null}{extra}
  </DishSetupFrame>;
}
