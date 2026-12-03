// QA only: manage the two long-lived local stacks.
//   node .work/stacks/stack.mjs rebuild main|test   drop and recreate (schema, 253 dishes; test data for "test")
//   node .work/stacks/stack.mjs start main|test     restart the worker; "test" also starts the delete-account gateway
//                                                   and the fault proxy in front of it
//   node .work/stacks/stack.mjs images              serve dish images on 127.0.0.1:54630 (keeps running)
//   node .work/stacks/stack.mjs env main|test       point mobile/.env.local at that stack (anon key not printed)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
export const STACKS = {
  main: { id: 'gcd-main', api: 54401, db: 54402, mail: 54404, proxy: null, gateway: null },
  test: { id: 'gcd-test', api: 54501, db: 54502, mail: 54504, proxy: 54505, gateway: 54506 },
};
const [action, name] = process.argv.slice(2);

function npm(...args) {
  const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  return result.status ?? 1;
}
function must(status, label) { if (status !== 0) { console.error(`${label} failed (${status})`); process.exit(status); } }
function detached(args) { spawn(process.execPath, args, { cwd: root, detached: true, stdio: 'ignore' }).unref(); }

const stack = STACKS[name];
if (action === 'images') {
  await import('./serve-images.mjs');
} else if (!stack) {
  console.error('Usage: stack.mjs <rebuild|start|env> <main|test> | stack.mjs images');
  process.exit(2);
} else if (action === 'rebuild') {
  must(spawnSync('python', ['-X', 'utf8', '-P', '.work/stacks/build_data.py'], { cwd: root, stdio: 'inherit' }).status, 'bundle build');
  const runFolder = resolve(root, '.work/qa', stack.id);
  if (existsSync(resolve(runFolder, 'state.json'))) npm('run', 'qa:stop', '--', '--run-id', stack.id);
  // Keep the previous run folder under a new name; nothing is deleted here.
  if (existsSync(runFolder)) renameSync(runFolder, `${runFolder}.old-${Date.now()}`);
  must(npm('run', 'qa:start', '--', '--run-id', stack.id, '--api-port', String(stack.api), '--db-port', String(stack.db),
    '--mail-port', String(stack.mail), '--release-bundle', '.work/stacks/bundle/release-253.qa.json'), 'qa:start');
  if (name === 'test') must(spawnSync(process.execPath, ['.work/stacks/seed-test.mjs', stack.id], { cwd: root, stdio: 'inherit' }).status, 'test data');
} else if (action === 'start') {
  npm('run', 'qa:worker-start', '--', '--run-id', stack.id);
  if (stack.gateway) {
    // The QA stack has no edge runtime: this runs the real delete-account source and forwards everything else.
    detached(['.work/stacks/functions-gateway.mjs', stack.id, String(stack.gateway)]);
    console.log(`functions gateway 127.0.0.1:${stack.gateway} -> ${stack.api}`);
  }
  if (stack.proxy) {
    const upstream = stack.gateway ?? stack.api;
    detached(['scripts/gm65_fault_proxy.mjs', String(upstream), String(stack.proxy), '.work/stacks/fault-rule.json']);
    console.log(`fault proxy 127.0.0.1:${stack.proxy} -> ${upstream} (rule file .work/stacks/fault-rule.json)`);
  }
} else if (action === 'env') {
  const creds = JSON.parse(readFileSync(resolve(root, '.work/qa', stack.id, 'credentials.private.json'), 'utf8'));
  const url = `http://127.0.0.1:${stack.proxy ?? stack.api}`;
  const envPath = resolve(root, 'mobile/.env.local');
  const previous = existsSync(envPath) ? readFileSync(envPath, 'utf8').split(/\r?\n/) : [];
  const kept = previous.filter(line => line && !/^EXPO_PUBLIC_SUPABASE_(URL|PUBLISHABLE_KEY|ANON_KEY)=/.test(line));
  writeFileSync(envPath, [...kept, `EXPO_PUBLIC_SUPABASE_URL=${url}`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${creds.anonKey}`, ''].join('\n'));
  console.log(`mobile/.env.local -> ${url} (${stack.id}); ports to reverse: 8081 ${stack.proxy ?? stack.api} 54630`);
  if (existsSync(resolve(root, 'mobile/.env.development.local'))) console.warn('WARNING: mobile/.env.development.local exists and overrides .env.local; remove or rename it.');
} else {
  console.error(`Unknown action ${action}`);
  process.exit(2);
}
