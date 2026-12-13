#!/usr/bin/env node
// GM-74: API checks for the three qa-local test cases that had never been run.
//   node scripts/gm74_api_check.mjs --qa-manifest .work/qa/<run-id>/manifest.json [--report <file>]
// Loopback GM-03 QA stack only. Creates disposable guests there. Never prints tokens, ballots, codes or passwords.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const option = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };

const manifest = JSON.parse(readFileSync(option('--qa-manifest') ?? '', 'utf8'));
assert.equal(manifest.format, 'gm03-qa-manifest-v1', 'not a GM-03 QA manifest');
const base = manifest.endpoint.baseUrl.replace(/\/$/, '');
assert.equal(new URL(base).hostname, '127.0.0.1', 'the QA API must be on loopback');
const status = spawnSync(process.execPath, [resolve(root, 'node_modules/supabase/dist/supabase.js'), 'status', '--output', 'json', '--workdir', manifest.workdir],
  { encoding: 'utf8', maxBuffer: 1 << 24 });
assert.equal(status.status, 0, 'supabase status failed for the QA run');
const env = JSON.parse(status.stdout);
const key = env.ANON_KEY || env.PUBLISHABLE_KEY;
const CV = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const preferences = { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false };
const rid = prefix => `${prefix}-${randomUUID()}`;
const headers = token => ({ apikey: key, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) });

async function post(path, token, body) {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: headers(token), body: JSON.stringify(body), signal: AbortSignal.timeout(35_000) });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

async function guest(name) {
  const { status: code, body } = await post('/auth/v1/signup', null, { data: { display_name: name } });
  assert.equal(code, 200, `guest signup failed (${code})`);
  const user = { name, token: body.access_token, refresh: body.refresh_token };
  user.raw = (fn, payload) => post(`/rest/v1/rpc/${fn}`, user.token, payload);
  user.rpc = async (fn, payload) => {
    const { status: http, body: value } = await user.raw(fn, payload);
    assert.ok(http < 300 && value?.ok !== false, `${fn} rejected: ${value?.error?.messageKey ?? value?.message ?? http}`);
    return value && typeof value === 'object' && 'data' in value && 'ok' in value ? value.data : value;
  };
  user.ds = (command, payload = {}) => user.rpc('dish_session', { command, payload: { contractVersion: CV, ...payload } });
  user.dsRaw = (command, payload = {}) => user.raw('dish_session', { command, payload: { contractVersion: CV, ...payload } });
  return user;
}

const snap = (user, roomId) => user.ds('snapshot', { roomId });
const createRoom = host => host.ds('create', { requestId: rid('create'), displayName: host.name, settings: { dishCount: 10, mealSlot: 'lunch', desiredAt: null }, preferences });
const join = (member, room) => member.ds('join', { requestId: rid('join'), code: room.code, displayName: member.name });
/** What the "Bỏ qua" button sends: the preferences the screen started with, unchanged. */
async function skipPreferences(member, roomId) {
  const own = await snap(member, roomId);
  await member.ds('updatePreferences', { requestId: rid('prefs'), roomId, expectedVersion: own.version, preferences: own.ownPreferences });
}
async function start(host, roomId) {
  const s = await snap(host, roomId);
  return host.dsRaw('start', { requestId: rid('start'), roomId, expectedVersion: s.version });
}
async function playToResult(users, roomId) {
  for (const user of users) {
    const s = await snap(user, roomId);
    await user.ds('submit', { requestId: rid('submit'), roomId, round: s.round, poolVersion: s.poolVersion, expectedVersion: s.version, votes: s.pool.map(d => ({ roundDishId: d.roundDishId, choice: 'WANT' })) });
  }
  for (const user of users) {
    const s = await snap(user, roomId);
    if (s.result) break;
    await user.ds('waiting', { requestId: rid('waiting'), roomId, round: s.round, poolVersion: s.poolVersion, expectedVersion: s.version });
  }
  assert.ok((await snap(users[0], roomId)).result, 'the room has no result');
}

const results = [];
async function check(cases, run) {
  try {
    const actual = await run();
    for (const id of cases) results.push({ case: id, status: 'Pass', actual });
    console.log('PASS', cases.join(' '));
  } catch (error) {
    for (const id of cases) results.push({ case: id, status: 'Fail', actual: String(error.message).slice(0, 300) });
    console.log('FAIL', cases.join(' '), String(error.message).slice(0, 300));
  }
}

await check(['TC-ENTRY-003'], async () => {
  const host = await guest('GM74 host'), member = await guest('GM74 member'), other = await guest('GM74 other');
  const room = await createRoom(host);
  await join(member, room);
  await skipPreferences(member, room.roomId);
  // A new session of the same account, as after reopening the app: nothing from the old one is reused.
  const renewed = await post('/auth/v1/token?grant_type=refresh_token', null, { refresh_token: member.refresh });
  assert.equal(renewed.status, 200, 'the session could not be renewed');
  member.token = renewed.body.access_token;
  const lobby = await member.ds('activeRoom');
  assert.equal(lobby?.roomId ?? lobby?.room?.roomId, room.roomId, 'the lobby is not offered to continue');
  const elsewhere = await other.ds('activeRoom');
  assert.ok(!(elsewhere?.roomId ?? elsewhere?.room?.roomId), 'another account was offered the room');
  assert.equal((await start(host, room.roomId)).body.ok, true, 'the room did not start');
  const voting = await member.ds('activeRoom');
  assert.equal(voting?.roomId ?? voting?.room?.roomId, room.roomId, 'the voting room is not offered to continue');
  await playToResult([host, member], room.roomId);
  const after = await member.ds('activeRoom');
  assert.ok(!(after?.roomId ?? after?.room?.roomId), 'a finished room is still offered');
  return 'after a renewed session the member is offered the lobby, then the voting room; a finished room and another account are not';
});

await check(['TC-HIS-008'], async () => {
  const names = async (viewer, roomId) => {
    const items = (await viewer.ds('history')).items.filter(item => item.roomId === roomId);
    assert.ok(items.length, 'the viewer has no history entry for the room');
    return items.flatMap(item => (item.participants ?? []).map(participant => participant.displayName));
  };
  const room_ = async (everyoneShares) => {
    const host = await guest('GM74 chu'), friend = await guest('GM74 dong y'), shy = await guest('GM74 khong dong y');
    for (const user of everyoneShares ? [host, friend, shy] : [host, friend]) await user.rpc('update_history_consent', { requestId: rid('consent'), scope: 'group', consent: true });
    const room = await createRoom(host);
    for (const user of [friend, shy]) { await join(user, room); await skipPreferences(user, room.roomId); }
    assert.equal((await start(host, room.roomId)).body.ok, true, 'the room did not start');
    await playToResult([host, friend, shy], room.roomId);
    return { seen: await names(host, room.roomId), shy: shy.name };
  };
  const all = await room_(true);
  assert.ok(all.seen.includes(all.shy), 'with everyone sharing, the third member should be listed');
  const some = await room_(false);
  assert.ok(!some.seen.includes(some.shy), 'a member who did not agree is listed');
  return `listed when all three agreed; not listed when one did not (${some.seen.length} name(s) shown in that room)`;
});

await check(['TC-PREF-008'], async () => {
  const host = await guest('GM74 host'), member = await guest('GM74 member');
  const room = await createRoom(host);
  await join(member, room);
  const before = await start(host, room.roomId);
  assert.equal(before.body.ok, false, 'the room started before the member chose or skipped');
  await skipPreferences(member, room.roomId);
  const after = await start(host, room.roomId);
  assert.equal(after.body.ok, true, `the room did not start after skipping: ${after.body.error?.messageKey}`);
  return `before skipping the start is refused (${before.body.error?.messageKey}); after "Bỏ qua" the member counts as ready and the room starts`;
});

const report = { run: 'gm74-api', stack: manifest.projectId, checkedAt: new Date().toISOString(), results };
const out = resolve(root, option('--report') ?? '.work/release/gm74-api-check.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2));
const failed = results.filter(r => r.status === 'Fail').length;
console.log(JSON.stringify({ result: failed ? 'FAIL' : 'PASS', cases: results.length, failed }));
process.exit(failed ? 1 : 0);
