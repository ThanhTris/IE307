import { memo, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import { Image as ExpoImage, type ImageContentFit, type ImageProps as ExpoImageProps } from 'expo-image';
import { ChoiceIconView } from '../icons/ChoiceIcon';
import type { ComponentThemeProps } from '../types';

const LOCAL_IMAGE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

/** Release builds accept https only. Development builds may also read the local QA image server. */
export function dishImageSource(uri: string | undefined | null): { uri: string } | undefined {
  return uri && (uri.startsWith('https://') || (__DEV__ && LOCAL_IMAGE.test(uri))) ? { uri } : undefined;
}

export type DishImageProps = ComponentThemeProps & {
  uri?: string | null;
  thumbnailUri?: string | null;
  source?: ImageSourcePropType;
  /** Prefer thumbnailUri when rendering compact rows or lists to reduce memory and decode cost. */
  preferThumbnail?: boolean;
  contentFit?: ImageContentFit;
  style?: StyleProp<ViewStyle>;
  imageScale?: number;
  /** Fade-in in milliseconds; 0 for photos that were prefetched and must appear with their card. */
  transition?: number;
  iconSize?: number;
  fallback?: ReactNode;
  testID?: string;
  fallbackTestID?: string;
  accessibilityLabel?: string;
};

/**
 * Shared dish artwork component backed by expo-image (GM-64).
 * Uses memory-disk caching, enforces https-only URLs in release, and keeps a fixed fallback container on error
 * so layouts never jump while loading or failing.
 */
export const DishImage = memo(function DishImage({
  uri,
  thumbnailUri,
  source,
  preferThumbnail = false,
  contentFit = 'cover',
  style,
  imageScale = 1,
  transition = 150,
  iconSize = 36,
  fallback,
  testID,
  fallbackTestID = 'dish-image-fallback',
  accessibilityLabel,
  colors,
}: DishImageProps) {
  const [failedPrimary, setFailedPrimary] = useState<string>();
  const [failedFallbackUri, setFailedFallbackUri] = useState<string>();

  const primaryUri = preferThumbnail && thumbnailUri ? thumbnailUri : uri;
  const secondaryUri = preferThumbnail && thumbnailUri && uri && uri !== thumbnailUri ? uri : undefined;

  const resolvedSource =
    source
    ?? (primaryUri && failedPrimary !== primaryUri ? dishImageSource(primaryUri) : undefined)
    ?? (secondaryUri && failedFallbackUri !== secondaryUri ? dishImageSource(secondaryUri) : undefined);

  const activeUri = !source && typeof resolvedSource === 'object' && resolvedSource !== null && 'uri' in resolvedSource ? resolvedSource.uri : undefined;
  const hasImage = Boolean(resolvedSource && (source ? failedPrimary !== String(source) : true));

  const handleError = () => {
    if (source) {
      setFailedPrimary(String(source));
    } else if (activeUri && activeUri === primaryUri) {
      setFailedPrimary(primaryUri);
    } else if (activeUri && activeUri === secondaryUri) {
      setFailedFallbackUri(secondaryUri);
    }
  };

  if (!hasImage) {
    return (
      <View
        testID={fallbackTestID}
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel ? `${accessibilityLabel} · Chưa có ảnh` : undefined}
        style={[styles.fallback, { backgroundColor: colors?.warm ?? '#F4EFE4' }, style]}
      >
        {fallback ?? <ChoiceIconView icon={{ food: 'silverware-fork-knife' }} size={iconSize} scaleWith="none" color={colors?.primary ?? '#2E9A3C'} />}
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors?.warm ?? '#F4EFE4' }, style]}>
      <ExpoImage
        testID={testID}
        source={resolvedSource as ExpoImageProps['source']}
        contentFit={contentFit}
        cachePolicy="memory-disk"
        transition={transition}
        accessible={Boolean(accessibilityLabel)}
        accessibilityLabel={accessibilityLabel}
        accessibilityIgnoresInvertColors
        onError={handleError}
        style={[styles.image, imageScale !== 1 ? { transform: [{ scale: imageScale }] } : undefined]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  fallback: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
