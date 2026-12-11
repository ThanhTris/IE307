import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBottomNavigation } from './AppBottomNavigation';
import { AppHeader } from './AppHeader';
import type { AppIconName } from '../icons/AppIcon';
import { useShellTheme } from '../../lib/useShellTheme';
import { CONTAINER_STYLE, CONTAINER_GUTTER } from './ScreenContainer';
import { useTextScale } from '../../lib/textScale';
import { useScaledStyles } from '../../lib/scaledStyles';

export type ApiFeature = 'friends' | 'inbox' | 'history' | 'profile';

export function ApiFeatureFrame({ active, title, onNavigate, onHome, onBack, headerAction, topBar, scrollable = true, children }: {
  active: ApiFeature;
  title: string;
  onNavigate: (path: string) => void;
  onHome: () => void;
  /** Opened from another flow (e.g. the lobby): back header with a centred title, no bottom navigation. */
  onBack?: () => void;
  /** Short text action on the right of the header (back-style headers only). */
  headerAction?: { label: string; icon?: AppIconName; onPress: () => void; disabled?: boolean };
  topBar?: ReactNode;
  /** Set false when the child renders its own FlatList/SectionList so vertical lists are never nested in a ScrollView. */
  scrollable?: boolean;
  children: ReactNode;
}) {
  const styles = useScaledStyles(baseStyles);
  const { colors } = useShellTheme();
  const insets = useSafeAreaInsets();
  const largeText = useTextScale().large;
  const isInbox = active === 'inbox';
  const standalone = isInbox || Boolean(onBack);
  const bottomTabs = [
    { id: 'home', label: 'Trang chủ', icon: 'home' as const, onPress: onHome },
    { id: 'friends', label: 'Bạn bè', icon: 'friends' as const, onPress: () => onNavigate('/friends') },
    { id: 'history', label: 'Lịch sử', icon: 'history' as const, onPress: () => onNavigate('/history') },
    { id: 'profile', label: 'Cá nhân', icon: 'profile' as const, onPress: () => onNavigate('/profile') },
  ];
  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      {standalone ? (
        <AppHeader variant="back" title={title} centeredTitle hideDivider rightAction={headerAction} allowTitleWrap={largeText} onPressBack={onBack ?? onHome} showFriends={false} showInbox={false} showProfile={false} colors={{ ...colors, surface: colors.background }} />
      ) : topBar}
      {scrollable ? (
        <ScrollView testID="screen-content" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View testID="screen-content" style={styles.nonScrollable}>
          {children}
        </View>
      )}
      {!standalone ? <AppBottomNavigation items={bottomTabs} activeId={active} bottomInset={insets.bottom} colors={colors} /> : null}
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: CONTAINER_GUTTER, paddingTop: 24, paddingBottom: 32, gap: 16, ...CONTAINER_STYLE },
  nonScrollable: { flex: 1, width: '100%', ...CONTAINER_STYLE },
});
