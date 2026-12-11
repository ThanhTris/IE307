import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Text } from '../forms/ScaledText';
import { radii, spacing, typography } from '../../theme/tokens';
import { AppButton } from '../buttons/AppButton';
import type { ComponentThemeProps } from '../types';
import { LoadingState } from './LoadingState';
import { StatusNotice } from './StatusNotice';
import { useScaledStyles } from '../../lib/scaledStyles';

export type CollectionStateKind = 'loading' | 'empty' | 'error' | 'unavailable';

/**
 * loading → skeleton; error/unavailable → toast (+ retry button); empty → empty-state content.
 */
export function CollectionState({
  state,
  title,
  message,
  iconSource,
  actionLabel,
  onAction,
  onHelp,
  colors,
}: ComponentThemeProps & {
  state: CollectionStateKind;
  title: string;
  message?: string;
  iconSource?: ImageSourcePropType;
  actionLabel?: string;
  onAction?: () => void;
  onHelp?: () => void;
}) {
  const styles = useScaledStyles(baseStyles);
  if (state === 'loading') return <LoadingState label={title} colors={colors} />;
  if (state !== 'empty') {
    return <StatusNotice title={title} message={message} tone={state === 'error' ? 'error' : 'warning'} actionLabel={actionLabel} onAction={onAction} onHelp={onHelp} colors={colors} />;
  }
  return (
    <View accessibilityRole="summary" style={[styles.collectionState, { backgroundColor: colors?.surface, borderColor: colors?.line }]}>
      {iconSource ? <Image source={iconSource} accessible={false} resizeMode="contain" style={styles.collectionIcon} /> : null}
      <Text accessibilityRole="header" style={[styles.noticeTitle, { color: colors?.text }]}>
        {title}
      </Text>
      {message ? <Text style={[styles.body, { color: colors?.muted }]}>{message}</Text> : null}
      {actionLabel ? <AppButton label={actionLabel} variant="secondary" onPress={onAction} colors={colors} /> : null}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  collectionState: {
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  collectionIcon: { width: 40, height: 40 },
  noticeTitle: { ...typography.bodyBold },
  body: { ...typography.body },
});
