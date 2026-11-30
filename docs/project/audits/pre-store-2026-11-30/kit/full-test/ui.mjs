// AVD driver for the full test run. Usage: node .work/full-test/ui.mjs <step> [<step> ...]
// Steps: see | tap:<label> | tapxy:<x>,<y> | type:<text> | back | home | wait:<sec> | until:<text>[@sec]
//        swipe:<left|right|up|down> | shot:<name> | key:<code> | link:<url>
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adbRun, dumpNodes, screencap } from '../avd_ui.mjs';

const SHOTS = join(import.meta.dirname, 'shots');
mkdirSync(SHOTS, { recursive: true });
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const stateOf = id => JSON.parse(readFileSync(new URL(`../qa/${id}/state.json`, import.meta.url), 'utf8'));
const label = n => (n.text || n['content-desc'] || '').replace(/&#10;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"');

function see() {
  const lines = [];
  for (const n of dumpNodes()) {
    const value = label(n);
    if (!value) continue;
    const mark = n.clickable === 'true' ? '*' : ' ';
    const state = n.checked === 'true' ? '[x]' : n.enabled === 'false' ? '[off]' : '';
    lines.push(`${mark}${n.cx},${n.cy} ${state}${value.slice(0, 90)}`);
  }
  console.log(lines.join('\n'));
}
function find(query) {
  const nodes = dumpNodes();
  const exact = n => label(n) === query;
  const part = n => label(n).includes(query);
  return nodes.find(n => n.clickable === 'true' && exact(n)) ?? nodes.find(exact)
    ?? nodes.find(n => n.clickable === 'true' && part(n)) ?? nodes.find(part);
}
const SWIPES = { left: [900, 1200, 150, 1200], right: [150, 1200, 900, 1200], up: [540, 1800, 540, 700], down: [540, 700, 540, 1800] };

for (const step of process.argv.slice(2)) {
  const [name, ...rest] = step.split(':');
  const arg = rest.join(':');
  if (name === 'see') see();
  else if (name === 'tap') {
    let hit = find(arg);
    for (let i = 0; !hit && i < 5; i += 1) { sleep(1000); hit = find(arg); }
    if (!hit) { console.log(`NOT_FOUND ${arg}`); see(); process.exit(2); }
    adbRun(['shell', 'input', 'tap', String(hit.cx), String(hit.cy)]);
    sleep(700);
  } else if (name === 'tapxy') { const [x, y] = arg.split(','); adbRun(['shell', 'input', 'tap', x, y]); sleep(600); }
  else if (name === 'double') { const [x, y] = arg.split(','); adbRun(['shell', `input tap ${x} ${y}; input tap ${x} ${y}`]); sleep(1200); }
  else if (name === 'type') { adbRun(['shell', 'input', 'text', arg.replace(/ /g, '%s')]); sleep(500); }
  else if (name === 'chars') { for (const c of arg) { adbRun(['shell', 'input', 'text', c]); sleep(250); } }
  else if (name === 'otp') {
    // Reads the newest 6-digit code for this address from the test mailbox and types it. Never printed.
    const mail = `http://127.0.0.1:${stateOf('gcd-test').ports.mail}`;
    const list = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:${arg}`)}`)).json();
    if (!list.messages?.length) { console.log(`NO_MAIL ${arg}`); process.exit(2); }
    const message = await (await fetch(`${mail}/api/v1/message/${list.messages[0].ID}`)).json();
    const code = `${message.Text ?? ''}`.match(/\b(\d{6})\b/)?.[1] ?? `${message.HTML ?? ''}`.match(/\b(\d{6})\b/)?.[1];
    if (!code) { console.log('NO_CODE'); process.exit(2); }
    for (const c of code) { adbRun(['shell', 'input', 'text', c]); sleep(250); }
    console.log(`OTP typed (${list.messages[0].Subject})`);
  } else if (name === 'pwd') {
    const file = new URL('../stacks/accounts.private.json', import.meta.url);
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    saved[arg] ??= { password: `Qa-${randomBytes(9).toString('base64url')}1` };
    writeFileSync(file, JSON.stringify(saved, null, 2));
    adbRun(['shell', 'input', 'text', saved[arg].password]); sleep(500);
  }
  else if (name === 'back') { adbRun(['shell', 'input', 'keyevent', '4']); sleep(800); }
  else if (name === 'home') { adbRun(['shell', 'input', 'keyevent', '3']); sleep(800); }
  else if (name === 'key') { adbRun(['shell', 'input', 'keyevent', arg]); sleep(400); }
  else if (name === 'wait') sleep(Number(arg) * 1000);
  else if (name === 'relaunch') {
    // A deep link right after force-stop only lands on the launcher, so open Expo Go first.
    adbRun(['shell', 'am', 'force-stop', 'host.exp.exponent']);
    adbRun(['shell', 'monkey', '-p', 'host.exp.exponent', '-c', 'android.intent.category.LAUNCHER', '1']);
    sleep(5000);
    adbRun(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', "'exp://127.0.0.1:8081'", 'host.exp.exponent']);
    sleep(Number(arg || 8) * 1000);
  }
  else if (name === 'clear') { adbRun(['shell', 'input', 'keyevent', '123']); adbRun(['shell', 'input', 'keyevent', ...Array(Number(arg || 40)).fill('67')]); sleep(500); }
  else if (name === 'until') {
    const [text, limit = '30'] = arg.split('@');
    const end = Date.now() + Number(limit) * 1000;
    let hit = find(text);
    while (!hit && Date.now() < end) { sleep(1000); hit = find(text); }
    if (!hit) { console.log(`TIMEOUT ${text}`); see(); process.exit(2); }
  } else if (name === 'swipe') { const p = SWIPES[arg]; adbRun(['shell', 'input', 'swipe', ...p.map(String), '250']); sleep(700); }
  else if (name === 'shot') { screencap(join(SHOTS, `${arg}.png`)); console.log(`SHOT ${arg}`); }
  else if (name === 'link') { adbRun(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', `'${arg}'`, 'host.exp.exponent']); sleep(1500); }
  else { console.log(`UNKNOWN ${step}`); process.exit(2); }
}
