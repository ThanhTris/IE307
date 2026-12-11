import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/**
 * Whether a row's buttons fit beside its text: only when the text keeps `minTextWidth`. Flex wrap alone cannot do
 * this, because Yoga shrinks the text instead of wrapping, so the row measures both widths. Stacked until both are
 * known, so a narrow screen never shows squeezed text first.
 */
export function useActionsBeside(minTextWidth: number, gap: number) {
  const [bodyWidth, setBodyWidth] = useState(0);
  const [actionsWidth, setActionsWidth] = useState(0);
  const measure = (set: (width: number) => void) => (event: LayoutChangeEvent) => set(Math.round(event.nativeEvent.layout.width));
  return {
    beside: bodyWidth > 0 && actionsWidth > 0 && bodyWidth - actionsWidth - gap >= minTextWidth,
    onBodyLayout: measure(setBodyWidth),
    onActionsLayout: measure(setActionsWidth),
  };
}
