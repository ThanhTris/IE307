import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { PoolDish } from '../../../data/api';
import { AppButton, AppIcon, HelpLink, IconBadge, SheetDialog, type Palette, type VoteValue } from '../../../shared/ui';
import type { ErrorCode } from '../../../data/api/contracts';
import { describeError } from '../../../shared/errors/describeError';
import { RoundHeader } from './RoundHeader';
import { DishCardFace, SwipeDishCard } from './SwipeDishCard';
import { CONTAINER_GUTTER, CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useAppPreferences } from '../../../shared/lib/AppPreferences';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * Round 1 as a single flashcard deck: header (title, undo and help on the right), progress bar and the card centred
 * in the remaining space. Answering the last card sends the ballot by itself; `retry` only shows when sending failed.
 */
export function FlashcardRoundView({ pool, votes, index, retry, locked, canUndo, failureCode, interactionMode, onVote, onUndo, onRetry, onHelp, colors }: {
  pool: PoolDish[]; votes: Record<string, VoteValue>; index: number; retry: boolean; locked: boolean; canUndo: boolean;
  failureCode?: ErrorCode; retryCount?: number; interactionMode?: 'swipe' | 'buttons';
  onVote: (dish: PoolDish, vote: VoteValue) => void; onUndo: () => void; onRetry: () => void; onHelp?: () => void; colors: Palette;
}) {
  const styles = useScaledStyles(baseStyles);
  const { buttonVoting } = useAppPreferences();
  const useButtons = (interactionMode ?? (buttonVoting ? 'buttons' : 'swipe')) === 'buttons';
  const { large, v, h } = useTextScale();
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
        <IconBadge size={56} iconSize={26} name="warning" color={colors.warning} backgroundColor={colors.warm} style={styles.retryBadge} />
        <Text style={[styles.retryTitle, { color: colors.text }]}>{failureDesc?.title ?? 'Chưa gửi được phiếu'}</Text>
        <Text style={[styles.retryBody, { color: colors.muted }]}>{failureDesc?.message ?? 'Phiếu của bạn đã được giữ lại, hãy thử gửi lại.'}</Text>
        <AppButton testID="round-one-retry-btn" label="Thử lại" onPress={onRetry} loading={locked} colors={colors} style={styles.retryButton} />
        {onHelp ? <HelpLink onPress={onHelp} colors={colors} /> : null}
      </View> : <CardStack scrollable={large || useButtons}>
        {useButtons ? <View testID="button-dish-card" style={styles.buttonModeWrap}>
          <DishCardFace key={dish.roundDishId} dish={dish} colors={colors} />
          <View testID="round-one-vote-buttons" style={[styles.voteButtons, large && styles.voteButtonsLarge]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Không ăn"
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              onPress={() => onVote(dish, 'NO')}
              style={({ pressed }) => [
                styles.voteBtn,
                !large && styles.voteBtnRow,
                { minHeight: v(48), paddingHorizontal: h(12), paddingVertical: v(10), borderColor: colors.danger, backgroundColor: colors.surface, opacity: locked ? 0.5 : pressed ? 0.72 : 1 },
              ]}
            >
              <AppIcon name="close" size={18} color={colors.danger} />
              <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 })} style={[styles.voteBtnText, { color: colors.danger }]}>Không ăn</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ăn được"
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              onPress={() => onVote(dish, 'OK')}
              style={({ pressed }) => [
                styles.voteBtn,
                !large && styles.voteBtnRow,
                { minHeight: v(48), paddingHorizontal: h(12), paddingVertical: v(10), borderColor: colors.link, backgroundColor: colors.warm, opacity: locked ? 0.5 : pressed ? 0.72 : 1 },
              ]}
            >
              <AppIcon name="check" size={18} color={colors.link} />
              <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 })} style={[styles.voteBtnText, { color: colors.link }]}>Ăn được</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Muốn ăn"
              accessibilityState={{ disabled: locked }}
              disabled={locked}
              onPress={() => onVote(dish, 'WANT')}
              style={({ pressed }) => [
                styles.voteBtn,
                !large && styles.voteBtnRow,
                { minHeight: v(48), paddingHorizontal: h(12), paddingVertical: v(10), borderColor: colors.primary, backgroundColor: colors.primary, opacity: locked ? 0.5 : pressed ? 0.72 : 1 },
              ]}
            >
              <AppIcon name="heart" size={18} color={colors.onPrimary} />
              <Text {...(large ? null : { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.8 })} style={[styles.voteBtnText, { color: colors.onPrimary }]}>Muốn ăn</Text>
            </Pressable>
          </View>
        </View> : <SwipeDishCard key={dish.roundDishId} dish={dish} currentVote={votes[dish.roundDishId]} disabled={locked} enterFlip={flipNext} onVote={vote => { setFlipNext(vote === 'WANT'); onVote(dish, vote); }} colors={colors} />}
      </CardStack>}
    </View>

    <SheetDialog visible={help} title="Cách chọn món" presentation="dialog" showHandle={false} closeLabel="Đã hiểu" onClose={() => setHelp(false)} colors={colors}>
      <View style={styles.helpList}>
        {(useButtons
          ? [['Không ăn', 'Loại món này khỏi danh sách'], ['Ăn được', 'Giữ món nếu cả nhóm cùng đồng ý'], ['Muốn ăn', 'Ưu tiên cao hơn khi tính điểm']]
          : [['Vuốt phải', 'Ăn được'], ['Vuốt trái', 'Không ăn'], ['Chạm 2 lần', 'Muốn ăn']]).map(([gesture, meaning]) => (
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
function CardStack({ scrollable, children }: { scrollable: boolean; children: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  return scrollable
    ? <ScrollView testID="round-one-card-stack" showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.scrollContent}>{children}</ScrollView>
    : <View testID="round-one-card-stack" style={styles.stack}>{children}</View>;
}

const baseStyles = StyleSheet.create({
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
  retryBadge: { marginBottom: 4 },
  retryTitle: { fontFamily: 'InterBold', fontSize: 18, lineHeight: 26, textAlign: 'center' },
  retryBody: { fontFamily: 'InterRegular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  retryButton: { alignSelf: 'stretch', marginTop: 6 },
  buttonModeWrap: { gap: 14 },
  voteButtons: { flexDirection: 'row', gap: 8 },
  voteButtonsLarge: { flexDirection: 'column' },
  voteBtn: { borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  voteBtnRow: { flex: 1, flexBasis: 0, minWidth: 0 },
  voteBtnText: { flexShrink: 1, fontFamily: 'InterSemiBold', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  helpList: { gap: 12 },
  helpRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  helpGesture: { fontFamily: 'InterSemiBold', fontSize: 15 },
  helpMeaning: { fontFamily: 'InterRegular', fontSize: 15 },
});
