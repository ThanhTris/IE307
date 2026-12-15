import type { ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton } from '../../../shared/ui';
import { radii, spacing } from '../../../shared/theme/tokens';
import { FOCUSED_STYLE } from '../../../shared/ui/layout/ScreenContainer';
import { useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

type Props = {
  onGuest: () => void;
  onSignIn: () => void;
  onSignUp: () => void;
  disabled?: boolean;
  notice?: ReactNode;
};

/** Decorative rings, "G" and ribbons shared by the welcome and guest-name screens; anchored to the bottom so any screen height works. */
export function WelcomeArtwork({ bottomOffset = 0 }: { bottomOffset?: number }) {
  const artStyles = useScaledStyles(baseArtStyles);
  const { colors } = useShellTheme();
  const { textStyle } = useAppFonts();
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { bottom: bottomOffset }]}>
    <Image source={require('../../../../assets/brand/entry/welcome-ring-large.png')} style={artStyles.largeRing} />
    <Image source={require('../../../../assets/brand/entry/welcome-ring-small.png')} style={artStyles.smallRing} />
    <Text allowFontScaling={false} style={[artStyles.decorativeG, { color: colors.onHero }, textStyle(700)]}>G</Text>
    <View style={[artStyles.horizontalRibbon, { backgroundColor: colors.onHero }]} />
    <View style={[artStyles.verticalRibbon, { backgroundColor: colors.onHero }]} />
  </View>;
}

/** Figma 298:2309. System bars belong to Android, not to the screen artwork. */
export function WelcomeScreen({ onGuest, onSignIn, onSignUp, disabled, notice }: Props) {
  const styles = useScaledStyles(baseStyles);
  const { box } = useTextScale();
  const { colors, dark } = useShellTheme();
  const heroColor = colors.hero;
  const { textStyle } = useAppFonts();
  const insets = useSafeAreaInsets();

  return <SafeAreaView testID="welcome-screen" edges={['top', 'left', 'right']} style={[styles.root, { backgroundColor: heroColor }]}>
    {/* Scrolls when large text needs more than one screen; otherwise the hero fills the space above the panel. */}
    <ScrollView showsVerticalScrollIndicator={false} style={styles.content} contentContainerStyle={styles.scroll} bounces={false}>
      <View style={[styles.hero, { backgroundColor: heroColor }]}>
        <WelcomeArtwork />
        <Text accessibilityRole="header" style={[styles.headline, { color: colors.onHero }, textStyle(700)]}>{'Cả nhóm\năn gì?'}</Text>
        <Text style={[styles.subtitle, { color: colors.onHero }, textStyle(400)]}>Tạo phòng, cùng chọn, rồi chốt món.</Text>
      </View>
      <View style={[styles.panel, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, spacing.xxl) }]}>
        {notice}
        <AppButton testID="welcome-sign-in-btn" label="Đăng nhập" onPress={onSignIn} style={[styles.accountButton, box(60)]} textStyle={{ fontSize: 17, lineHeight: 24, ...textStyle(600) }} colors={colors} />
        <AppButton testID="welcome-sign-up-btn" label="Đăng ký" variant="secondary" onPress={onSignUp} style={[styles.accountButton, box(60)]} textStyle={{ fontSize: 17, lineHeight: 24, ...textStyle(600) }} colors={colors} />
        <Pressable testID="welcome-guest-btn" accessibilityRole="button" accessibilityLabel="Tham gia với tư cách khách" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onGuest} style={({ pressed }) => [styles.guestButton, box(48), { opacity: disabled ? 0.55 : pressed ? 0.65 : 1 }]}>
          <Text style={[styles.guestLabel, { color: dark ? colors.text : '#08765F' }, textStyle(700)]}>Tham gia với tư cách khách</Text>
        </Pressable>
      </View>
    </ScrollView>
  </SafeAreaView>;
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1, ...FOCUSED_STYLE },
  scroll: { flexGrow: 1 },
  hero: { flexGrow: 1, paddingHorizontal: 30, paddingTop: 25, paddingBottom: 64, overflow: 'hidden' },
  headline: { marginTop: 72, fontSize: 50, lineHeight: 61 },
  subtitle: { fontSize: 17, lineHeight: 24 },
  panel: { marginTop: -25, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingHorizontal: spacing.xxl, paddingTop: 40, gap: spacing.md },
  accountButton: { minHeight: 60, borderRadius: radii.md },
  guestButton: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: spacing.lg },
  guestLabel: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
  mockLabel: { fontSize: 12, lineHeight: 18 },
});

const baseArtStyles = StyleSheet.create({
  largeRing: { position: 'absolute', left: 78, bottom: 35, width: 334, height: 390 },
  smallRing: { position: 'absolute', left: 205, bottom: 60, width: 207, height: 240 },
  decorativeG: { position: 'absolute', left: 105, bottom: -17, width: 330, fontSize: 338, lineHeight: 360, opacity: 0.17 },
  horizontalRibbon: { position: 'absolute', left: -21, bottom: 48, width: 448, height: 30, borderRadius: 15, opacity: 0.17, transform: [{ rotate: '29deg' }] },
  verticalRibbon: { position: 'absolute', left: 64, bottom: -22, width: 30, height: 360, borderRadius: 15, opacity: 0.17, transform: [{ rotate: '29deg' }] },
});
