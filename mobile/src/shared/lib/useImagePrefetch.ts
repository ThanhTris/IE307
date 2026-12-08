import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { dishImageSource } from '../ui/media/DishImage';

/**
 * Downloads dish photos before the screen that shows them, so a card and its photo appear together. All photos are
 * fetched; the result turns true once the first `waitFor` of them are cached (or failed), or after `timeoutMs`.
 */
export function useImagePrefetch(urls: readonly (string | null | undefined)[], { waitFor = urls.length, timeoutMs = 3000 } = {}): boolean {
  // The same filter `DishImage` applies, so what is cached is exactly what will be drawn.
  const key = urls.map(url => dishImageSource(url)?.uri).filter(Boolean).join('\n');
  const [readyKey, setReadyKey] = useState<string>();
  useEffect(() => {
    if (!key) return;
    let active = true;
    const done = () => { if (active) setReadyKey(key); };
    const loads = key.split('\n').map(uri => Promise.resolve().then(() => Image.prefetch(uri, 'memory-disk')).catch(() => false));
    void Promise.all(loads.slice(0, waitFor)).then(done);
    const timer = setTimeout(done, timeoutMs);
    return () => { active = false; clearTimeout(timer); };
  }, [key, waitFor, timeoutMs]);
  return !key || readyKey === key;
}
