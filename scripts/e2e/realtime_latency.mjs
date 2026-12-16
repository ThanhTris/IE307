#!/usr/bin/env node
// Time from a change made by one phone to the signal the other phone receives over Realtime (GM-74).
//
//   node scripts/e2e/realtime_latency.mjs --qa-manifest .work/qa/<run-id>/manifest.json [--runs 30]
//   node scripts/e2e/realtime_latency.mjs --base-url <url> --publishable-key <key> --allow-remote --delete-guests [--runs 30]
//
// Two guests share one lobby. The host changes their own preferences; the member listens on room_version_signals
// with the same subscription the app uses. Measured on this computer's clock: request sent -> signal received,
// and request answered -> signal received (negative when the signal overtakes the answer). Never prints tokens or keys.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const argv = process.argv.slice(2);
const option = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const contractVersion = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const preferences = { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false };
const RUNS = Number(option('--runs') ?? 30);

function target() {
  const baseOption = option('--base-url');
  if (baseOption) {
    const key = option('--publishable-key');
    assert.ok(key, '--publishable-key is required with --base-url');
    assert.ok(argv.includes('--allow-remote') && argv.includes('--delete-guests'), 'a remote project needs --allow-remote and --delete-guests');
    return { base: baseOption.replace(/\/$/, ''), key, label: new URL(baseOption).host };
  }
  const manifest = JSON.parse(readFileSync(option('--qa-manifest') ?? '', 'utf8'));
  assert.equal(manifest.format, 'gm03-qa-manifest-v1', 'not a GM-03 QA manifest');
  const base = manifest.endpoint?.baseUrl;
  assert.equal(new URL(base).hostname, '127.0.0.1', 'the QA API must be on loopback');
  const status = spawnSync(process.execPath, [resolve(root, 'node_modules/supabase/dist/supabase.js'), 'status', '--output', 'json', '--workdir', manifest.workdir],
    { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.equal(status.status, 0, 'supabase status failed for the QA run');
  const parsed = JSON.parse(status.stdout);
  return { base, key: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY, label: manifest.projectId };
}

const { base, key, label } = target();
const requestId = prefix => `${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}`;
const post = async (path, token, body) => {
  const response = await fetch(`${base}${path}`, {
    method: 'POST', signal: AbortSignal.timeout(30000),
    headers: { apikey: key, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
};
const api = async (user, command, args = {}) => {
  const { status, body } = await post('/rest/v1/rpc/dish_session', user.token, { command, payload: { contractVersion, ...args } });
  assert.equal(body.ok, true, `${command} rejected: ${body.error?.messageKey ?? status}`);
  return body.data;
};
const created = [];
const guest = async name => {
  const { status, body } = await post('/auth/v1/signup', null, { data: { display_name: name } });
  assert.ok(status === 200 && body.access_token, `guest signup failed (${status})`);
  const user = { token: body.access_token };
  created.push(user);
  return user;
};

let openRoom; // { host, roomId } while the lobby exists
async function cleanUp() {
  // An account in an open room cannot be deleted, so the host closes the lobby first.
  if (openRoom) {
    const { host: owner, roomId } = openRoom;
    openRoom = undefined;
    const last = await api(owner, 'snapshot', { roomId });
    await api(owner, 'cancel', { requestId: requestId('cancel'), roomId, expectedVersion: last.version });
  }
  if (!argv.includes('--delete-guests')) return;
  // Try every guest: one refusal (an open room) must not leave the others behind.
  const refused = [];
  for (const user of created.splice(0)) {
    const gone = await post('/functions/v1/delete-account', user.token, { requestId: randomUUID() });
    if (gone.status !== 200) refused.push(gone.status);
  }
  assert.equal(refused.length, 0, `delete-account refused ${refused.length} guests, http ${refused[0]}`);
}
// A failed run must not leave anonymous users or an open lobby on a hosted project.
process.on('uncaughtException', error => {
  console.error(error);
  void cleanUp().catch(failure => console.error(failure.message)).finally(() => process.exit(1));
});

/** The app's room subscription (features/rooms/services/roomRealtime.ts), reduced to what is timed. */
function listen(roomId, token, onSignal) {
  const socket = new WebSocket(`${base.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`);
  const topic = `realtime:room-version:${roomId}`;
  let ref = 0;
  const send = message => socket.send(JSON.stringify({ ...message, ref: String(++ref) }));
  const ready = new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('the subscription was not confirmed in 20 s')), 20000);
    socket.onopen = () => send({ topic, event: 'phx_join', join_ref: '1', payload: {
      config: { broadcast: { self: false }, presence: { key: '' }, private: false,
        postgres_changes: ['INSERT', 'UPDATE'].map(event => ({ event, schema: 'public', table: 'room_version_signals', filter: `room_id=eq.${roomId}` })) },
      access_token: token,
    } });
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data));
      if (message.topic !== topic) return;
      if (message.event === 'system' && message.payload?.extension === 'postgres_changes') {
        clearTimeout(timer);
        if (message.payload.status === 'ok') done(); else fail(new Error('the subscription was refused'));
      }
      if (message.event === 'postgres_changes') onSignal(message.payload?.data?.record?.version, performance.now());
    };
    socket.onerror = () => { clearTimeout(timer); fail(new Error('websocket error')); };
  });
  const beat = setInterval(() => { if (socket.readyState === 1) send({ topic: 'phoenix', event: 'heartbeat', payload: {} }); }, 25000);
  return { ready, close: () => { clearInterval(beat); socket.close(); } };
}

const host = await guest('Latency host'), member = await guest('Latency member');
const room = await api(host, 'create', { requestId: requestId('create'), displayName: 'Latency host', settings: { dishCount: 10, mealSlot: 'lunch', desiredAt: null }, preferences });
openRoom = { host, roomId: room.roomId };
await api(member, 'join', { requestId: requestId('join'), code: room.code, displayName: 'Latency member' });

let waiting = null;
const subscription = listen(room.roomId, member.token, (version, at) => { if (waiting && version > waiting.after) { waiting.done(at); waiting = null; } });
await subscription.ready;
// The server confirms the subscription slightly before the first change can be delivered.
await new Promise(done => setTimeout(done, 2000));

const fromSend = [], fromAnswer = [];
let missed = 0;
for (let run = 0; run < RUNS; run += 1) {
  const before = await api(host, 'snapshot', { roomId: room.roomId });
  const arrived = new Promise(done => {
    const timer = setTimeout(() => { waiting = null; done(null); }, 10000);
    waiting = { after: before.version, done: at => { clearTimeout(timer); done(at); } };
  });
  const sent = performance.now();
  await api(host, 'updatePreferences', { requestId: requestId('prefs'), roomId: room.roomId, expectedVersion: before.version, preferences: { ...before.ownPreferences, avoidRecent: run % 2 === 0 } });
  const answered = performance.now();
  const at = await arrived;
  if (at === null) missed += 1;
  else { fromSend.push(at - sent); fromAnswer.push(at - answered); }
  await new Promise(done => setTimeout(done, 1000));
}
subscription.close();

await cleanUp();

const percentile = (list, p) => (list.length ? Math.round(list.slice().sort((a, b) => a - b)[Math.min(list.length - 1, Math.ceil((p / 100) * list.length) - 1)]) : null);
const summary = list => ({ p50: percentile(list, 50), p95: percentile(list, 95), max: percentile(list, 100) });
const report = { target: label, at: new Date().toISOString(), runs: RUNS, delivered: fromSend.length, missed, sentToSignalMs: summary(fromSend), answeredToSignalMs: summary(fromAnswer) };
const outDir = resolve(root, '.work/e2e');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, `realtime-${Date.now()}.json`), `${JSON.stringify({ ...report, samplesMs: fromSend.map(Math.round) }, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
process.exit(missed ? 1 : 0);
