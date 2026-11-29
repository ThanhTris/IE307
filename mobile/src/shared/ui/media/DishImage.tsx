import { Image, type ImageSource } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = {
  label?: string;
  fallbackLabel?: string;
  uri?: string;
  source?: ImageSource | readonly ImageSource[] | number;
  style: StyleProp<ViewStyle>;
  fallback: ReactNode;
  contentFit?: 'contain' | 'cover';
  scale?: number;
  fallbackTestID?: string;
};

function isSourceList(source: Props['source']): source is readonly ImageSource[] {
  return Array.isArray(source);
}

export function DishImage({ uri, source, ...props }: Props) {
  const image = isSourceList(source) ? [...source] : source ?? (uri ? { uri } : undefined);
  const identity = JSON.stringify(image) ?? '';
  return <DishImageContent key={identity} {...props} source={image} identity={identity} />;
}

function DishImageContent({ source, identity, label, fallbackLabel, style, fallback, contentFit = 'cover', scale = 1, fallbackTestID }: Omit<Props, 'uri' | 'source'> & { source?: ImageSource | ImageSource[] | number; identity: string }) {
  const [failed, setFailed] = useState(false);
  const hasImage = !!source && !failed;
  return <View style={[styles.frame, style]} accessible={!!label} accessibilityRole={label ? 'image' : undefined}
    accessibilityLabel={hasImage ? label : fallbackLabel ?? label}>
    {hasImage ? (
      <Image source={source} contentFit={contentFit} cachePolicy="memory-disk" transition={120} recyclingKey={identity}
        accessible={false} accessibilityIgnoresInvertColors onError={() => setFailed(true)}
        style={[styles.image, scale !== 1 && { transform: [{ scale }] }]} />
    ) : (
      <View testID={fallbackTestID} style={styles.fallback} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {fallback}
      </View>
    )}
  </View>;
}

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
