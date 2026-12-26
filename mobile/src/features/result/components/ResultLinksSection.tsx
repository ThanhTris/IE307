import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { resultPanel } from './resultPanel';
import { useResultAction } from '../hooks/useResultAction';
import type { ResultExternalAction, ResultPresentationActions, ScoredResult } from '../services/resultPresentation';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** Links out for the winning dish. No places API, map key or device location (ADR-033). */
export function ResultLinksSection({ result, actions }: { result: ScoredResult; actions: ResultPresentationActions }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), action = useResultAction(result.resultId);
  // Two short labels stay side by side until large text (130%), then stack at full width.
  const { large: stackSocial, v, iconSize } = useTextScale();
  if (result.status !== 'DECIDED' || !result.winner) return null;
  const external = (kind: ResultExternalAction) => { void action.run(kind === 'maps' ? 'Mở bản đồ' : kind, actions.onExternalAction ? () => actions.onExternalAction!(kind, { resultId: result.resultId, dishId: result.winner!.dishId, dishName: result.winner!.name }) : undefined); };
  const disabled = !actions.onExternalAction || action.busy;
  return <View style={[styles.group, { gap: v(12) }]}>
    <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }, textStyle(700)]}>Tìm quán ăn</Text>
    <LinkButton label="Mở Google Maps" icon={<MaterialCommunityIcons name="google-maps" size={iconSize(20)} color={colors.onPrimary} />} primary colors={colors} disabled={disabled} onPress={() => external('maps')} />
    <Text accessibilityRole="header" style={[styles.subheading, { color: colors.text }, textStyle(600)]}>Xem review món</Text>
    <View style={[styles.social, stackSocial && styles.socialStacked]}>
      <LinkButton label="TikTok" icon={<Ionicons name="logo-tiktok" size={iconSize(20)} color={colors.text} />} colors={colors} disabled={disabled} onPress={() => external('tiktok')} style={[styles.button, stackSocial && styles.buttonStacked]} />
      <LinkButton label="YouTube" icon={<Ionicons name="logo-youtube" size={iconSize(22)} color="#E11D48" />} colors={colors} disabled={disabled} onPress={() => external('youtube')} style={[styles.button, stackSocial && styles.buttonStacked]} />
    </View>
    {action.message ? <ToastNotice title={action.message} tone="error" /> : null}
  </View>;
}
const baseStyles = StyleSheet.create({ group: { gap: 12 }, heading: { fontSize: 18, lineHeight: 26 }, subheading: { fontSize: 15, lineHeight: 22, marginTop: 4 }, social: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, socialStacked: { flexDirection: 'column' }, button: { flexGrow: 1, flexBasis: 130 }, buttonStacked: { flexBasis: undefined, width: '100%' } });

function LinkButton({ label, icon, primary, disabled, onPress, colors, style }: { label: string; icon: React.ReactNode; primary?: boolean; disabled?: boolean; onPress: () => void; colors: ReturnType<typeof useShellTheme>['colors']; style?: object }) {
  const linkStyles = useScaledStyles(baseLinkStyles);
  const { textStyle } = useAppFonts(), { v, h, large } = useTextScale();
  const { dark } = useShellTheme(), panel = resultPanel(colors, dark);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [linkStyles.button, { minHeight: v(48), paddingHorizontal: h(16), paddingVertical: v(10) }, { backgroundColor: primary ? colors.primary : panel.button, borderColor: primary ? colors.primary : panel.border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}>
    {icon}<Text numberOfLines={large ? undefined : 1} style={[linkStyles.label, { color: primary ? colors.onPrimary : colors.text }, textStyle(600)]}>{label}</Text>
  </Pressable>;
}
const baseLinkStyles = StyleSheet.create({ button: { minHeight: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, label: { flexShrink: 1, fontSize: 15, lineHeight: 22 } });
