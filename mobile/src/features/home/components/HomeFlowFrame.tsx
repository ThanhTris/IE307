import { useEffect, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppHeader } from '../../../shared/ui';
import { CONTAINER_STYLE, CONTAINER_GUTTER } from '../../../shared/ui/layout/ScreenContainer';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** Frame of the screens opened from home (create, join, continue): back button and a centred title like the other sub-screens. */
export function HomeFlowFrame({ title, onHome, busy = false, children, centeredTitle = true, compact = false }: { title: string; onHome: () => void; busy?: boolean; children: ReactNode; centeredTitle?: boolean; compact?: boolean }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const { textStyle } = useAppFonts();
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { if (!busy) onHome(); return true; });
    return () => subscription.remove();
  }, [onHome, busy]);
  return <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
    <AppHeader variant="back" title={title} onPressBack={busy ? undefined : onHome} allowTitleWrap hideDivider centeredTitle={centeredTitle} brandTextStyle={textStyle(700)} colors={colors} />
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView testID="screen-content" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, compact && { paddingTop: 24 }]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: CONTAINER_GUTTER, paddingTop: 46, paddingBottom: 24, ...CONTAINER_STYLE },
});
