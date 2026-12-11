import { PixelRatio, StyleSheet, useWindowDimensions } from 'react-native';
import { appTextScales, useAppPreferences } from './AppPreferences';

/** No text grows past this multiple of its designed size, whatever the system and in-app settings add up to. */
export const MAX_TEXT_SCALE = 2;
/**
 * Headings stop growing near this size, so at the largest text a title is about as big as body text and stands out by
 * weight only (as iOS does at its accessibility sizes). A heading far bigger than the buttons under it looks unbalanced.
 */
const HEADING_CEILING = 30;
const HEADING_MIN_SCALE = 1.25;
/** Icons up to this size sit beside text and grow with it; bigger ones are illustrations and keep their size. */
export const INLINE_ICON_MAX = 32;
/** The heading size a screen title is designed at; icons beside a title grow as much as it does. */
const TITLE_SIZE = 20;
/** Android reports its 1.3 and 1.6 settings as floats just under the number, so the levels start a hair below. */
export const LARGE_TEXT = 1.29;
export const HUGE_TEXT = 1.59;

/**
 * The most a text designed at `fontSize` may grow. Bigger designs grow less, yet never end up smaller than a smaller
 * design: body text doubles, mid headings stop near 30, large headings grow by 1.25.
 */
export function maxTextScale(fontSize: number): number {
  return Math.min(MAX_TEXT_SCALE, Math.max(HEADING_MIN_SCALE, HEADING_CEILING / fontSize));
}

/**
 * How much room grows with the text: 1 at the normal size, 1.5 at double size. Bigger words need more air around them,
 * or the screen feels cramped even when nothing is cut off.
 */
export function spaceScale(scale: number): number {
  return Math.min(1.5, Math.max(1, 1 + (scale - 1) * 0.6));
}

/**
 * Vertical room (padding top/bottom, gaps between rows, minimum heights) grows fully with `spaceScale`; side padding
 * grows by at most 4, because on a narrow phone every pixel of width costs wrapped words. `box` sizes anything that
 * holds a line of text you tap (button, pill, chip, tab, input) so bigger words never sit against its edges.
 * `iconSize` grows an icon beside text exactly as much as the text (×2 at double size), so icon and words keep their
 * designed proportion; `titleIconSize` does the same for icons beside a title, which grows less. `border` thickens outlines
 * with the room around them, so a big word never sits in a hairline box. Nothing ever shrinks below its design.
 */
export function spacing(scale: number) {
  const factor = spaceScale(scale);
  const textFactor = Math.min(MAX_TEXT_SCALE, Math.max(1, scale));
  const titleFactor = Math.min(textFactor, maxTextScale(TITLE_SIZE));
  const v = (base: number) => Math.round(base * factor);
  return {
    v,
    h: (base: number) => base + Math.min(4, Math.round((factor - 1) * 8)),
    box: (minHeight: number, paddingVertical = 6) => ({ minHeight: v(minHeight), paddingVertical: v(paddingVertical) }),
    iconSize: (size: number) => size > INLINE_ICON_MAX ? size : Math.round(size * textFactor),
    titleIconSize: (size: number) => size > INLINE_ICON_MAX ? size : Math.round(size * titleFactor),
    boxIconSize: (size: number) => size > INLINE_ICON_MAX ? size : Math.round(size * factor),
    // A hairline divider stays one pixel, also on a low-density screen where it measures 1.
    border: (width: number) => width < 1 || width === StyleSheet.hairlineWidth || factor === 1 ? width : PixelRatio.roundToNearestPixel(width * factor),
  };
}

/**
 * The text size in use: system setting × in-app setting, capped. `large` turns side-by-side layouts into stacked ones;
 * `huge` also drops decoration. `v` and `h` scale vertical and side spacing with the text (see `spacing`).
 */
export function useTextScale() {
  const { textSize } = useAppPreferences();
  const { fontScale } = useWindowDimensions();
  const scale = Math.min(MAX_TEXT_SCALE, fontScale * appTextScales[textSize]);
  return { scale, large: scale >= LARGE_TEXT, huge: scale >= HUGE_TEXT, ...spacing(scale) };
}

/**
 * Glues the last two words of a short centred label, so a wrap never leaves one word alone on the last line
 * ("Không / giới hạn" instead of "Không giới / hạn").
 */
const NO_BREAK_SPACE = String.fromCharCode(0xa0);
export function keepLastWordsTogether(label: string): string {
  const words = label.trim().split(/\s+/);
  if (words.length < 3) return label;
  return `${words.slice(0, -2).join(' ')} ${words.slice(-2).join(NO_BREAK_SPACE)}`;
}
