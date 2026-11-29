import { memo, useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View, type ListRenderItem } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ReadResult } from '../../../data/api/contracts';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { spacing, typography } from '../../../shared/theme/tokens';
import { AppButton, AppHeader } from '../../../shared/ui';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import type { DishImageCredit, DishImageCreditReader } from '../services/dishImageCredits';

export const creditKey = (item: DishImageCredit) => item.dishId;

const CreditRow = memo(function CreditRow({ name, attribution, textColor, mutedColor, lineColor }: {
  name: string; attribution: string | null; textColor: string; mutedColor: string; lineColor: string;
}) {
  return <View style={[styles.row, { borderBottomColor: lineColor }]}>
    <Text accessibilityRole="header" style={[typography.bodyBold, { color: textColor }]}>{name}</Text>
    <Text style={[typography.body, { color: mutedColor }]}>{attribution ?? 'Chưa có thông tin ghi công.'}</Text>
  </View>;
});

export function DishImageCreditsScreen({ readCredits, onBack }: { readCredits?: DishImageCreditReader; onBack: () => void }) {
  const { colors } = useShellTheme();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ReadResult<DishImageCredit[]>>();
  useEffect(() => {
    if (!readCredits) return;
    let active = true;
    void readCredits().then(value => { if (active) setResult(value); });
    return () => { active = false; };
  }, [attempt, readCredits]);

  const { text, muted, line } = colors;
  const renderCredit = useCallback<ListRenderItem<DishImageCredit>>(({ item }) => (
    <CreditRow name={item.name} attribution={item.attribution} textColor={text} mutedColor={muted} lineColor={line} />
  ), [text, muted, line]);

  return <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
    <AppHeader variant="back" title="Nguồn ảnh" centeredTitle onPressBack={onBack} colors={colors} />
    {readCredits && result?.ok ? (
      <FlatList data={result.data} keyExtractor={creditKey} renderItem={renderCredit} initialNumToRender={10}
        maxToRenderPerBatch={10} windowSize={5} contentContainerStyle={styles.content}
        ListEmptyComponent={<Text style={[typography.body, { color: muted }]}>Danh mục hiện chưa có ảnh món.</Text>} />
    ) : (
      <View style={styles.content}>
        <Text accessibilityLiveRegion="polite" style={[typography.body, { color: muted }]}>
          {!readCredits || result ? 'Chưa tải được nguồn ảnh.' : 'Đang tải nguồn ảnh…'}
        </Text>
        {readCredits && result?.ok === false ? <AppButton label="Thử lại" colors={colors} onPress={() => {
          setResult(undefined);
          setAttempt(value => value + 1);
        }} /> : null}
      </View>
    )}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { ...CONTAINER_STYLE, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
  row: { gap: spacing.xs, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
