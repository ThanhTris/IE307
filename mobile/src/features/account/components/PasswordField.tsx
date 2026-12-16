import { useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { FormField } from '../../../shared/ui';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import ShowPassword from '../../../../assets/brand/account/show-password.svg';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export function PasswordField({ label, value, onChange, disabled, error, isNew = false, reserveMessage = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  error?: string;
  isNew?: boolean;
  reserveMessage?: boolean;
}) {
  const styles = useScaledStyles(baseStyles);
  const { v, scale, titleIconSize } = useTextScale();
  const eyeSize = titleIconSize(22);
  const { colors, dark } = useShellTheme();
  const [visible, setVisible] = useState(false);
  if (!value && visible) setVisible(false);
  const shown = visible && value !== '';
  return <FormField label={label} value={value} onChangeText={onChange} placeholder={label} error={error} reserveMessage={reserveMessage}
    secureTextEntry={!shown} editable={!disabled} autoCapitalize="none" autoCorrect={false}
    autoComplete={isNew ? 'new-password' : 'current-password'} colors={colors}
    inputStyle={[styles.input, { minHeight: v(54) }, { backgroundColor: dark ? colors.soft : '#FFFFFF' }, Platform.OS === 'android' && styles.androidInput]}
    trailingAction={<Pressable accessibilityRole="button" accessibilityLabel={`${shown ? 'Ẩn' : 'Hiện'} ${label.toLowerCase()}`}
      disabled={disabled || !value} onPress={() => setVisible(!shown)} style={styles.toggle}>
      {shown ? <EyeOff size={eyeSize} color={colors.muted} />
        : dark || scale > 1 ? <Eye size={eyeSize} color={colors.muted} /> : <ShowPassword />}
    </Pressable>} />;
}

const baseStyles = StyleSheet.create({
  input: { minHeight: 54 },
  // Let Android lay out the native password mask without the body text's line-height span.
  androidInput: { fontFamily: 'sans-serif', lineHeight: undefined, textAlignVertical: 'center' },
  toggle: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
});
