import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, SheetDialog } from '../../../shared/ui';
import { ResultDishArtwork } from '../../../shared/ui/result/ResultDishArtwork';
import type { RankedDish } from '../services/resultPresentation';
import { lightColors } from '../../../shared/theme/tokens';

export function WinnerCelebration({ winner, match, imageSource, imageScale, onDismiss }: { winner: RankedDish; match?: { label: string; reason: string }; imageSource?: ImageSourcePropType; imageScale?: number; onDismiss: () => void }) {
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { height } = useWindowDimensions();
  // On a short screen the photo and spacing shrink, so "Chạm để bỏ qua" stays inside the dialog.
  const short = height < 760;
  // A rotated phone leaves about 210dp: without the photo and the medal the score, the tier and the hint all show.
  const flat = height < 480;
  const photo = Math.round(Math.max(112, Math.min(180, height * 0.2)));
  return <SheetDialog scrollable={false} visible title="Món chiến thắng" showTitle={false} presentation="dialog" colors={colors} showClose={false} showHandle={false} onClose={onDismiss} backdropColor="rgba(8,20,10,0.72)">
    <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: height * 0.84 }} contentContainerStyle={{ alignItems: 'center' }}><Pressable accessible={false} onPress={onDismiss} style={[styles.content, short && styles.contentShort, flat && styles.contentFlat]}>
      {flat ? null : <View accessible={false} style={styles.medal}>
        <Image source={require('../../../../assets/brand/result/laurel.png')} resizeMode="contain" style={styles.leaf} />
        <View style={[styles.circle, short && styles.circleShort, { backgroundColor: colors.green }]}><Text style={[styles.number, short && styles.numberShort, { color: lightColors.text }, textStyle(700)]}>1</Text></View>
        <Image source={require('../../../../assets/brand/result/laurel.png')} resizeMode="contain" style={[styles.leaf, { transform: [{ scaleX: -1 }] }]} />
      </View>}
      <Text accessibilityRole="header" style={[styles.name, { color: colors.text }, textStyle(700)]}>Món chiến thắng</Text>
      {flat ? null : <ResultDishArtwork source={imageSource} imageScale={imageScale} uri={winner.dish.artwork?.uri} label={winner.dish.name} winner size={photo} colors={colors} />}
      <Text style={[styles.name, { color: colors.text }, textStyle(700)]}>{winner.dish.name}</Text>
      <Text style={[styles.points, flat && styles.pointsFlat, { color: colors.text, backgroundColor: colors.warm }, textStyle(700)]}>{winner.score} điểm</Text>
      {match ? <View style={styles.match}>
        <Text testID="winner-match-tier" style={[styles.matchLabel, { color: colors.text }, textStyle(700)]}>{match.label}</Text>
        {short ? null : <Text style={[styles.matchReason, { color: colors.muted }, textStyle(400)]}>{match.reason}</Text>}
      </View> : null}
      <AppButton testID="winner-celebration-skip-btn" label="Chạm để bỏ qua" variant="text" onPress={onDismiss} colors={colors} />
    </Pressable></ScrollView>
  </SheetDialog>;
}
const styles = StyleSheet.create({ content: { alignItems: 'center', gap: 16 }, medal: { flexDirection: 'row', alignItems: 'center', gap: 12 }, leaf: { width: 24, height: 44 }, circle: { width: 64, height: 64, borderRadius: 32, justifyContent: 'center', alignItems: 'center' }, number: { color: '#FFFFFF', fontSize: 42, lineHeight: 54 }, name: { fontSize: 24, lineHeight: 32, textAlign: 'center' }, points: { fontSize: 26, lineHeight: 34, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12 }, contentShort: { gap: 8 }, contentFlat: { gap: 4 }, pointsFlat: { paddingVertical: 2 }, circleShort: { width: 48, height: 48, borderRadius: 24 }, numberShort: { fontSize: 30, lineHeight: 40 }, match: { alignItems: 'center', gap: 4 }, matchLabel: { fontSize: 18, lineHeight: 26, textAlign: 'center' }, matchReason: { fontSize: 13, lineHeight: 19, textAlign: 'center' } });
