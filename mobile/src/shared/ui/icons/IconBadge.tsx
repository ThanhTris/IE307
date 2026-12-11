import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTextScale } from '../../lib/textScale';
import { AppIcon, type AppIconName } from './AppIcon';

/** A status circle never grows past this size; one designed bigger than this keeps its own size. */
const BADGE_CEILING = 96;

/**
 * A circle with an icon in it (empty list, error, waiting). The circle and its icon grow together with the text, in the
 * same proportion: ×1.5 at double size, so the circle stays in balance with the title under it and the icon never fills
 * it. A 56dp circle becomes 84dp; nothing passes 96dp, so a screen made of one circle and a few lines still fits.
 * `radius` keeps a rounded square (a share of the side) instead of a circle.
 */
export function IconBadge({ size, iconSize, name, color, backgroundColor, borderColor, borderWidth, radius, style, iconTestID, renderIcon, children }: {
  /** The circle's size at the normal text size. */
  size: number;
  /** The icon's size at the normal text size. */
  iconSize: number;
  name?: AppIconName;
  color?: string;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  /** Corner radius at the normal size; half the size (a circle) when left out. */
  radius?: number;
  style?: StyleProp<ViewStyle>;
  iconTestID?: string;
  /** Custom icon renderer receiving the scaled icon size (for icon sets outside AppIcon). */
  renderIcon?: (drawnSize: number) => ReactNode;
  /** Drawn instead of the icon (a spinner). */
  children?: ReactNode;
}) {
  const { v, border } = useTextScale();
  const side = size >= BADGE_CEILING ? size : Math.min(v(size), BADGE_CEILING);
  const ratio = side / size;
  const drawnIcon = Math.round(iconSize * ratio);
  return <View accessible={false} style={[
    styles.badge,
    {
      width: side,
      height: side,
      borderRadius: Math.round((radius ?? size / 2) * ratio),
      backgroundColor,
      ...(borderWidth ? { borderWidth: border(borderWidth), borderColor } : null),
    },
    style,
  ]}>
    {children ?? (renderIcon ? renderIcon(drawnIcon) : name ? <AppIcon testID={iconTestID} name={name} size={drawnIcon} color={color} scaleWith="none" /> : null)}
  </View>;
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center' },
});
