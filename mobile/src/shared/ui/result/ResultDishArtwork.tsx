import { useState } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Image as ExpoImage, type ImageProps as ExpoImageProps } from 'expo-image';
import type { ComponentThemeProps } from '../types';
import { ChoiceIconView } from '../icons/ChoiceIcon';
import { dishImageSource } from '../media/DishImage';

export { dishImageSource };

/**
 * Round dish picture. A downloaded 4:3 photo fills the circle (the sides are cropped; the AI label printed at the
 * bottom centre stays inside it); a bundled drawing is shown whole.
 */
export function ResultDishArtwork({ source, uri, label, size = 88, winner, imageScale = 1, compact = false, colors }: ComponentThemeProps & { source?: ImageSourcePropType; uri?: string; label: string; size?: number; winner?: boolean; imageScale?: number; compact?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const identity = uri ?? String(source);
  const actual = source ?? dishImageSource(uri);
  const artworkLabel = actual && failed !== identity ? label : `${label} · Chưa có ảnh`;
  return <View accessible accessibilityLabel={winner ? `${artworkLabel} · Món chiến thắng` : artworkLabel} style={[styles.frame, { width: size, height: size, borderRadius: size / 2, borderColor: winner ? colors?.primary : colors?.line, backgroundColor: colors?.warm }]}>
    {actual && failed !== identity ? <View style={[styles.clip, { borderRadius: size / 2 }]}><ExpoImage testID="result-dish-photo" source={actual as ExpoImageProps['source']} accessible={false} contentFit={source ? 'contain' : 'cover'} cachePolicy="memory-disk" transition={0} onError={() => setFailed(identity)} style={[styles.image, { transform: [{ scale: imageScale }] }]} /></View> : (
      <ChoiceIconView icon={{ food: 'silverware-fork-knife' }} size={Math.round(size * 0.42)} scaleWith="none" color={colors?.primary ?? '#2E9A3C'} />
    )}
  </View>;
}
const styles = StyleSheet.create({
  frame: { maxWidth: '100%', aspectRatio: 1, borderWidth: 2, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', flexShrink: 1 },
  clip: { width: '100%', height: '100%', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  fallback: { fontFamily: 'InterMedium', fontSize: 11, textAlign: 'center', padding: 4 },
  compactFallback: { fontSize: 8, lineHeight: 10, paddingHorizontal: 3, paddingVertical: 1 },
});
