import { createContext, forwardRef, useContext, type ComponentRef } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps } from 'react-native';
import { appTextScales, useAppPreferences } from '../../lib/AppPreferences';
import { maxTextScale } from '../../lib/textScale';

const NestedText = createContext(false);
const defaultFontSize = 14;

function scaledStyle(style: TextProps['style'], scale: number, nested = false) {
  if (scale === 1) return style;
  const metrics = StyleSheet.flatten(style);
  const fontSize = metrics?.fontSize ?? (nested ? undefined : defaultFontSize);
  return [style, {
    ...(fontSize === undefined ? {} : { fontSize: fontSize * scale }),
    ...(metrics?.lineHeight === undefined ? {} : { lineHeight: metrics.lineHeight * scale }),
  }];
}

/**
 * The system setting multiplies on top of the in-app one natively, so the cap handed to React Native is the room left
 * for it. A caller's own `maxFontSizeMultiplier` wins and counts the in-app size too; a nested span without a size
 * follows its parent.
 */
function systemCap(style: TextProps['style'], appScale: number, nested: boolean, own?: number | null) {
  if (own === 0) return 0; // React Native's "no limit"
  const fontSize = StyleSheet.flatten(style)?.fontSize ?? (nested ? undefined : defaultFontSize);
  const total = own ?? (fontSize === undefined ? undefined : maxTextScale(fontSize));
  return total === undefined ? undefined : Math.max(1, total / appScale);
}

export const Text = forwardRef<ComponentRef<typeof NativeText>, TextProps>(function Text({ style, children, maxFontSizeMultiplier, ...props }, ref) {
  const { textSize } = useAppPreferences();
  const nested = useContext(NestedText);
  const scale = props.allowFontScaling === false ? 1 : appTextScales[textSize];
  const cap = props.allowFontScaling === false ? undefined : systemCap(style, scale, nested, maxFontSizeMultiplier);
  return <NativeText {...props} ref={ref} maxFontSizeMultiplier={cap} style={scaledStyle(style, scale, nested)}>
    {nested ? children : <NestedText.Provider value>{children}</NestedText.Provider>}
  </NativeText>;
});

export const TextInput = forwardRef<ComponentRef<typeof NativeTextInput>, TextInputProps>(function TextInput({ style, maxFontSizeMultiplier, ...props }, ref) {
  const { textSize } = useAppPreferences();
  const scale = props.allowFontScaling === false ? 1 : appTextScales[textSize];
  const cap = props.allowFontScaling === false ? undefined : systemCap(style, scale, false, maxFontSizeMultiplier);
  return <NativeTextInput {...props} ref={ref} maxFontSizeMultiplier={cap} style={scaledStyle(style, scale)} />;
});
