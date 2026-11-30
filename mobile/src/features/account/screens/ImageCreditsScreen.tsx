import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { ApiFeatureFrame } from '../../../shared/ui';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { radii, spacing, typography } from '../../../shared/theme/tokens';
import rawCredits from '../data/dishImageCredits.json';

type ShellColors = ReturnType<typeof useShellTheme>['colors'];

export type DishImageCredit = {
  dishId: string;
  dishName: string;
  kind: 'photo' | 'ai';
  author: string;
  license: string;
  sourceRef: string;
};

const DEFAULT_CREDITS = rawCredits as DishImageCredit[];
const STANDARD_ROW_HEIGHT = 104;

type RowProps = {
  item: DishImageCredit;
  colors: ShellColors;
  onOpenSource: (url: string) => void;
};

export const DishImageCreditRow = memo(function DishImageCreditRow({ item, colors, onOpenSource }: RowProps) {
  const hasLink = item.sourceRef.startsWith('https://');
  const badgeText = item.kind === 'photo' ? 'Ảnh thật' : 'Minh họa AI';
  return (
    <View
      testID={`image-credit-row-${item.dishId}`}
      style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.line }]}
    >
      <View style={styles.rowHeader}>
        <Text style={[typography.bodyBold, styles.dishName, { color: colors.text }]} numberOfLines={2}>
          {item.dishName}
        </Text>
        <View style={[styles.badge, { backgroundColor: colors.warm }]}>
          <Text style={[typography.caption, { color: colors.muted }]}>{badgeText}</Text>
        </View>
      </View>
      <Text style={[typography.caption, { color: colors.muted }]} numberOfLines={2}>
        Tác giả: {item.author} · Giấy phép: {item.license}
      </Text>
      {hasLink ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Xem nguồn ảnh của ${item.dishName}`}
          accessibilityHint="Mở trong trình duyệt"
          onPress={() => onOpenSource(item.sourceRef)}
          style={styles.linkButton}
        >
          <Text style={[typography.caption, { color: colors.primary }]}>Xem nguồn gốc ↗</Text>
        </Pressable>
      ) : null}
    </View>
  );
});

type Props = {
  items?: DishImageCredit[];
  onBack: () => void;
  onNavigate: (path: string) => void;
  onHome: () => void;
};

const keyExtractor = (item: DishImageCredit) => item.dishId;

export function ImageCreditsScreen({ items = DEFAULT_CREDITS, onBack, onNavigate, onHome }: Props) {
  const { colors } = useShellTheme();
  const { fontScale } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const [openFailed, setOpenFailed] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalizedQuery) return items;
    return items.filter(
      item =>
        item.dishName.toLowerCase().includes(normalizedQuery)
        || item.author.toLowerCase().includes(normalizedQuery)
        || item.license.toLowerCase().includes(normalizedQuery),
    );
  }, [items, normalizedQuery]);

  const counts = useMemo(() => {
    let photo = 0;
    let ai = 0;
    for (const item of items) {
      if (item.kind === 'photo') photo += 1;
      else ai += 1;
    }
    return { total: items.length, photo, ai };
  }, [items]);

  const handleOpenSource = useCallback((url: string) => {
    setOpenFailed(false);
    void Linking.openURL(url).catch(() => setOpenFailed(true));
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: DishImageCredit }) => (
      <DishImageCreditRow item={item} colors={colors} onOpenSource={handleOpenSource} />
    ),
    [colors, handleOpenSource],
  );

  const getItemLayout = useMemo(
    () =>
      fontScale < 1.3
        ? (_data: ArrayLike<DishImageCredit> | null | undefined, index: number) => ({
            length: STANDARD_ROW_HEIGHT,
            offset: STANDARD_ROW_HEIGHT * index,
            index,
          })
        : undefined,
    [fontScale],
  );

  return (
    <ApiFeatureFrame
      active="profile"
      title="Nguồn ảnh món ăn"
      onBack={onBack}
      onNavigate={onNavigate}
      onHome={onHome}
      scrollable={false}
    >
      <View style={styles.headerBlock}>
        <Text style={[typography.body, { color: colors.muted }]}>
          {counts.total} món · {counts.photo} ảnh bản quyền mở · {counts.ai} minh họa AI
        </Text>
        <TextInput
          testID="image-credits-search"
          value={query}
          onChangeText={setQuery}
          placeholder="Tìm theo tên món, tác giả hoặc giấy phép…"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Tìm nguồn ảnh món ăn"
          style={[styles.searchInput, typography.body, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.line }]}
        />
        {openFailed ? (
          <Text accessibilityRole="alert" style={[typography.caption, { color: colors.danger }]}>
            Không mở được liên kết nguồn. Hãy thử lại.
          </Text>
        ) : null}
      </View>
      <FlatList
        testID="image-credits-list"
        data={filtered}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text style={[typography.body, styles.emptyText, { color: colors.muted }]}>
            Không tìm thấy món phù hợp.
          </Text>
        }
      />
    </ApiFeatureFrame>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  searchInput: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },
  row: {
    minHeight: STANDARD_ROW_HEIGHT - spacing.sm,
    marginBottom: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 4,
    justifyContent: 'center',
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  dishName: {
    flex: 1,
  },
  badge: {
    borderRadius: radii.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  linkButton: {
    alignSelf: 'flex-start',
    minHeight: 32,
    justifyContent: 'center',
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
});
