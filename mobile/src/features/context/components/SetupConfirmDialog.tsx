import { useRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton, SheetDialog } from '../../../shared/ui';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export function SetupConfirmDialog({ title, message, confirmLabel, continueLabel, onConfirm, onContinue }: {
  title: string; message: string; confirmLabel: string; continueLabel: string; onConfirm: () => void; onContinue: () => void;
}) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { height } = useWindowDimensions();
  // A second tap while the first answer is still being handled does nothing.
  const answered = useRef(false);
  const answer = (action: () => void) => { if (answered.current) return; answered.current = true; action(); };
  return <SheetDialog scrollable={false} visible title={title} onClose={() => answer(onContinue)} colors={colors} presentation="dialog" showClose={false} showHandle={false}>
    <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: height * 0.65 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={[styles.body, { color: colors.text }, textStyle(400)]}>{message}</Text>
      <AppButton label={confirmLabel} onPress={() => answer(onConfirm)} colors={colors} />
      <AppButton label={continueLabel} onPress={() => answer(onContinue)} variant="secondary" colors={colors} />
    </ScrollView>
  </SheetDialog>;
}
const baseStyles = StyleSheet.create({ content: { gap: 16 }, body: { fontSize: 14, lineHeight: 21 } });
