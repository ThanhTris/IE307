import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../../../shared/ui/forms/ScaledText';
import * as Clipboard from 'expo-clipboard';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppIcon } from '../../../shared/ui/icons/AppIcon';
import { normalizeRoomCode } from '../services/roomEntry';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { roomCodeInInvite } from '../../../shared/lib/inviteLinks';

/** Native glyphs and carets: no transparent IME input over simulated text. */
export function RoomCodeField({ value, onChange, disabled, error }: { value: string; onChange: (value: string) => void; disabled?: boolean; error?: string }) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme(), { textStyle } = useAppFonts();
  const { width } = useWindowDimensions();
  const { large, box, border } = useTextScale();
  const inputs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [focusRequest, setFocusRequest] = useState<number>();
  const [measuredWidth, setMeasuredWidth] = useState<number>();
  const columns = large || (measuredWidth ?? Math.min(width, 480) - 82) < 328 ? 3 : 6;
  useEffect(() => {
    if (focusRequest !== undefined && !disabled) inputs.current[focusRequest]?.focus();
  }, [focusRequest, value, disabled]);
  const focus = (index: number) => {
    // Codes are contiguous: don't let a tap on an empty later cell create gaps.
    const target = Math.min(index, value.length, 5);
    if (target !== index) { setFocusRequest(target); inputs.current[target]?.focus(); return; }
    setActive(index);
  };
  const edit = (index: number, text: string) => {
    if (disabled) return;
    const entered = normalizeRoomCode(text).replace(/\s/g, '').slice(0, 6);
    const start = Math.min(index, value.length);
    const next = entered.length === 6 ? entered : `${value.slice(0, start)}${entered}${value.slice(start + Math.max(1, entered.length))}`.slice(0, 6);
    setFocusRequest(entered.length === 6 ? 5 : entered ? Math.min(start + entered.length, 5) : Math.max(start - 1, 0));
    onChange(next);
  };
  const paste = async () => {
    if (disabled) return;
    try { const text = await Clipboard.getStringAsync(); if (text) edit(0, roomCodeInInvite(text) || text); } catch { /* clipboard unavailable */ }
  };
  const backspace = (index: number) => {
    if (disabled || value[index] || index === 0) return;
    onChange(`${value.slice(0, index - 1)}${value.slice(index)}`);
    setFocusRequest(index - 1);
  };
  return <View style={styles.field}>
    <Text accessibilityRole="header" style={[styles.label, { color: colors.text }, textStyle(700)]}>Mã phòng</Text>
    <View style={[styles.card, { backgroundColor: dark ? colors.surface : '#FFFFFF', borderColor: error ? colors.danger : colors.line, borderWidth: border(error ? 1.5 : 1) }]}>
      <View style={styles.slots} onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}>
        {Array.from({ length: 6 }, (_, index) => <TextInput
          key={index}
          testID={`room-code-slot-${index}`}
          ref={input => { inputs.current[index] = input; }}
          accessibilityLabel={`Ký tự ${index + 1} của mã phòng`}
          accessibilityHint={error ?? 'Mã gồm 6 ký tự. Có thể dán toàn bộ mã vào một ô.'}
          value={value[index] ?? ''}
          onChangeText={text => edit(index, text)}
          onFocus={() => focus(index)}
          onBlur={() => setActive(current => current === index ? null : current)}
          onKeyPress={event => { if (event.nativeEvent.key === 'Backspace') backspace(index); }}
          editable={!disabled}
          maxLength={6}
          selectTextOnFocus
          caretHidden={false}
          cursorColor={colors.primary}
          selectionColor={colors.primary}
          underlineColorAndroid="transparent"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          textContentType="none"
          importantForAutofill="no"
          keyboardType={Platform.OS === 'android' ? 'visible-password' : 'default'}
          autoCapitalize="characters"
          returnKeyType={index === 5 ? 'done' : 'next'}
          submitBehavior={index === 5 ? 'blurAndSubmit' : 'submit'}
          onSubmitEditing={() => { if (index < 5) setFocusRequest(Math.min(index + 1, value.length, 5)); else inputs.current[index]?.blur(); }}
          style={[styles.input, box(58, 8), { flexBasis: columns === 6 ? '14%' : '30%', color: colors.text, borderColor: active === index ? colors.primary : error ? colors.danger : colors.line, backgroundColor: active === index ? colors.warm : colors.background }, textStyle(700)]}
        />)}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Dán mã phòng" disabled={disabled} onPress={() => { void paste(); }} hitSlop={8}
        style={({ pressed }) => [styles.paste, box(32), { borderColor: colors.line, backgroundColor: pressed ? colors.soft : colors.warm, opacity: disabled ? 0.5 : 1 }]}>
        <AppIcon name="copy" size={14} color={colors.text} /><Text style={[styles.pasteText, { color: colors.text }, textStyle(600)]}>Dán</Text>
      </Pressable>
    </View>
    {error ? <View style={styles.errorRow}>
      <AppIcon name="warning" size={16} color={colors.danger} />
      <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.danger }, textStyle(500)]}>{error}</Text>
    </View> : null}
  </View>;
}
const baseStyles = StyleSheet.create({
  field: { gap: 14 }, label: { fontSize: 24, lineHeight: 32 },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 12 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { flexGrow: 1, minWidth: 48, minHeight: 58, borderWidth: 1, borderRadius: 12, paddingHorizontal: 4, paddingVertical: 8, fontSize: 24, lineHeight: 34, textAlign: 'center' },
  paste: { alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, minHeight: 32 }, pasteText: { fontSize: 13, lineHeight: 18 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  errorText: { flex: 1, fontSize: 13, lineHeight: 19 },
});
