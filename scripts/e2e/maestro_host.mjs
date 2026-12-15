#!/usr/bin/env node
// The second player for the Maestro flows: a guest that hosts one room over REST while Maestro drives the app.
// It prints ROOM_CODE, waits until the app's player is ready, starts, then plays its own part.
//   --mode join   start the room and stop there (join_by_code.yaml)
//   --mode vote   vote OK on every dish after the app's ballot arrives, keep every dish in round 2 (round2_result.yaml)
//   --mode round1 the same, then stop after round 1 (offline_vote_resync.yaml)
// Default target is an owned GM-03 QA stack (--qa-manifest). A hosted project needs --base-url, --publishable-key and
// --allow-remote; it then leaves one guest and one room there. Never prints tokens, ballots or keys.
// Test cases covered: TC-ROOM-001, TC-VOTE1-010, TC-RES-003 (docs/testing/TEST_CASES.md)
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const argv = process.argv.slice(2);
const option = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const contractVersion = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const preferences = { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false };
const mode = option('--mode') ?? 'vote';
assert.ok(['join', 'vote', 'round1'].includes(mode), '--mode is join, vote or round1');

function target() {
  const baseOption = option('--base-url');
  if (baseOption) {
    const key = option('--publishable-key');
    assert.ok(key, '--publishable-key is required with --base-url');
    assert.ok(argv.includes('--allow-remote'), 'a remote project needs --allow-remote: this creates a guest and a room there');
    return { base: baseOption.replace(/\/$/, ''), key };
  }
  const manifestPath = option('--qa-manifest') || process.env.GM03_QA_MANIFEST;
  assert.ok(manifestPath, 'pass --qa-manifest .work/qa/<run-id>/manifest.json (from npm run qa:start)');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const base = manifest.endpoint?.baseUrl;
  assert.equal(new URL(base).hostname, '127.0.0.1', 'the QA API must be on loopback');
  const status = spawnSync(process.execPath, [resolve(root, 'node_modules/supabase/dist/supabase.js'), 'status', '--output', 'json', '--workdir', manifest.workdir],
    { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.equal(status.status, 0, 'supabase status failed for the QA run');
  const parsed = JSON.parse(status.stdout);
  return { base, key: parsed.ANON_KEY || parsed.PUBLISHABLE_KEY };
}

const { base, key } = target();
const say = message => console.log(`${new Date().toISOString().slice(11, 19)} ${message}`);
const requestId = prefix => `${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}`;
const sleep = ms => new Promise(done => setTimeout(done, ms));

const signup = await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ data: { display_name: 'Maestro host' } }) });
assert.equal(signup.status, 200, `guest signup failed (${signup.status})`);
const { access_token: token, user } = await signup.json();

async function api(command, args = {}) {
  const response = await fetch(`${base}/rest/v1/rpc/dish_session`, {
    method: 'POST', headers: { apikey: key, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ command, payload: { contractVersion, ...args } }),
  });
  const body = await response.json();
  assert.ok(response.status === 200 && body.ok === true, `${command} failed: ${response.status} ${body.error?.messageKey ?? ''}`);
  return body.data;
}

const made = await api('create', { requestId: requestId('create'), displayName: 'Maestro host', settings: { dishCount: 10, mealSlot: 'lunch', desiredAt: null }, preferences });
console.log(`ROOM_CODE=${made.code}`);
const snapshot = () => api('snapshot', { roomId: made.roomId });
const others = s => s.members.filter(member => member.userId !== user.id);

async function until(label, test, seconds = 300) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const s = await snapshot();
    if (test(s)) { say(label); return s; }
    await sleep(1000);
  }
  throw new Error(`timed out waiting for: ${label}`);
}

async function ballot(s, round, choice) {
  await api('submit', { requestId: requestId('submit'), roomId: made.roomId, round, poolVersion: s.poolVersion, expectedVersion: s.version, votes: s.pool.map(dish => ({ roundDishId: dish.roundDishId, choice })) });
  const after = await snapshot();
  if (!after.result) await api('waiting', { requestId: requestId('waiting'), roomId: made.roomId, round, poolVersion: after.poolVersion, expectedVersion: after.version }).catch(error => say(error.message));
  say(`host sent round ${round}`);
}

await until('player joined and is ready', s => others(s).length > 0 && others(s).every(member => member.ready));
if (mode === 'join') await sleep(8000);
const lobby = await snapshot();
await api('start', { requestId: requestId('start'), roomId: made.roomId, expectedVersion: lobby.version });
say('host started the room');

if (mode === 'join') {
  say('done: a started room cannot be cancelled and is left to expire');
} else {
  // Vote only after the app's ballot has arrived, so the 60-second wait starts from the app's send.
  const first = await until('the player\'s round-1 ballot arrived', s => s.round === 1 && s.submittedCount > 0, 600);
  await ballot(first, 1, 'OK');
  if (mode === 'round1') process.exit(0);
  const next = await until('round 2 or a result', s => Boolean(s.result) || /ROUND_2|WAITING_2/.test(s.state), 120);
  if (!next.result) {
    const second = await until('the player\'s round-2 ballot arrived', s => Boolean(s.result) || (s.round === 2 && s.submittedCount > 0));
    if (!second.result) await ballot(second, 2, 'KEEP');
  }
  const final = await until('result', s => Boolean(s.result), 120);
  say(`result ${final.result.status} in round ${final.result.round}`);
}
