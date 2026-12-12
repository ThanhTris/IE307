import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The owner asked for no page transitions: every navigator has to say so, or the platform slides the page on its own. */
const appDir = join(__dirname, '../../src/app');
const layouts = (readdirSync(appDir, { recursive: true }) as string[]).filter(file => file.endsWith('_layout.tsx'));

test('there is at least the root and the room navigator', () => {
  expect(layouts.length).toBeGreaterThanOrEqual(2);
});

test.each(layouts)('%s turns the page transition off', file => {
  const source = readFileSync(join(appDir, file), 'utf8');
  const navigators = source.match(/<Stack screenOptions=\{\{[^}]*/g) ?? [];
  expect(navigators.length).toBe((source.match(/<Stack[\s>](?!\.)/g) ?? []).length);
  for (const navigator of navigators) expect(navigator).toContain("animation: 'none'");
  expect(source).not.toMatch(/animation: '(?!none')/);
});
