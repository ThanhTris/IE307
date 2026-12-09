import { useWindowDimensions } from 'react-native';
import { appTextScales, useAppPreferences } from './AppPreferences';

/** No text grows past this multiple of its designed size, whatever the system and in-app settings add up to. */
export const MAX_TEXT_SCALE = 2;
/** Headings stop growing near this size, so they never push the content off the screen. */
const HEADING_CEILING = 32;
const HEADING_MIN_SCALE = 1.35;
/** Android reports its 1.3 and 1.6 settings as floats just under the number, so the levels start a hair below. */
export const LARGE_TEXT = 1.29;
export const HUGE_TEXT = 1.59;

/**
 * The most a text designed at `fontSize` may grow. Bigger designs grow less, yet never end up smaller than a smaller
 * design: body text doubles, mid headings stop near 32, large headings grow by 1.35.
 */
export function maxTextScale(fontSize: number): number {
  return Math.min(MAX_TEXT_SCALE, Math.max(HEADING_MIN_SCALE, HEADING_CEILING / fontSize));
}

/**
 * The text size in use: system setting × in-app setting, capped. `large` turns side-by-side layouts into stacked ones;
 * `huge` also drops decoration.
 */
export function useTextScale() {
  const { textSize } = useAppPreferences();
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(MAX_TEXT_SCALE, fontScale * appTextScales[textSize]);
  return { scale, large: scale >= LARGE_TEXT, huge: scale >= HUGE_TEXT };
}
