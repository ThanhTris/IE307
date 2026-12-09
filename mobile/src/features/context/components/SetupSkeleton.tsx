import { StyleSheet, View } from 'react-native';
import type { ComponentThemeProps } from '../../../shared/ui';
import { SkeletonBlock } from '../../../shared/ui/feedback/SkeletonBlock';

/** Skeleton of the room-setup form shown while the first read is in flight. */
export function SetupSkeleton({ colors, label = 'Đang tải' }: ComponentThemeProps & { label?: string }) {
  // Same shape as the setup screen: 2×2 meal tiles, the time switch, the dish count, 2×2 budget tiles.
  const section = (chipHeight: number) => <View style={styles.section}>
    <SkeletonBlock width="38%" height={18} colors={colors} />
    <View style={styles.grid}>{Array.from({ length: 4 }, (_, index) => <SkeletonBlock key={index} width="48%" height={chipHeight} radius={16} colors={colors} />)}</View>
  </View>;
  return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" style={styles.root}>
    {section(68)}
    <View style={styles.section}><SkeletonBlock width="30%" height={18} colors={colors} /><SkeletonBlock height={52} radius={16} colors={colors} /></View>
    <View style={styles.section}><SkeletonBlock width="52%" height={18} colors={colors} /><SkeletonBlock height={96} radius={16} colors={colors} /></View>
    {section(68)}
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: 24 },
  section: { gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
});
