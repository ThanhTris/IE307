import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, type ListRenderItem } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import type { PoolDish } from '../../../data/api';
import { AppButton, AppIcon, SheetDialog, type Palette } from '../../../shared/ui';
import type { FinalChoice } from '../hooks/useRoundTwoVoting';
import { RoundHeader } from './RoundHeader';
import { RoundTwoDishRow } from './RoundTwoDishRow';
import { CONTAINER_GUTTER, CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * Round 2: a list of the round-1 survivors, each with a checkbox. Ticking a dish removes it (up to the cap).
 * Header (title, help), a bar that fills as removals are used, then the list and the send button.
 */
export function RoundTwoView({ candidates, choices, cap, removed, locked, submitting, failed, allRemoved, onChoose, onKeepAll, onSubmit, colors }: {
  candidates: PoolDish[]; choices: Record<string, FinalChoice>; cap: number; removed: number;
  locked: boolean; submitting: boolean; failed: boolean; allRemoved: boolean;
  onChoose: (roundDishId: string, choice: FinalChoice) => void; onKeepAll: () => void; onSubmit: () => void; colors: Palette;
}) {
  const styles = useScaledStyles(baseStyles);
  const [help, setHelp] = useState(false);
  const canRemove = removed < cap;
  const { surface, danger, line, muted, onPrimary, text } = colors;
  const rowColors = useMemo(
    () => ({ surface, danger, line, muted, onPrimary, text }),
    [surface, danger, line, muted, onPrimary, text],
  );
  const keyExtractor = useCallback((dish: PoolDish) => dish.roundDishId, []);
  const renderItem: ListRenderItem<PoolDish> = useCallback(({ item }) => (
    <RoundTwoDishRow
      dish={item}
      choice={choices[item.roundDishId] ?? 'KEEP'}
      locked={locked}
      canRemove={canRemove}
      onChoose={onChoose}
      colors={rowColors}
    />
  ), [canRemove, choices, locked, onChoose, rowColors]);
  return <View testID="round-two-screen" style={styles.root}>
    <RoundHeader title="Vòng 2" colors={colors}>
      <Pressable accessibilityRole="button" accessibilityLabel="Hướng dẫn" hitSlop={6} onPress={() => setHelp(true)}
        style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.soft : 'transparent' }]}>
        <AppIcon name="help" size={22} color={colors.text} scaleWith="title" />
      </Pressable>
    </RoundHeader>

    <View style={styles.summary}>
      <Text style={[styles.summaryText, { color: colors.text }]}>Đã loại {removed}/{cap} món</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Bỏ chọn tất cả" accessibilityState={{ disabled: locked || removed === 0 }}
        disabled={locked || removed === 0} hitSlop={8} onPress={onKeepAll} style={{ opacity: locked || removed === 0 ? 0.35 : 1 }}>
        <Text style={[styles.link, { color: colors.danger }]}>Bỏ chọn</Text>
      </Pressable>
    </View>
    <View accessibilityLabel={`Đã loại ${removed} trên ${cap} món`} style={[styles.track, { backgroundColor: colors.soft }]}>
      <View style={[styles.fill, { width: `${cap ? Math.min(1, removed / cap) * 100 : 0}%`, backgroundColor: colors.danger }]} />
    </View>

    <FlatList
      testID="round-two-list"
      data={candidates}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      initialNumToRender={10}
      maxToRenderPerBatch={10}
      windowSize={5}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.list}
    />

    <View style={styles.footer}>
      {allRemoved ? <Text style={[styles.warn, { color: colors.danger }]}>Bạn đang loại hết. Nếu cả nhóm cùng loại hết, sẽ không chọn được món.</Text> : null}
      <AppButton testID="round-two-submit-btn" label={failed ? 'Thử lại' : 'Gửi phiếu'} loading={submitting} disabled={locked && !failed} onPress={onSubmit} colors={colors} />
    </View>

    <SheetDialog visible={help} title="Cách chọn ở vòng 2" presentation="dialog" showHandle={false} closeLabel="Đã hiểu" onClose={() => setHelp(false)} colors={colors}>
      <Text style={[styles.helpText, { color: colors.text }]}>Hãy loại những món bạn không thích nhất trong danh sách.</Text>
    </SheetDialog>
  </View>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: CONTAINER_GUTTER, ...CONTAINER_STYLE },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  summary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  summaryText: { fontFamily: 'InterSemiBold', fontSize: 14, lineHeight: 20 },
  link: { fontFamily: 'InterSemiBold', fontSize: 14, lineHeight: 20 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  list: { gap: 12, paddingVertical: 16 },
  footer: { gap: 8, paddingTop: 8, paddingBottom: 24 },
  warn: { fontFamily: 'InterSemiBold', fontSize: 13, lineHeight: 18, textAlign: 'center' },
  helpText: { fontFamily: 'InterRegular', fontSize: 15, lineHeight: 22 },
});
