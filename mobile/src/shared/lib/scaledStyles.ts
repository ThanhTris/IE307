import { useMemo } from 'react';
import { spaceScale, spacing, useTextScale } from './textScale';

type Style = Record<string, unknown>;
type Sheet = Record<string, Style>;

/** Room above and below grows fully with the text. */
const VERTICAL = ['minHeight', 'paddingVertical', 'paddingTop', 'paddingBottom', 'marginVertical', 'marginTop', 'marginBottom', 'rowGap'] as const;
/** Room at the sides grows a little: on a narrow phone every pixel of width costs a wrapped word. */
const SIDE = ['padding', 'paddingHorizontal', 'paddingLeft', 'paddingRight', 'paddingStart', 'paddingEnd', 'columnGap'] as const;
/** Outlines thicken with the room around them; hairline dividers stay hairlines. */
const BORDERS = ['borderWidth', 'borderTopWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderRightWidth', 'borderStartWidth', 'borderEndWidth'] as const;

/** Squares in this range sit beside text and grow with it; bigger ones are illustrations and keep their size. */
const SMALL_SQUARE = { min: 16, max: 48 } as const;

const cache = new WeakMap<object, Map<number, unknown>>();

/**
 * A screen's style sheet with its room scaled to the text size: minimum heights, padding, vertical margins and gaps.
 * Each key is scaled where it is, never split into a more specific one, so inline overrides in a style array keep
 * winning as before. Outlines of 1dp or more thicken with the room (hairline dividers stay). Other widths and heights and
 * font sizes stay as designed (fonts scale in `Text` itself). A pill whose
 * radius is half its minimum height stays a pill as it grows, and a small square beside text (16–48) grows and keeps its
 * shape. Negative margins (icon insets) are left alone. At the normal size the very same sheet comes back.
 */
export function scaleStyles<T extends object>(sheet: T, scale: number): T {
  if (spaceScale(scale) === 1) return sheet;
  const key = Math.round(scale * 100) / 100;
  let byScale = cache.get(sheet);
  if (!byScale) { byScale = new Map(); cache.set(sheet, byScale); }
  const hit = byScale.get(key);
  if (hit) return hit as T;
  const { v, h, border } = spacing(scale);
  const out: Sheet = {};
  for (const [name, style] of Object.entries(sheet as Sheet)) {
    if (!style || typeof style !== 'object') { out[name] = style; continue; }
    const next: Style = { ...style };
    for (const prop of VERTICAL) {
      const value = style[prop];
      if (typeof value === 'number' && value > 0) next[prop] = v(value);
    }
    for (const prop of SIDE) {
      const value = style[prop];
      if (typeof value === 'number' && value > 0) next[prop] = h(value);
    }
    for (const prop of BORDERS) {
      const value = style[prop];
      if (typeof value === 'number' && value > 0) next[prop] = border(value);
    }
    if (typeof style.gap === 'number' && style.gap > 0) next.gap = style.flexDirection === 'row' ? h(style.gap) : v(style.gap);
    const radius = style.borderRadius;
    // A tile with minHeight 0 (it takes its height from an aspect ratio) is not a pill: it keeps its own corners.
    if (typeof radius === 'number' && typeof style.minHeight === 'number' && style.minHeight > 0 && radius * 2 >= style.minHeight) next.borderRadius = 999;
    // A small square beside text (letter avatar, checkbox, number badge, icon circle) grows with it and keeps its shape.
    const side = style.width;
    if (typeof side === 'number' && side === style.height && side >= SMALL_SQUARE.min && side <= SMALL_SQUARE.max) {
      const grown = v(side);
      next.width = grown;
      next.height = grown;
      if (typeof radius === 'number') next.borderRadius = radius * 2 >= side ? grown / 2 : Math.round((radius * grown) / side);
    }
    out[name] = next;
  }
  byScale.set(key, out);
  return out as T;
}

/** `scaleStyles` for the text size in use; re-renders pick up a change of the system or in-app size. */
export function useScaledStyles<T extends object>(sheet: T): T {
  const { scale } = useTextScale();
  return useMemo(() => scaleStyles(sheet, scale), [sheet, scale]);
}
