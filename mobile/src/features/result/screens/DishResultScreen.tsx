import type { ReactNode } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { radii, spacing } from '../../../shared/theme/tokens';
import { AppIcon, ResultPodium } from '../../../shared/ui';
import { DishResultFrame } from '../components/DishResultFrame';
import { ImageCredits } from '../components/ImageCredits';
import { ResultCompanions } from '../components/ResultCompanions';
import { resultPanel } from '../components/resultPanel';
import { matchSummary, podiumOrder, tieNote, type ResultCompanion, type ScoredResult } from '../services/resultPresentation';
import { MatchTierNote } from '../components/MatchTierNote';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export type DishResultScreenProps = { result: ScoredResult; onHome: () => void; onNewSession: () => void; members?: readonly ResultCompanion[]; memberCount?: number; artworkSources?: Readonly<Record<string, ImageSourcePropType>>; children?: ReactNode };
export function DishResultScreen({ result, members = [], memberCount, artworkSources, children, ...frame }: DishResultScreenProps) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme(), { textStyle } = useAppFonts();
  const panel = resultPanel(colors, dark);
  // The server orders equal scores by WANT votes, then decision speed; the position on the podium follows that order.
  const ordered = podiumOrder(result.topDishes);
  const note = tieNote(ordered);
  const match = matchSummary(result, memberCount);
  const credits = ordered.flatMap(entry => entry.dish.artwork?.attribution ? [{ name: entry.dish.name, attribution: entry.dish.artwork.attribution }] : []);
  return <DishResultFrame {...frame}>
    <ResultPodium presentation="podium" colors={colors} dishes={ordered.map((entry, index) => ({ id: entry.dish.roundDishId, name: entry.dish.name, rank: (index + 1) as 1 | 2 | 3, winner: entry.isWinner, scoreLabel: `${entry.score} điểm`, imageSource: artworkSources?.[entry.dish.dishId], imageScale: 1, imageUri: entry.dish.artwork?.uri }))} />
    <ImageCredits credits={credits} />
    {match ? <MatchTierNote {...match} /> : null}
    {note ? <View style={[styles.note, { backgroundColor: colors.soft, borderColor: panel.border }]}>
      <AppIcon name="info" size={18} color={colors.link} />
      <Text style={[styles.noteText, { color: colors.text }, textStyle(400)]}>{note}</Text>
    </View> : null}
    <ResultCompanions members={members} />
    {children}
  </DishResultFrame>;
}
const baseStyles = StyleSheet.create({
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderWidth: 1, borderRadius: radii.lg, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 19 },
});
