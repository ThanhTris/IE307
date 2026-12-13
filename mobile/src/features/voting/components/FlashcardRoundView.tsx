import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { PoolDish } from '../../../data/api';
import { AppButton, AppIcon, HelpLink, IconBadge, SheetDialog, type Palette, type VoteValue } from '../../../shared/ui';
import type { ErrorCode } from '../../../data/api/contracts';
import { describeError } from '../../../shared/errors/describeError';
import { RoundHeader } from './RoundHeader';
import { SHORT_SCREEN_HEIGHT, SwipeDishCard } from './SwipeDishCard';
import { ButtonVoteCard } from './ButtonVoteCard';
import { CardStack } from './CardStack';
import { CONTAINER_GUTTER, CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useAppPreferences } from '../../../shared/lib/AppPreferences';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** One explanation for both ways of choosing, in the order the buttons stand. */
const HELP_CHOICES = [
  { label: 'Không ăn', swipe: 'Vuốt trái', button: 'nút bên trái', meaning: 'Món có người chọn Không ăn sẽ không thắng.' },
  { label: 'Muốn ăn', swipe: 'Chạm 2 lần', button: 'nút ở giữa', meaning: 'Cộng 2 điểm cho món này.' },
  { label: 'Ăn được', swipe: 'Vuốt phải', button: 'nút bên phải', meaning: 'Cộng 1 điểm cho món này.' },
];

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
  const { large } = useTextScale();
  const { height } = useWindowDimensions();
  // A card taller than its space is centred over the header and hides Hoàn tác and Hướng dẫn: let it scroll instead.
  const scrollCard = large || height < SHORT_SCREEN_HEIGHT;
  const useButtons = (interactionMode ?? (buttonVoting ? 'buttons' : 'swipe')) === 'buttons';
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
      {retry || !dish ? <CardStack scrollable={scrollCard}><View style={[styles.retry, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <IconBadge size={56} iconSize={26} name="warning" color={colors.warning} backgroundColor={colors.warm} style={styles.retryBadge} />
        <Text style={[styles.retryTitle, { color: colors.text }]}>{failureDesc?.title ?? 'Chưa gửi được phiếu'}</Text>
        <Text style={[styles.retryBody, { color: colors.muted }]}>{failureDesc?.message ?? 'Phiếu của bạn đã được giữ lại, hãy thử gửi lại.'}</Text>
        <AppButton testID="round-one-retry-btn" label="Thử lại" onPress={onRetry} loading={locked} colors={colors} style={styles.retryButton} />
        {onHelp ? <HelpLink onPress={onHelp} colors={colors} /> : null}
      </View></CardStack> : useButtons ? <ButtonVoteCard key={dish.roundDishId} dish={dish} locked={locked} onVote={vote => onVote(dish, vote)} colors={colors} />
        : <CardStack scrollable={scrollCard}>
        <SwipeDishCard key={dish.roundDishId} dish={dish} currentVote={votes[dish.roundDishId]} disabled={locked} enterFlip={flipNext} onVote={vote => { setFlipNext(vote === 'WANT'); onVote(dish, vote); }} colors={colors} />
      </CardStack>}
    </View>

    <SheetDialog visible={help} title="Cách chọn món" presentation="dialog" showHandle={false} closeLabel="Đã hiểu" onClose={() => setHelp(false)} colors={colors}>
      <View style={styles.helpList}>
        {HELP_CHOICES.map(choice => (
          <View key={choice.label} style={[styles.helpItem, { borderColor: colors.line }]}>
            <Text style={[styles.helpGesture, { color: colors.text }]}>{choice.label}</Text>
            <Text style={[styles.helpHow, { color: colors.link }]}>{`${choice.swipe} · ${choice.button}`}</Text>
            <Text style={[styles.helpMeaning, { color: colors.muted }]}>{choice.meaning}</Text>
          </View>
        ))}
        <Text style={[styles.helpMeaning, { color: colors.text }]}>{`Đang dùng: ${useButtons ? 'Nút bấm' : 'Vuốt thẻ'}. Đổi ở Cá nhân → Cài đặt → Chọn món bằng nút bấm.`}</Text>
        <Text style={[styles.helpMeaning, { color: colors.muted }]}>Chọn nhầm thì bấm Hoàn tác ở góc trên.</Text>
      </View>
    </SheetDialog>
  </View>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: CONTAINER_GUTTER, paddingBottom: 24, ...CONTAINER_STYLE },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  progressText: { fontFamily: 'InterSemiBold', fontSize: 14, marginBottom: 6 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  deck: { flex: 1, justifyContent: 'center' },
  retry: { borderWidth: 1, borderRadius: 24, padding: 24, alignItems: 'center', gap: 10 },
  retryBadge: { marginBottom: 4 },
  retryTitle: { fontFamily: 'InterBold', fontSize: 18, lineHeight: 26, textAlign: 'center' },
  retryBody: { fontFamily: 'InterRegular', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  retryButton: { alignSelf: 'stretch', marginTop: 6 },
  helpList: { gap: 12 },
  helpItem: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  helpGesture: { fontFamily: 'InterBold', fontSize: 15, lineHeight: 22 },
  helpHow: { fontFamily: 'InterSemiBold', fontSize: 13, lineHeight: 19 },
  helpMeaning: { fontFamily: 'InterRegular', fontSize: 14, lineHeight: 20 },
});
