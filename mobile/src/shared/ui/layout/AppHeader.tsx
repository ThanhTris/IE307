import {
  Pressable,
  StyleSheet,
  View,
  type TextStyle,
} from 'react-native';
import { Text } from '../forms/ScaledText';
import { radii, spacing, typography, type ThemeColors } from '../../theme/tokens';
import type { ComponentThemeProps } from '../types';
import { AppIcon, type AppIconName } from '../icons/AppIcon';
import { BrandLogo } from './BrandLogo';
import { CONTAINER_GUTTER, CONTAINER_STYLE, ICON_BUTTON_INSET } from './ScreenContainer';
import { useScaledStyles } from '../../lib/scaledStyles';
import { useTextScale } from '../../lib/textScale';

export type AppHeaderProps = ComponentThemeProps & {
  variant?: 'home' | 'back' | 'room';
  title?: string;
  roomCode?: string;
  onPressBrand?: () => void;
  onPressBack?: () => void;
  onMenu?: () => void;
  onFriends?: () => void;
  onInbox?: () => void;
  onProfile?: () => void;
  friendBadge?: number;
  inboxBadge?: number;
  showFriends?: boolean;
  showInbox?: boolean;
  showProfile?: boolean;
  brandTextStyle?: TextStyle;
  allowTitleWrap?: boolean;
  /** One line at any text size: the title shrinks to fit instead of wrapping onto a second line. */
  fitTitle?: boolean;
  centeredTitle?: boolean;
  hideDivider?: boolean;
  /** Keep only the logo (largest text sizes); the brand button keeps its accessibility label. */
  hideBrandText?: boolean;
  /** Short text action on the right of a back header (e.g. "Đọc hết"). */
  rightAction?: { label: string; icon?: AppIconName; onPress: () => void; disabled?: boolean };
};

export function AppHeader({
  variant = 'home',
  title = 'Gì Cũng Được',
  roomCode,
  onPressBrand,
  onPressBack,
  onMenu,
  onFriends,
  onInbox,
  onProfile,
  friendBadge,
  inboxBadge,
  showFriends = true,
  showInbox = true,
  showProfile = true,
  brandTextStyle,
  allowTitleWrap = false,
  fitTitle = false,
  centeredTitle = false,
  hideDivider = false,
  hideBrandText = false,
  rightAction,
  colors,
}: AppHeaderProps) {
  const styles = useScaledStyles(baseStyles);
  const showBrand = variant === 'home';
  return (
    <View style={[styles.band, { backgroundColor: colors?.surface, borderBottomColor: colors?.line }, hideDivider && { borderBottomWidth: 0 }]}>
    <View testID="app-header-content" style={[styles.header, CONTAINER_STYLE, showBrand ? styles.headerHome : styles.headerBack]}>
      {showBrand ? (
        <Pressable
          accessibilityRole={onPressBrand ? 'button' : 'header'}
          accessibilityLabel={onPressBrand ? 'Về trang chủ' : title}
          onPress={onPressBrand}
          disabled={!onPressBrand}
          style={styles.brand}
        >
          <BrandLogo size={44} />
          {hideBrandText ? null : <Text numberOfLines={allowTitleWrap ? undefined : 1} style={[styles.brandText, { color: colors?.text }, brandTextStyle]}>
            {title}
          </Text>}
        </Pressable>
      ) : (
        <View style={styles.headerVariant}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={onPressBack}
            disabled={!onPressBack}
            style={({ pressed }) => [
              styles.headerAction,
              { backgroundColor: pressed ? colors?.soft : 'transparent', opacity: onPressBack ? 1 : 0.45 },
            ]}
          >
            <AppIcon name="back" size={28} color={colors?.text} scaleWith="title" />
          </Pressable>
          <View style={styles.headerVariantTitle}>
            <Text
              numberOfLines={allowTitleWrap && !fitTitle ? undefined : 1}
              adjustsFontSizeToFit={fitTitle}
              minimumFontScale={fitTitle ? 0.6 : undefined}
              accessibilityRole="header"
              style={[styles.brandText, { color: colors?.text }, centeredTitle && { textAlign: 'center' }, brandTextStyle]}
            >
              {title}
            </Text>
            {variant === 'room' && roomCode ? (
              <Text numberOfLines={1} style={[styles.headerRoomCode, { color: colors?.muted }]}>
                {roomCode}
              </Text>
            ) : null}
          </View>
          {rightAction && variant === 'back' ? (
            <Pressable accessibilityRole="button" accessibilityLabel={rightAction.label} accessibilityState={{ disabled: rightAction.disabled }} disabled={rightAction.disabled} hitSlop={6} onPress={rightAction.onPress}
              style={({ pressed }) => [styles.rightAction, { backgroundColor: pressed ? colors?.soft : 'transparent', opacity: rightAction.disabled ? 0.4 : 1 }]}>
              {rightAction.icon ? <AppIcon name={rightAction.icon} size={24} color={colors?.primary} scaleWith="title" /> : <Text numberOfLines={1} style={[styles.rightActionText, { color: colors?.primary }]}>{rightAction.label}</Text>}
            </Pressable>
          ) : centeredTitle && variant === 'back' ? <View style={styles.headerAction} /> : null}
          {variant === 'room' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tùy chọn phòng"
              accessibilityState={{ disabled: !onMenu }}
              onPress={onMenu}
              disabled={!onMenu}
              style={({ pressed }) => [
                styles.headerAction,
                styles.headerMenu,
                { backgroundColor: pressed ? colors?.soft : 'transparent', opacity: onMenu ? 1 : 0.45 },
              ]}
            >
              <Text style={[styles.headerMenuGlyph, { color: colors?.text }]}>⋯</Text>
            </Pressable>
          ) : null}
        </View>
      )}
      <View style={styles.headerActions}>
        {variant === 'home' && showFriends ? (
          <HeaderAction
            label="Bạn ăn cùng"
            icon="friends"
            badge={friendBadge}
            onPress={onFriends}
            colors={colors}
          />
        ) : null}
        {variant === 'home' && showInbox ? (
          <HeaderAction
            label="Thông báo"
            icon="bell"
            badge={inboxBadge}
            onPress={onInbox}
            colors={colors}
          />
        ) : null}
        {variant === 'home' && showProfile ? (
          <HeaderAction
            label="Hồ sơ"
            icon="profile"
            onPress={onProfile}
            colors={colors}
          />
        ) : null}
      </View>
    </View>
    </View>
  );
}

function HeaderAction({
  label,
  icon,
  badge,
  onPress,
  colors,
}: {
  label: string;
  icon: AppIconName;
  badge?: number;
  onPress?: () => void;
  colors?: ThemeColors;
}) {
  const styles = useScaledStyles(baseStyles);
  const { v, h } = useTextScale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.headerAction,
        { backgroundColor: pressed ? colors?.soft : 'transparent', opacity: onPress ? 1 : 0.65 },
      ]}
    >
      <AppIcon name={icon} size={24} color={colors?.text} scaleWith="title" />
      {badge !== undefined && badge > 0 ? (
        <View style={[styles.badge, { minWidth: v(18), minHeight: v(18), borderRadius: v(9), paddingHorizontal: h(3), backgroundColor: colors?.dangerStrong }]}>
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  band: { width: '100%', borderBottomWidth: StyleSheet.hairlineWidth },
  // The logo starts on the gutter; icon buttons are pulled out by their inner space so their icons sit on the gutter too.
  headerHome: { paddingLeft: CONTAINER_GUTTER, paddingRight: CONTAINER_GUTTER - ICON_BUTTON_INSET },
  headerBack: { paddingHorizontal: CONTAINER_GUTTER - ICON_BUTTON_INSET },
  header: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
  headerVariant: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  headerVariantTitle: { flex: 1, minWidth: 0, gap: spacing.xs },
  headerRoomCode: { ...typography.caption },
  rightAction: { minHeight: 44, minWidth: 44, paddingHorizontal: 10, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  rightActionText: { fontFamily: 'InterSemiBold', fontSize: 14, lineHeight: 20 },
  headerMenu: { alignItems: 'center', justifyContent: 'center' },
  headerMenuGlyph: { fontSize: 28, lineHeight: 30, fontWeight: '800' },
  mark: { width: 44, height: 44 },
  brandText: { ...typography.titleMedium, lineHeight: 28, flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  headerAction: { width: 48, height: 48, borderRadius: radii.pill, justifyContent: 'center', alignItems: 'center' },
  badge: {
    position: 'absolute',
    right: 1,
    top: 3,
    minWidth: 18,
    minHeight: 18,
    paddingHorizontal: 3,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});
