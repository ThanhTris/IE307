import { Image, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { useScaledStyles } from '../../lib/scaledStyles';
import { useShellTheme } from '../../lib/useShellTheme';
import { Text } from '../forms/ScaledText';

/** Decorative rings, "G" and ribbons shared by the welcome and guest-name screens; anchored to the bottom so any screen height works. */
export function WelcomeArtwork({ bottomOffset = 0, letterStyle }: { bottomOffset?: number; letterStyle?: StyleProp<TextStyle> }) {
  const artStyles = useScaledStyles(baseArtStyles);
  const { colors } = useShellTheme();
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { bottom: bottomOffset }]}>
    <Image source={require('../../../../assets/brand/entry/welcome-ring-large.png')} style={artStyles.largeRing} />
    <Image source={require('../../../../assets/brand/entry/welcome-ring-small.png')} style={artStyles.smallRing} />
    <Text allowFontScaling={false} style={[artStyles.decorativeG, { color: colors.onHero }, letterStyle]}>G</Text>
    <View style={[artStyles.horizontalRibbon, { backgroundColor: colors.onHero }]} />
    <View style={[artStyles.verticalRibbon, { backgroundColor: colors.onHero }]} />
  </View>;
}

const baseArtStyles = StyleSheet.create({
  largeRing: { position: 'absolute', left: 78, bottom: 35, width: 334, height: 390 },
  smallRing: { position: 'absolute', left: 205, bottom: 60, width: 207, height: 240 },
  decorativeG: { position: 'absolute', left: 105, bottom: -17, width: 330, fontSize: 338, lineHeight: 360, opacity: 0.17 },
  horizontalRibbon: { position: 'absolute', left: -21, bottom: 48, width: 448, height: 30, borderRadius: 15, opacity: 0.17, transform: [{ rotate: '29deg' }] },
  verticalRibbon: { position: 'absolute', left: 64, bottom: -22, width: 30, height: 360, borderRadius: 15, opacity: 0.17, transform: [{ rotate: '29deg' }] },
});
