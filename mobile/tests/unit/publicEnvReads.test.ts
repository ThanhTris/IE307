import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Expo replaces only literal `process.env.EXPO_PUBLIC_*` reads at build time. A computed
 * `process.env[key]` works under Jest and Metro dev but is undefined in a release build,
 * which is how the minimum-version gate stayed switched off without any test failing.
 */
const srcDir = join(__dirname, '../../src');
const sources = (readdirSync(srcDir, { recursive: true }) as string[]).filter(file => /\.tsx?$/.test(file));

test('no source file reads process.env with a computed key', () => {
  expect(sources.length).toBeGreaterThan(0);
  const offenders = sources.filter(file => /process\.env(\?\.)?\[/.test(readFileSync(join(srcDir, file), 'utf8')));
  expect(offenders).toEqual([]);
});
