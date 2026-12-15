import { useEffect, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { CONTAINER_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** The X in the header goes home; a screen with a dead end (no consensus) adds its next steps below. */
export function DishResultFrame({ children, onHome, footer }: { children: ReactNode; onHome: () => void; onNewSession?: () => void; footer?: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts();
  useEffect(() => { const listener = BackHandler.addEventListener('hardwareBackPress', () => { onHome(); return true; }); return () => listener.remove(); }, [onHome]);
  return <SafeAreaView testID="dish-result-screen" style={[styles.root, { backgroundColor: colors.bg }]}>
    <View style={styles.header}><Pressable testID="dish-result-close-btn" accessibilityRole="button" accessibilityLabel="Đóng kết quả" onPress={onHome} style={styles.close}><Text style={[styles.cross, { color: colors.text }, textStyle(400)]}>×</Text></Pressable><Text accessibilityRole="header" style={[styles.title, { color: colors.text }, textStyle(700)]}>Kết quả</Text><View style={styles.close} /></View>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      {children}
    </ScrollView>
    {footer ? <View style={styles.footer}>{footer}</View> : null}
  </SafeAreaView>;
}
const baseStyles = StyleSheet.create({ root: { flex: 1 }, footer: { ...CONTAINER_STYLE, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16 }, header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, ...CONTAINER_STYLE, minHeight: 60 }, close: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center' }, cross: { fontSize: 34, lineHeight: 40 }, title: { flex: 1, textAlign: 'center', fontSize: 20, lineHeight: 28 }, content: { flexGrow: 1, ...CONTAINER_STYLE, padding: 24, paddingTop: 4, gap: 16 } });
