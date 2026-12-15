import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppHeader, AppIcon, BrandLogo } from '../../../shared/ui';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { FailureNotice } from '../../../shared/ui/feedback/FailureNotice';
import { FOCUSED_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { spacing, typography } from '../../../shared/theme/tokens';
import type { ApiError } from '../../../data/api/contracts';
import { accountToast } from '../services/accountMessages';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { useTextScale } from '../../../shared/lib/textScale';

/** From this width (tablets, unfolded phones) the sign-in form is drawn as a centred card. */
const CARD_MIN_WIDTH = 600;

/**
 * `auth` (sign-in, sign-up, email link, recovery): no header bar, a floating back button and a short centred column
 * that fits one screen. `page` (account settings): the usual back header.
 */
export function AccountFormFrame({ title, layout = 'page', busy, onBack, error, children }: {
  title: string;
  layout?: 'auth' | 'page';
  busy?: boolean;
  onBack: () => void;
  /** Failures the form cannot show under a field. */
  error?: ApiError;
  children: ReactNode;
}) {
  const styles = useScaledStyles(baseStyles);
  const { v } = useTextScale();
  const { colors, dark } = useShellTheme();
  const { width } = useWindowDimensions();
  const auth = layout === 'auth';
  const card = auth && width >= CARD_MIN_WIDTH;
  const toast = error ? accountToast(error) : undefined;
  return <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {!auth ? <AppHeader variant="back" title={title} allowTitleWrap hideDivider onPressBack={busy ? undefined : onBack}
        colors={{ ...colors, surface: colors.background }} /> : null}
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, auth && styles.authScroll]}>
        <View testID={auth ? 'account-auth-form' : 'account-page-form'}
          style={[auth ? styles.authColumn : styles.column, card && [styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]]}>
          {auth ? <View style={styles.brand}>
            <View style={styles.logoFrame}><BrandLogo size={v(48)} /></View>
            <Text accessibilityRole="header" style={[typography.titleLarge, styles.center, { color: colors.text }]}>{title}</Text>
          </View> : null}
          <FailureNotice destination="signIn" colors={colors} />
          {toast ? <ToastNotice title={toast.title} message={toast.message} tone="error" /> : null}
          {children}
        </View>
      </ScrollView>
      {auth ? <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} disabled={busy}
        style={({ pressed }) => [styles.back, { backgroundColor: pressed ? colors.soft : colors.surface, borderColor: colors.line }]}>
        <AppIcon color={colors.text} name="back" size={22} scaleWith="title" />
      </Pressable> : null}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  authScroll: { justifyContent: 'center', paddingVertical: spacing.md },
  column: { ...FOCUSED_STYLE, flexGrow: 1, paddingHorizontal: spacing.xxl, paddingTop: spacing.xxl, paddingBottom: spacing.xxxl, gap: spacing.xl },
  authColumn: { width: '100%', maxWidth: 440, alignSelf: 'center', paddingHorizontal: spacing.xxl, paddingVertical: spacing.sm, gap: spacing.md },
  card: { borderWidth: 1, borderRadius: 28, paddingHorizontal: spacing.xxxl, paddingVertical: spacing.xxxl },
  brand: { alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  logoFrame: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#4DC14C', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  // Floats over the page so it takes no height of its own.
  back: { position: 'absolute', top: spacing.sm, left: spacing.lg, width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
