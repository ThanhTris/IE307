import { StyleSheet } from 'react-native';
import { scaleStyles } from '../../src/shared/lib/scaledStyles';

const sheet = StyleSheet.create({
  row: { flexDirection: 'row', minHeight: 56, paddingVertical: 12, paddingHorizontal: 16, gap: 12, marginLeft: -12 },
  column: { gap: 10, padding: 10, marginTop: 8 },
  pill: { minHeight: 36, borderRadius: 18, paddingHorizontal: 14 },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  checkbox: { width: 20, height: 20, borderRadius: 4 },
  illustration: { width: 112, height: 112, borderRadius: 56 },
  photo: { width: '100%', height: 160 },
  card: { borderWidth: 1, borderRadius: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
});

test('the normal size returns the very same sheet', () => {
  expect(scaleStyles(sheet, 1)).toBe(sheet);
  expect(scaleStyles(sheet, 0.9)).toBe(sheet);
});

test('double size grows room fully above and below, a little at the sides, and keeps keys as they are', () => {
  const grown = scaleStyles(sheet, 2);
  expect(grown.row).toMatchObject({ minHeight: 84, paddingVertical: 18, paddingHorizontal: 20, gap: 16, marginLeft: -12 });
  // `padding` stays a shorthand, so an inline `padding` override still wins exactly as before.
  expect(grown.column).toMatchObject({ gap: 15, padding: 14, marginTop: 12 });
  expect(grown.column).not.toHaveProperty('paddingVertical');
  expect(scaleStyles(sheet, 2)).toBe(grown);
});

test('pills stay pills and small squares beside text grow with it; illustrations and photos keep their size', () => {
  const grown = scaleStyles(sheet, 2);
  expect(grown.pill).toMatchObject({ minHeight: 54, borderRadius: 999 });
  expect(grown.avatar).toEqual({ width: 54, height: 54, borderRadius: 27 });
  expect(grown.checkbox).toEqual({ width: 30, height: 30, borderRadius: 6 });
  expect(grown.illustration).toEqual(sheet.illustration);
  expect(grown.photo).toEqual(sheet.photo);
});

test('a tile sized by its aspect ratio keeps its own corners instead of becoming a circle', () => {
  const tile = StyleSheet.create({ tile: { minHeight: 0, aspectRatio: 1, borderRadius: 20 } });
  expect(scaleStyles(tile, 1.3).tile.borderRadius).toBe(20);
});

test('outlines thicken with the text; hairline dividers stay hairlines', () => {
  const grown = scaleStyles(sheet, 2);
  expect(grown.card.borderWidth).toBeGreaterThanOrEqual(1.5);
  expect(grown.card.borderRadius).toBe(12);
  expect(grown.divider.borderTopWidth).toBe(StyleSheet.hairlineWidth);
});
