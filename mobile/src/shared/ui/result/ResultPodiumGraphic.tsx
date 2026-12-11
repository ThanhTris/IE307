import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../forms/ScaledText';
import { lightColors, spacing, typography } from '../../theme/tokens';
import type { ComponentThemeProps } from '../types';
import type { PodiumDish } from './ResultPodium';
import { ResultDishArtwork } from './ResultDishArtwork';
import { useTextScale } from '../../lib/textScale';
import RankOneBase from '../../../../assets/brand/result/rank-1-base.svg';
import RankOneLaurel from '../../../../assets/brand/result/rank-1-laurel.svg';
import RankTwoBase from '../../../../assets/brand/result/rank-2-base.svg';
import RankTwoLaurel from '../../../../assets/brand/result/rank-2-laurel.svg';
import RankThreeBase from '../../../../assets/brand/result/rank-3-base.svg';
import RankThreeLaurel from '../../../../assets/brand/result/rank-3-laurel.svg';

const artworkWidth = 112;
const rankArt = {
  1: { Base: RankOneBase, Laurel: RankOneLaurel, height: 146 },
  2: { Base: RankTwoBase, Laurel: RankTwoLaurel, height: 112 },
  3: { Base: RankThreeBase, Laurel: RankThreeLaurel, height: 92 },
};

/** One dish per pedestal: the rank is the dish's position in the server's order (ties are already broken there). */
export function ResultPodiumGraphic({ dishes, colors = lightColors }: ComponentThemeProps & { dishes: PodiumDish[] }) {
  const { width, fontScale } = useWindowDimensions();
  // Large text: names and scores would break inside a 100dp column, so they move to a list under the pedestals.
  const { large } = useTextScale();
  const layoutKey = JSON.stringify([width, fontScale, dishes.map(item => [item.id, item.rank, item.name])]);
  const [measured, setMeasured] = useState({ key: layoutKey, name: 0 });
  // Names share one height so the pedestals start level.
  const nameHeight = measured.key === layoutKey ? measured.name : 0;
  const measureName = (height: number) => {
    const rounded = Math.ceil(height);
    setMeasured(previous => {
      const current = previous.key === layoutKey ? previous : { key: layoutKey, name: 0 };
      return rounded > current.name ? { key: layoutKey, name: rounded } : current;
    });
  };
  const bySlot = new Map<PodiumDish['rank'], PodiumDish>();
  for (const dish of dishes) if (!bySlot.has(dish.rank)) bySlot.set(dish.rank, dish);
  // Empty slots keep rank 1 centered at the same width in every result.
  const podiumOrder = [2, 1, 3] as const;
  const contentWidth = Math.min(width, 480) - 2 * spacing.xxl;
  const columnWidth = Math.min(artworkWidth, contentWidth / 3);
  const columnScale = columnWidth / artworkWidth;
  const heightScale = large ? columnScale : Math.max(columnScale, fontScale * 0.8);
  return <View style={styles.group}>
    <View accessibilityLabel="Bảng xếp hạng món ăn" style={[styles.row, { borderBottomColor: colors?.line }]}>
      {podiumOrder.map(rank => {
        const item = bySlot.get(rank);
        const imageSize = rank === 1 ? columnWidth : 96 * columnScale;
        return (
          <View key={rank} testID={`podium-slot-${rank}`} style={{ width: columnWidth }}>
            <View testID={`podium-group-${rank}`} style={item ? undefined : styles.emptySlot}>
              {item ? <View testID={`podium-dishes-${rank}`} style={styles.dishStack}>
                <View testID={`podium-${item.id}`} style={[styles.column, { width: columnWidth }]}>
                  <ResultDishArtwork source={item.imageSource} uri={item.imageUri} imageScale={item.imageScale} label={item.name} size={imageSize} winner={item.winner} colors={colors} />
                  {large ? null : <View testID={`podium-name-${item.id}`} style={[styles.textSlot, { minHeight: nameHeight }]}>
                    <Text textBreakStrategy="balanced" onLayout={event => measureName(event.nativeEvent.layout.height)} style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                  </View>}
                </View>
              </View> : null}
              <RankPedestal rank={rank} scoreLabel={item?.scoreLabel} showScore={!large} heightScale={heightScale} colors={colors} />
            </View>
          </View>
        );
      })}
    </View>
    {/* The score is glued to its unit: a long dish name moves "· 1 điểm" down as a whole. */}
    {large ? <View testID="podium-list" style={styles.list}>
      {([1, 2, 3] as const).map(rank => bySlot.get(rank)).map(item => item ? <View key={item.id} testID={`podium-name-${item.id}`} style={[styles.listRow, { borderBottomColor: colors?.line }]}>
        <Text style={[styles.listName, { color: colors.text }]}>{`${item.rank}. ${item.name}`}{item.scoreLabel ? <Text style={{ color: colors.muted }}>{` ·\u00a0${item.scoreLabel.replace(/ /g, '\u00a0')}`}</Text> : null}</Text>
      </View> : null)}
    </View> : null}
  </View>;
}
function RankPedestal({ rank, scoreLabel, showScore, heightScale, colors = lightColors }: {
  rank: PodiumDish['rank'];
  scoreLabel?: string;
  showScore: boolean;
  heightScale: number;
  colors?: ComponentThemeProps['colors'];
}) {
  const { Base, Laurel, height } = rankArt[rank];
  const artHeight = height * heightScale;
  const isDark = colors.bg !== lightColors.bg;
  const baseColor = isDark
    ? (rank === 1 ? colors.primary : colors.softRaised)
    : (rank === 1 ? '#46C34F' : '#B9CB9B');
  const laurelColor = isDark
    ? (rank === 1 ? '#86EFAC' : colors.green)
    : (rank === 1 ? '#B9CB9B' : '#46C34F');
  const rankTextColor = isDark
    ? (rank === 1 ? colors.onPrimary : colors.text)
    : (rank === 1 ? lightColors.onPrimary : lightColors.text);
  const scoreTextColor = isDark
    ? (rank === 1 ? colors.onPrimary : colors.text)
    : lightColors.text;
  return (
    <View
      accessible
      accessibilityLabel={scoreLabel ? `Hạng ${rank} · ${scoreLabel}` : `Hạng ${rank}`}
      testID={`podium-bar-${rank}`}
      style={[styles.bar, { minHeight: artHeight + (scoreLabel && showScore ? spacing.lg : 0) }]}
    >
      <Base width="100%" height="100%" color={baseColor} style={styles.vector} accessible={false} pointerEvents="none" />
      <View style={styles.rankArea}>
        <Laurel
          width="100%"
          height={artHeight}
          color={laurelColor}
          style={[styles.vector, { top: '50%', transform: [{ translateY: -artHeight / 2 }] }]}
          accessible={false}
          pointerEvents="none"
        />
        <Text style={[styles.rank, { color: rankTextColor }]}>{rank}</Text>
      </View>
      {scoreLabel && showScore ? <Text style={[styles.score, { color: scoreTextColor }]}>{scoreLabel}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // An empty rank keeps its width so rank 1 stays centered, but shows no pedestal (Figma result frames).
  emptySlot: { opacity: 0 },
  group: { paddingTop: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  dishStack: { marginBottom: spacing.sm, gap: spacing.sm },
  column: { minWidth: 0, alignItems: 'center', gap: spacing.sm },
  textSlot: { width: '100%', justifyContent: 'center' },
  name: { ...typography.bodyBold, fontSize: 18, lineHeight: 25, textAlign: 'center', paddingHorizontal: spacing.xs },
  bar: { width: '100%', justifyContent: 'center', gap: spacing.xs },
  rankArea: { alignItems: 'center', marginTop: spacing.xs },
  rank: { fontFamily: 'InterBold', fontSize: 52, lineHeight: 64 },
  score: { ...typography.bodyBold, textAlign: 'center', paddingHorizontal: spacing.xs, marginBottom: spacing.xs },
  vector: { position: 'absolute', top: 0, left: 0 },
  list: { marginTop: spacing.md },
  listRow: { paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  listName: { ...typography.bodyBold },
});
