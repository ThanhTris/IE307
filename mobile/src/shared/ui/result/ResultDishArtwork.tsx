import { StyleSheet, type ImageSourcePropType } from 'react-native';
import type { ComponentThemeProps } from '../types';
import { ChoiceIconView } from '../icons/ChoiceIcon';
import { DishImage } from '../media';

export function ResultDishArtwork({ source, uri, label, size = 88, winner, imageScale = 1, colors }: ComponentThemeProps & { source?: ImageSourcePropType; uri?: string; label: string; size?: number; winner?: boolean; imageScale?: number; compact?: boolean }) {
  const suffix = winner ? ' · Món chiến thắng' : '';
  return <DishImage source={source} uri={uri?.startsWith('https://') ? uri : undefined}
    label={`${label}${suffix}`} fallbackLabel={`${label} · Chưa có ảnh${suffix}`} contentFit="contain" scale={imageScale}
    style={[styles.frame, { width: size, height: size, borderRadius: size / 2, borderColor: winner ? colors?.primary : colors?.line, backgroundColor: colors?.warm }]}
    fallback={<ChoiceIconView icon={{ food: 'silverware-fork-knife' }} size={Math.round(size * 0.42)} color={colors?.primary ?? '#2E9A3C'} />} />;
}
const styles = StyleSheet.create({
  frame: { maxWidth: '100%', aspectRatio: 1, borderWidth: 2, flexShrink: 1 },
});
