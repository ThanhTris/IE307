import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { CONTAINER_GUTTER } from '../../../shared/ui/layout/ScreenContainer';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * A long description or large text makes the card taller than a short screen, so it may scroll up and down (`scrollable`).
 * Sideways drags still belong to the card, which claims them before the scroll view and keeps them.
 */
export function CardStack({ scrollable = true, children }: { scrollable?: boolean; children: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  // A card that fits stays in a plain View, so a swipe is never shared with a scroll view (the way it was before).
  if (!scrollable) return <View testID="round-one-card-stack" style={styles.stack}>{children}</View>;
  return <ScrollView testID="round-one-card-stack" showsVerticalScrollIndicator={false} bounces={false} alwaysBounceVertical={false} overScrollMode="never" style={styles.scroll} contentContainerStyle={styles.scrollContent}>{children}</ScrollView>;
}

const baseStyles = StyleSheet.create({
  stack: { justifyContent: 'center' },
  // Edge to edge, so a card flying off is not clipped at the screen's side margin.
  scroll: { marginHorizontal: -CONTAINER_GUTTER },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: CONTAINER_GUTTER, paddingTop: 12 },
});
