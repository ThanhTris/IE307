import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { PoolDish } from '../../../data/api';
import { AppButton, AppIcon, SheetDialog, type Palette, type VoteValue } from '../../../shared/ui';
import type { ErrorCode } from '../../../data/api/contracts';
import { describeError } from '../../../shared/errors/describeError';
import { RoundHeader } from './RoundHeader';
import { SwipeDishCard } from './SwipeDishCard';
import { CONTAINER_GUTTER, CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useTextScale } from '../../../shared/lib/textScale';

/**
 * Round 1 as a single flashcard deck: header (title, undo and help on the right), progress bar and the card centred
 * in the remaining space. Answering the last card sends the ballot by itself; `retry` only shows when sending failed.
 */
export function FlashcardRoundView({ pool, votes, index, retry, locked, canUndo, failureCode, onVote, onUndo, onRetry, colors }: {
  pool: PoolDish[]; votes: Record<string, VoteValue>; index: number; retry: boolean; locked: boolean; canUndo: boolean;
  failureCode?: ErrorCode; retryCount?: number;
  onVote: (dish: PoolDish, vote: VoteValue) => void; onUndo: () => void; onRetry: () => void; colors: Palette;
}) {
  const { large } = useTextScale();
  const [help, setHelp] = useState(false);
  const [flipNext, setFlipNext] = useState(false);
  const voted = pool.filter(dish => votes[dish.roundDishId]).length;
  const dish = pool[index];
  const failureDesc = failureCode ? describeError({ messageKey: failureCode }) : undefined;
  const iconButton = (label: string, name: 'undo' | 'help', onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} hitSlop={6} onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.soft : 'transparent', opacity: disabled ? 0.35 : 1 }]}>
      <AppIcon name={name} size={22} color={colors.text} scaleWith="title" />
    </Pressable>
  );
  return <View testID="round-one-screen" style={styles.root}>
    <RoundHeader title="Vòng 1" colors={colors}>
      {iconButton('Hoàn tác', 'undo', onUndo, !canUndo || locked)}
      {iconButton('Hướng dẫn', 'help', () => setHelp(true))}
    </RoundHeader>

    <Text style={[styles.progressText, { color: colors.text }]}>{voted}/{pool.length} món</Text>
    <View style={[styles.track, { backgroundColor: colors.soft }]}>
      <View style={[styles.fill, { width: `${pool.length ? (voted / pool.length) * 100 : 0}%`, backgroundColor: colors.primary }]} />
    </View>

    <View style={styles.deck}>
      {retry || !dish ? <View style={[styles.retry, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <View style={[styles.retryBadge, { backgroundColor: colors.warm }]}>
          <AppIcon scaleWith="none" name="warning" size={26} color={colors.warning} />
        </View>
        <Text style={[styles.retryTitle, { color: colors.text }]}>{failureDesc?.title ?? 'Chưa gửi được phiếu'}</Text>
        <Text style={[styles.retryBody, { color: colors.muted }]}>Phiếu của bạn đã được giữ lại, hãy thử gửi lại.</Text>
        <AppButton testID="round-one-retry-btn" label="Thử lại" onPress={onRetry} loading={locked} colors={colors} style={styles.retryButton} />
      </View> : <CardStack large={large}>
        <SwipeDishCard key={dish.roundDishId} dish={dish} currentVote={votes[dish.roundDishId]} disabled={locked} enterFlip={flipNext} onVote={vote => { setFlipNext(vote === 'WANT'); onVote(dish, vote); }} colors={colors} />
      </CardStack>}
    </View>

    <SheetDialog visible={help} title="Cách chọn món" presentation="dialog" showHandle={false} closeLabel="Đã hiểu" onClose={() => setHelp(false)} colors={colors}>
      <View style={styles.helpList}>
        {[['Vuốt phải', 'Ăn được'], ['Vuốt trái', 'Không ăn'], ['Chạm 2 lần', 'Muốn ăn']].map(([gesture, meaning]) => (
          <View key={gesture} style={styles.helpRow}>
            <Text style={[styles.helpGesture, { color: colors.text }]}>{gesture}</Text>
            <Text style={[styles.helpMeaning, { color: colors.muted }]}>{meaning}</Text>
          </View>
        ))}
      </View>
    </SheetDialog>
  </View>;
}

/**
 * Large text makes the card taller than a short screen, so it may scroll up and down. Sideways drags still belong to the
 * card, which claims them before the scroll view and keeps them.
 */
function CardStack({ large, children }: { large: boolean; children: ReactNode }) {
  return large
    ? <ScrollView testID="round-one-card-stack" showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.scrollContent}>{children}</ScrollView>
    : <View testID="round-one-card-stack" style={styles.stack}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: CONTAINER_GUTTER, paddingBottom: 24, ...CONTAINER_STYLE },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  progressText: { fontFamily: 'InterSemiBold', fontSize: 14, marginBottom: 6 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  deck: { flex: 1, justifyContent: 'center' },
  stack: { justifyContent: 'center' },
  // Edge to edge, so a card flying off is not clipped at the screen's side margin.
  scroll: { marginHorizontal: -CONTAINER_GUTTER },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: CONTAINER_GUTTER, paddingTop: 12 },
  retry: { borderWidth: 1, borderRadius: 24, padding: 24, alignItems: 'center', gap: 10 },
  retryBadge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  retryTitle: { fontFamily: 'InterBold', fontSize: 18, lineHeight: 26, textAlign: 'center' },
  retryBody: { fontFamily: 'InterRegular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  retryButton: { alignSelf: 'stretch', marginTop: 6 },
  helpList: { gap: 12 },
  helpRow: { flexDirection: 'row', justifyContent: 'space-between' },
  helpGesture: { fontFamily: 'InterSemiBold', fontSize: 15 },
  helpMeaning: { fontFamily: 'InterRegular', fontSize: 15 },
});
