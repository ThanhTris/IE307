import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { AppHeader } from '../../../shared/ui';
import { WelcomeArtwork } from '../../home/screens/WelcomeScreen';
import { ToastNotice } from '../../../shared/ui/feedback/Toast';
import { FailureNotice } from '../../../shared/ui/feedback/FailureNotice';
import { FOCUSED_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { spacing, typography } from '../../../shared/theme/tokens';
import type { ApiError } from '../../../data/api/contracts';
import { accountToast } from '../services/accountMessages';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/**
 * `auth` (sign-in, sign-up, email link, recovery): no header bar and no back button (the system Back leaves), the title
 * and form in a card that floats in the middle of the page. `page` (account settings): the same header, the form on the page.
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
  const { colors, dark } = useShellTheme();
  const auth = layout === 'auth';
  const card = auth;
  const toast = error ? accountToast(error) : undefined;
  // Sign-in and sign-up sit on the same green artwork as the welcome screen, so the title and back button use its light ink.
  const headerColors = { ...colors, surface: colors.background };
  return <SafeAreaView style={[styles.root, { backgroundColor: auth ? colors.hero : colors.background }]}>
    <StatusBar style={auth || dark ? 'light' : 'dark'} />
    {auth ? <WelcomeArtwork /> : null}
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {!auth ? <AppHeader variant="back" title={title} allowTitleWrap hideDivider onPressBack={busy ? undefined : onBack}
        colors={headerColors} /> : null}
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, auth && styles.authScroll]}>
        <View testID={auth ? 'account-auth-form' : 'account-page-form'}
          style={[auth ? styles.authColumn : styles.column, card && [styles.card, { backgroundColor: colors.surface, borderColor: colors.line, shadowColor: dark ? '#000000' : '#1B3A1F' }]]}>
          {auth ? <View style={styles.cardHead}>
            <Text accessibilityRole="header" style={[typography.titleLarge, styles.center, { color: colors.text }]}>{title}</Text>
          </View> : null}
          <FailureNotice destination="signIn" colors={colors} />
          {toast ? <ToastNotice title={toast.title} message={toast.message} tone="error" /> : null}
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1 },
  // The back button, logo and title are a header above; what is left is centred in the room below it.
  authScroll: { justifyContent: 'center', paddingVertical: spacing.md },
  column: { ...FOCUSED_STYLE, flexGrow: 1, paddingHorizontal: spacing.xxl, paddingTop: spacing.xxl, paddingBottom: spacing.xxxl, gap: spacing.xl },
  authColumn: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: spacing.md },
  // A card floating over the page background, like the sign-in mock-up.
  cardHead: { alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  center: { textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 28, paddingHorizontal: spacing.xl, paddingVertical: spacing.xxl, marginHorizontal: spacing.lg, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.14, shadowRadius: 24, elevation: 8 },
});
