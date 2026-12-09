import { Children, createContext, useContext, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { HUGE_TEXT, LARGE_TEXT, useTextScale } from '../../../shared/lib/textScale';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

/** How many tiles share a row in the grid around a tile; null outside a grid. */
const GridColumns = createContext<number | null>(null);
export const useGridColumns = () => useContext(GridColumns);

/**
 * Number of tiles per row: 4 tiles go 2 × 2; 5 or more go 3 per row when the screen is wide enough and 2 when it is
 * narrow. Large text keeps 2 per row (tiles grow taller, their content stays centred); very large text, or a phone too
 * narrow for two readable tiles, uses one column of list rows.
 */
export function gridColumns(count: number, width: number, textScale: number): number {
  if (count <= 1 || textScale >= HUGE_TEXT) return 1;
  if (textScale >= LARGE_TEXT) return width >= 320 ? 2 : 1;
  if (count <= 4) return 2;
  return width >= 360 && textScale <= 1.2 ? 3 : 2;
}

/**
 * Rows of equal tiles that run edge to edge: each row spreads its tiles with `space-between`, so the first tile touches
 * the left edge and the last the right edge, in line with the full-width rows around the grid. A short last row is
 * padded with invisible tiles so every tile keeps the same width. The tiles read the column count, so tiles that share
 * a row centre their content and a single column becomes a list.
 */
export function ChoiceGrid({ children }: { children: ReactNode }) {
  const styles = useScaledStyles(baseStyles);
  const { width: windowWidth } = useWindowDimensions();
  const { scale, v, h } = useTextScale();
  // The width the grid really has (a sheet or a split-view window is narrower than the screen); the window width until measured.
  const [measured, setMeasured] = useState(0);
  const tiles = Children.toArray(children);
  const columns = gridColumns(tiles.length, measured ? measured + 2 * 24 : windowWidth, scale);
  const rows: ReactNode[][] = [];
  for (let index = 0; index < tiles.length; index += columns) rows.push(tiles.slice(index, index + columns));
  return <GridColumns.Provider value={columns}>
    <View testID="choice-grid" onLayout={event => setMeasured(event.nativeEvent.layout.width)} style={[styles.grid, { gap: v(8) }]}>
      {rows.map((row, rowIndex) => <View key={rowIndex} style={[styles.row, { gap: h(8) }]}>
        {row}
        {Array.from({ length: columns - row.length }, (_, pad) => <View key={`pad-${pad}`} testID="choice-grid-pad" style={styles.pad} />)}
      </View>)}
    </View>
  </GridColumns.Provider>;
}

const baseStyles = StyleSheet.create({
  grid: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch' },
  pad: { flex: 1, flexBasis: 0 },
});
