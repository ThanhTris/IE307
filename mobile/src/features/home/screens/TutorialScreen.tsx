import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, AppIcon, type VoteValue } from '../../../shared/ui';
import { FOCUSED_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { spacing } from '../../../shared/theme/tokens';
import { TutorialRoomScene } from '../components/TutorialRoomScene';
import { TutorialLobbyScene } from '../components/TutorialLobbyScene';
import { TutorialSampleCard } from '../components/TutorialSampleCard';
import { TutorialRoundTwoScene } from '../components/TutorialRoundTwoScene';
import { TutorialResultScene } from '../components/TutorialResultScene';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

const steps = [
  { title: 'Tạo hoặc vào phòng', lines: ['Một người tạo phòng và chọn số món (10–20).', 'Người khác vào bằng mã 6 ký tự hoặc quét QR, tối đa 20 người.'] },
  { title: 'Chọn khẩu vị rồi bắt đầu', lines: ['Mỗi người chọn khẩu vị để báo đã sẵn sàng.', 'Mọi người xong thì chủ phòng bấm Bắt đầu.'] },
  { title: 'Vòng 1: chọn món', lines: ['Vuốt thẻ hoặc bấm nút.', 'Có người Không ăn thì món đó thua.'] },
  { title: 'Vòng 2: loại bớt món', lines: ['Chỉ mở khi vòng 1 chưa chốt được món.', 'Tick vài món không muốn ăn rồi gửi, hoặc không loại món nào. Cả phòng chờ tối đa 60 giây.'] },
  { title: 'Chốt món, đi ăn', lines: ['Xem món thắng và 3 món đứng đầu.', 'Mở Google Maps tìm quán, xem món trên TikTok và YouTube.'] },
];

/** Every action is local practice: no repository, session or live room dependency. */
export function TutorialScreen({ onExit, onComplete }: { onExit: () => void; onComplete?: () => void }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  const [step, setStep] = useState(0);
  const finished = useRef(false);
  const [vote, setVote] = useState<VoteValue>();
  const [tried, setTried] = useState<readonly VoteValue[]>([]);
  const applyVote = useCallback((value: VoteValue) => {
    setVote(value);
    setTried(current => current.includes(value) ? current : [...current, value]);
  }, []);
  const back = useCallback(() => { if (step === 0) onExit(); else setStep(value => value - 1); }, [onExit, step]);
  const last = step === steps.length - 1;
  const next = () => {
    if (!last) { setStep(value => value + 1); return; }
    if (finished.current) return;
    finished.current = true;
    onComplete?.();
    onExit();
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [back]);
  const current = steps[step]!;
  return <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
    <View style={styles.top}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={back} style={styles.back}><AppIcon name="back" size={28} color={colors.text} scaleWith="title" /></Pressable>
        <Text accessibilityLabel={`Bước ${step + 1} trên ${steps.length}`} style={[styles.count, { color: colors.muted }, textStyle(600)]}>{`Bước ${step + 1}/${steps.length}`}</Text>
        {/* Balances the back button so the step counter stays centred. */}
        <View style={styles.balance} />
      </View>
      <View accessible={false} style={styles.track}>
        {steps.map((item, index) => <View key={item.title} style={[styles.segment, { backgroundColor: index <= step ? colors.primary : colors.line }]} />)}
      </View>
    </View>
    <ScrollView key={step} style={styles.scroll} contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }, textStyle(700)]}>{current.title}</Text>
      {current.lines.map(line => <Text key={line} style={[styles.line, { color: colors.muted }, textStyle(400)]}>{line}</Text>)}
      <View style={styles.scene}>
        {step === 0 ? <TutorialRoomScene />
          : step === 1 ? <TutorialLobbyScene />
            : step === 2 ? <TutorialSampleCard vote={vote} tried={tried} onVote={applyVote} />
              : step === 3 ? <TutorialRoundTwoScene />
                : <TutorialResultScene />}
      </View>
    </ScrollView>
    <View style={styles.footer}>
      <AppButton testID="tutorial-next-btn" label={last ? 'Xong' : 'Tiếp'} onPress={next} colors={colors} />
    </View>
  </SafeAreaView>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  top: { ...FOCUSED_STYLE, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, gap: spacing.xs },
  bar: { flexDirection: 'row', alignItems: 'center' },
  back: { minWidth: 48, minHeight: 48, marginLeft: -spacing.md, alignItems: 'center', justifyContent: 'center' },
  count: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 20 },
  balance: { width: 36 },
  track: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, ...FOCUSED_STYLE, paddingHorizontal: spacing.xxl, paddingVertical: spacing.xl, gap: spacing.sm },
  title: { fontSize: 24, lineHeight: 32, textAlign: 'center' },
  line: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  scene: { flexGrow: 1, justifyContent: 'center', paddingTop: spacing.xs },
  footer: { ...FOCUSED_STYLE, paddingHorizontal: spacing.xxl, paddingTop: spacing.sm, paddingBottom: spacing.lg },
});
