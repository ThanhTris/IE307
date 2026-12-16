import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../forms/ScaledText';
import { DIALOG_MAX_WIDTH } from '../layout/ScreenContainer';
import { NotificationHost } from '../feedback/NotificationBanner';
import { ToastHost } from '../feedback/Toast';
import { SafeAreaView } from 'react-native-safe-area-context';
import { overlayColors, radii, spacing, typography } from '../../theme/tokens';
import { useShellTheme } from '../../lib/useShellTheme';
import { AppButton } from '../buttons/AppButton';
import type { ComponentThemeProps } from '../types';
import { useTextScale } from '../../lib/textScale';
import { useScaledStyles } from '../../lib/scaledStyles';
import { useShortScreen } from '../../lib/shortScreen';

export function SheetDialog({
  visible,
  title,
  children,
  onClose,
  colors,
  presentation = 'sheet',
  showClose = true,
  showHandle = true,
  closeLabel = 'Đóng',
  backdropColor,
  showTitle = true,
  dismissOnBackdrop = true,
  scrollable,
}: ComponentThemeProps & {
  visible: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  presentation?: 'sheet' | 'dialog';
  showClose?: boolean;
  showHandle?: boolean;
  closeLabel?: string;
  backdropColor?: string;
  showTitle?: boolean;
  /** Tap outside the panel to close; on by default for every dialog and sheet. */
  dismissOnBackdrop?: boolean;
  /**
   * Everything under the title scrolls, so the buttons at the bottom can always be reached when large text or a short
   * screen (a rotated phone) makes the sheet taller than the screen. On by default in those cases; pass `false` for a
   * sheet that scrolls by itself (a wheel, a list), since a scroll inside a scroll fights for the finger.
   */
  scrollable?: boolean;
}) {
  const styles = useScaledStyles(baseStyles);
  const { v, h, large } = useTextScale();
  const { dark } = useShellTheme();
  const short = useShortScreen();
  // A centred dialog has no other way to reach a button that does not fit, so it always may scroll.
  const scrolls = scrollable ?? (large || short || presentation === 'dialog');
  return (
    <Modal testID="sheet-dialog" visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.root}>
      <View testID="dialog-backdrop" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: backdropColor ?? (dark ? overlayColors.dark : overlayColors.light) }]} />
      {dismissOnBackdrop ? <Pressable testID="dialog-dismiss" accessible={false} importantForAccessibility="no" onPress={onClose} style={StyleSheet.absoluteFill} /> : null}
      <SafeAreaView pointerEvents="box-none" edges={['top', 'bottom']} style={[styles.modalBackdrop, presentation === 'dialog' && styles.centered]}>
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboard}>
        <View testID="dialog-panel" accessibilityViewIsModal style={[styles.sheet, presentation === 'dialog' && styles.dialog, { backgroundColor: colors?.surface, paddingHorizontal: h(spacing.xl), paddingVertical: v(spacing.xl), gap: v(spacing.lg) },
          // On the dark page a panel needs an edge, or it melts into the veil.
          dark && { borderWidth: 1, borderColor: colors?.lineStrong }]}>
          {showHandle && presentation === 'sheet' ? <View style={styles.sheetHandle} /> : null}
          {showTitle ? <Text accessibilityRole="header" style={[styles.contextTitle, { color: colors?.text }]}>
            {title}
          </Text> : null}
          {scrolls ? <ScrollView showsVerticalScrollIndicator={presentation === 'dialog'} persistentScrollbar={presentation === 'dialog'} testID="sheet-dialog-scroll" style={styles.scroll} contentContainerStyle={{ gap: v(spacing.lg) }} keyboardShouldPersistTaps="handled">
            {children}
            {showClose ? <AppButton label={closeLabel} variant="text" onPress={onClose} colors={colors} /> : null}
          </ScrollView> : <>
            {children}
            {showClose ? <AppButton label={closeLabel} variant="text" onPress={onClose} colors={colors} /> : null}
          </>}
        </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </View>
      {visible ? <ToastHost /> : null}
      {visible ? <NotificationHost /> : null}
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  centered: { justifyContent: 'center', paddingHorizontal: spacing.xl },
  keyboard: { flexShrink: 1, width: '100%', maxHeight: '95%' },
  sheet: {
    padding: spacing.xl,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    gap: spacing.lg,
    flexShrink: 1,
    width: '100%',
    maxWidth: DIALOG_MAX_WIDTH,
    alignSelf: 'center',
  },
  dialog: { borderRadius: radii.xl },
  scroll: { flexShrink: 1 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#94A3B8', alignSelf: 'center' },
  contextTitle: { ...typography.titleMedium },
});
