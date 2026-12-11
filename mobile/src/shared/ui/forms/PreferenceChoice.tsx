import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { radii, spacing, typography } from '../../theme/tokens';
import type { ComponentThemeProps } from '../types';
import { useTextScale } from '../../lib/textScale';
import { useScaledStyles } from '../../lib/scaledStyles';

export type PreferenceChoiceOption = { id: string; label: string; unknown?: boolean };

export function PreferenceChoice({
  options,
  selectedId,
  onSelect,
  disabled = false,
  layout = 'wrap',
  colors,
}: ComponentThemeProps & {
  options: PreferenceChoiceOption[];
  selectedId?: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
  layout?: 'wrap' | 'stack';
}) {
  const styles = useScaledStyles(baseStyles);
  const { box } = useTextScale();
  const selectedAccent = colors?.link ?? colors?.primary;
  return (
    <View accessibilityRole="radiogroup" style={layout === 'stack' ? styles.stack : styles.preferenceChoice}>
      {options.map(option => {
        const selected = option.id === selectedId;
        const unavailable = disabled || option.unknown === true;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: selected, disabled: unavailable }}
            disabled={unavailable}
            onPress={() => onSelect(option.id)}
            style={({ pressed }) => [
              styles.preferenceOption,
              layout === 'stack' && styles.stackedOption, box(56),
              {
                backgroundColor: selected ? colors?.warm : colors?.surface,
                borderColor: selected ? selectedAccent : colors?.line,
                opacity: unavailable && !option.unknown ? 0.5 : pressed ? 0.72 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.preferenceOptionText,
                { color: option.unknown ? colors?.muted : selected ? selectedAccent : colors?.text },
              ]}
            >
              {option.label}
            </Text>
            {selected ? (
              <Text accessibilityLabel="Đã chọn" style={[styles.preferenceCheck, { color: selectedAccent }]}>
                ✓
              </Text>
            ) : null}
            {option.unknown ? <Text style={[styles.helper, { color: colors?.muted }]}>Chưa rõ</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  preferenceChoice: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stack: { gap: spacing.md },
  stackedOption: { justifyContent: 'space-between', borderRadius: radii.md, minHeight: 56 },
  preferenceOption: {
    minHeight: 48,
    minWidth: 72,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  preferenceOptionText: { ...typography.bodyBold },
  preferenceCheck: { fontSize: 16, fontWeight: '800' },
  helper: { ...typography.caption },
});
