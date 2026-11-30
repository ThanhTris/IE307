import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const adb = join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe');
export function adbRun(args, encoding = 'utf8') {
  return execFileSync(adb, args, { encoding, timeout: 25000, maxBuffer: 20 * 1024 * 1024 });
}
export function screencap(outPath) {
  const buf = execFileSync(adb, ['exec-out', 'screencap', '-p'], { timeout: 25000, maxBuffer: 20 * 1024 * 1024 });
  writeFileSync(outPath, buf);
}
export function dumpNodes() {
  adbRun(['shell', 'uiautomator', 'dump', '/sdcard/ui.xml']);
  const xml = adbRun(['shell', 'cat', '/sdcard/ui.xml']);
  const nodes = [];
  for (const m of xml.matchAll(/<node\s+([^>]+?)\/?>/g)) {
    const attrs = {};
    for (const a of m[1].matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    const b = attrs.bounds?.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (b) {
      attrs.x1 = +b[1]; attrs.y1 = +b[2]; attrs.x2 = +b[3]; attrs.y2 = +b[4];
      attrs.cx = Math.round((attrs.x1 + attrs.x2) / 2);
      attrs.cy = Math.round((attrs.y1 + attrs.y2) / 2);
    }
    nodes.push(attrs);
  }
  return nodes;
}
const cmd = process.argv[2];
if (cmd === 'dump') {
  for (const n of dumpNodes()) {
    if (n.text || n['content-desc'] || n.clickable === 'true') {
      console.log(n.bounds, n.class?.split('.').pop(), 'click=' + n.clickable, 'text=' + JSON.stringify(n.text || ''), 'desc=' + JSON.stringify(n['content-desc'] || ''));
    }
  }
} else if (cmd === 'tap') {
  adbRun(['shell', 'input', 'tap', process.argv[3], process.argv[4]]);
} else if (cmd === 'tap-match') {
  const q = process.argv[3];
  const nodes = dumpNodes();
  const matches = n => (n.text && n.text.includes(q)) || (n['content-desc'] && n['content-desc'].includes(q));
  const exact = n => n.text === q || n['content-desc'] === q;
  const hit = nodes.find(n => n.clickable === 'true' && exact(n))
    ?? nodes.find(exact)
    ?? nodes.find(n => n.clickable === 'true' && matches(n))
    ?? nodes.find(matches);
  if (!hit) { console.error('NOT_FOUND:' + q); process.exit(2); }
  console.log('TAP', hit.cx, hit.cy, hit.text || hit['content-desc']);
  adbRun(['shell', 'input', 'tap', String(hit.cx), String(hit.cy)]);
} else if (cmd === 'type-match') {
  const q = process.argv[3];
  const val = process.argv[4];
  const nodes = dumpNodes();
  const hit = nodes.find(n => (n.text && n.text.includes(q)) || (n['content-desc'] && n['content-desc'].includes(q)));
  if (!hit) { console.error('NOT_FOUND:' + q); process.exit(2); }
  adbRun(['shell', 'input', 'tap', String(hit.cx), String(hit.cy)]);
  adbRun(['shell', 'input', 'text', val.replace(/ /g, '%s')]);
} else if (cmd === 'shot') {
  screencap(process.argv[3]);
  console.log('SAVED', process.argv[3]);
}
