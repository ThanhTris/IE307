import { StyleSheet, View } from 'react-native';
import { radii, spacing } from '../../theme/tokens';
import { SkeletonBlock } from '../feedback/SkeletonBlock';
import type { ComponentThemeProps } from '../types';

/** Loading placeholder shaped like `AvatarRow`, so the card keeps its height when the friends arrive. */
export function AvatarRowSkeleton({ label = 'Đang tải', count = 4, colors }: ComponentThemeProps & { label?: string; count?: number }) {
  return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" testID="avatar-row-skeleton" style={styles.row}>
    {Array.from({ length: count }, (_, index) => <View key={index} style={styles.item}>
      <SkeletonBlock width={48} height={48} radius={radii.pill} colors={colors} />
      <SkeletonBlock width={44} height={10} colors={colors} />
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.xs },
  item: { width: 64, alignItems: 'center', gap: spacing.sm },
});
