import { useEffect, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppHeader } from '../../../shared/ui';
import { CONTAINER_STYLE, CONTAINER_GUTTER } from '../../../shared/ui/layout/ScreenContainer';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export function DishSetupFrame({ title, onBack, busy, children, footer, action }: {
  title: string; onBack: () => void; busy?: boolean; children: ReactNode; footer: ReactNode; action?: ReactNode;
}) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme(), { textStyle } = useAppFonts(), { large, v } = useTextScale();
  useEffect(() => { const listener = BackHandler.addEventListener('hardwareBackPress', () => { if (!busy) onBack(); return true; }); return () => listener.remove(); }, [busy, onBack]);
  return <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
    <View style={styles.header}><View style={styles.title}><AppHeader variant="back" title={title} centeredTitle hideDivider allowTitleWrap colors={colors} onPressBack={busy ? undefined : onBack} brandTextStyle={textStyle(700)} /></View>{action && !large ? <View pointerEvents="box-none" style={styles.actionLayer}><View pointerEvents="box-none" style={styles.actionInner}><View style={styles.action}>{action}</View></View></View> : null}</View>
    {/* Large text: the action gets its own line instead of lying over the title. */}
    {action && large ? <View testID="setup-header-action-row" style={styles.actionRow}>{action}</View> : null}
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView testID="screen-content" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { gap: v(20) }]} keyboardShouldPersistTaps="handled">
        {children}<View style={styles.footer}>{footer}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const baseStyles = StyleSheet.create({ root: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }, actionLayer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }, actionInner: { ...CONTAINER_STYLE, flex: 1 }, action: { position: 'absolute', right: 20, top: 0, bottom: 0, justifyContent: 'center' }, title: { flex: 1 }, actionRow: { ...CONTAINER_STYLE, minHeight: 48, paddingHorizontal: CONTAINER_GUTTER, alignItems: 'flex-end', justifyContent: 'center' }, content: { flexGrow: 1, padding: CONTAINER_GUTTER, paddingTop: 8, gap: 16, ...CONTAINER_STYLE }, footer: { marginTop: 'auto', paddingTop: 24, gap: 12 } });
