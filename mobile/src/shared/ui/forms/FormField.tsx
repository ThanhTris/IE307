import {
  StyleSheet,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import { Text, TextInput } from './ScaledText';
import type { ReactNode } from 'react';
import { radii, spacing, typography } from '../../theme/tokens';
import { AppIcon } from '../icons/AppIcon';
import type { ComponentThemeProps } from '../types';
import { useTextScale } from '../../lib/textScale';
import { useScaledStyles } from '../../lib/scaledStyles';

export type FormFieldProps = ComponentThemeProps &
  Pick<TextInputProps, 'autoCapitalize' | 'autoComplete' | 'autoCorrect' | 'editable' | 'keyboardType' | 'maxLength' | 'multiline' | 'secureTextEntry' | 'testID'> & {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
    placeholder?: string;
    helperText?: string;
    error?: string;
    keyboardType?: KeyboardTypeOptions;
    hideLabel?: boolean;
    inputStyle?: StyleProp<TextStyle>;
    trailingAction?: ReactNode;
    /** Always keep the room for one line of message under the field, so showing an error does not push the fields below it down. */
    reserveMessage?: boolean;
  };

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  helperText,
  error,
  colors,
  hideLabel = false,
  inputStyle,
  trailingAction,
  reserveMessage = false,
  ...inputProps
}: FormFieldProps) {
  const styles = useScaledStyles(baseStyles);
  const { v, border } = useTextScale();
  const message = error ? (
    <View style={styles.errorRow}>
      <AppIcon name="warning" size={14} color={colors?.danger} />
      <Text accessibilityRole="alert" style={[styles.helper, styles.errorText, { color: colors?.danger }]}>
        {error}
      </Text>
    </View>
  ) : helperText ? (
    <Text style={[styles.helper, { color: colors?.muted }]}>{helperText}</Text>
  ) : null;
  return (
    <View style={styles.field}>
      {!hideLabel ? <Text style={[styles.fieldLabel, { color: colors?.text }]}>{label}</Text> : null}
      <View style={trailingAction ? styles.withAction : undefined}>
      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        accessibilityHint={error || helperText}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors?.muted}
        style={[
          styles.input, { minHeight: v(48) },
          {
            backgroundColor: colors?.soft,
            borderColor: error ? colors?.danger : colors?.line,
            borderWidth: border(error ? 1.5 : 1),
            color: colors?.text,
          },
          inputProps.multiline ? styles.multiline : undefined,
          inputStyle,
          trailingAction ? [styles.actionInset, { paddingRight: v(52) }] : undefined,
        ]}
      />
      {trailingAction ? <View style={styles.action}>{trailingAction}</View> : null}
      </View>
      {reserveMessage ? <View style={{ minHeight: v(20) }}>{message}</View> : message}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  field: { gap: spacing.xs },
  fieldLabel: { ...typography.bodyBold },
  input: { minHeight: 48, borderRadius: radii.md, borderWidth: 1, paddingHorizontal: spacing.md, ...typography.body },
  multiline: { minHeight: 120, paddingVertical: spacing.md, textAlignVertical: 'top' },
  withAction: { justifyContent: 'center' },
  actionInset: { paddingRight: 52 },
  action: { position: 'absolute', right: 2 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  errorText: { flex: 1 },
  helper: { ...typography.caption },
});
