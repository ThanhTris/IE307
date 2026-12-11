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
  { title: 'Tạo hoặc vào phòng', line: 'Một người tạo phòng, cả nhóm vào bằng mã hoặc QR.' },
  { title: 'Chọn khẩu vị rồi bắt đầu', line: 'Mọi người sẵn sàng thì chủ phòng bấm Bắt đầu.' },
  { title: 'Vòng 1: chọn từng món', line: 'Thử ngay trên thẻ, hoặc bấm nút bên dưới.' },
  { title: 'Vòng 2: loại bớt món', line: 'Chưa chốt được thì mỗi người loại vài món không muốn ăn.' },
  { title: 'Chốt món, đi ăn', line: 'Tìm quán trên Google Maps, xem món trên TikTok và YouTube.' },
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
        <Pressable testID="tutorial-skip-btn" accessibilityRole="button" accessibilityLabel="Bỏ qua hướng dẫn" onPress={onExit} style={styles.skip}><Text style={[styles.skipText, { color: colors.muted }, textStyle(600)]}>Bỏ qua</Text></Pressable>
      </View>
      <View accessible={false} style={styles.track}>
        {steps.map((item, index) => <View key={item.title} style={[styles.segment, { backgroundColor: index <= step ? colors.primary : colors.line }]} />)}
      </View>
    </View>
    <ScrollView key={step} style={styles.scroll} contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }, textStyle(700)]}>{current.title}</Text>
      <Text style={[styles.line, { color: colors.muted }, textStyle(400)]}>{current.line}</Text>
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
  skip: { minWidth: 48, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { fontSize: 14, lineHeight: 21 },
  track: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, ...FOCUSED_STYLE, paddingHorizontal: spacing.xxl, paddingVertical: spacing.xl, gap: spacing.sm },
  title: { fontSize: 24, lineHeight: 32, textAlign: 'center' },
  line: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  scene: { flexGrow: 1, justifyContent: 'center', paddingTop: spacing.md },
  footer: { ...FOCUSED_STYLE, paddingHorizontal: spacing.xxl, paddingTop: spacing.sm, paddingBottom: spacing.lg },
});
