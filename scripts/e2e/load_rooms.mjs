#!/usr/bin/env node
// Load test of the voting backend (GM-74): many full rooms vote at the same moment.
//
//   node scripts/e2e/load_rooms.mjs --qa-manifest .work/qa/<run-id>/manifest.json [--rooms 10] [--players 20]
//   node scripts/e2e/load_rooms.mjs --base-url <url> --publishable-key <key> --allow-remote --delete-guests --rooms 1 --players 8
//
// A third of the rooms agree in round 1, a third go to round 2, a third are closed early by the host.
// A request answered with 5xx is resent with the same requestId, as the app does, and counted.
// Checks: exactly one result per room, every member reads the same one, a resent ballot is not counted twice, a changed
// ballot is refused,
// nobody reads another member's votes, a member of another room is refused. On a local stack the database is also
// read to count ballots and results. Reports latency per command. Never prints tokens, ballots or keys.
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
const ROOMS = Number(option('--rooms') ?? 10);
const PLAYERS = Number(option('--players') ?? 20);
assert.ok(Number.isInteger(ROOMS) && ROOMS >= 1 && Number.isInteger(PLAYERS) && PLAYERS >= 2 && PLAYERS <= 20, 'rooms >= 1, players 2..20');

function target() {
  const baseOption = option('--base-url');
  if (baseOption) {
    const key = option('--publishable-key');
    assert.ok(key, '--publishable-key is required with --base-url');
    assert.ok(argv.includes('--allow-remote') && argv.includes('--delete-guests'), 'a remote project needs --allow-remote and --delete-guests');
    assert.ok(ROOMS * PLAYERS <= 20, 'keep a remote run within 20 guests (anonymous sign-up limit)');
    return { base: baseOption.replace(/\/$/, ''), key, label: new URL(baseOption).host, database: null };
  }
  const manifestPath = option('--qa-manifest') || process.env.GM03_QA_MANIFEST;
  assert.ok(manifestPath, 'pass --qa-manifest .work/qa/<run-id>/manifest.json (from npm run qa:start)');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.format, 'gm03-qa-manifest-v1', 'not a GM-03 QA manifest');
  const base = manifest.endpoint?.baseUrl;
  assert.equal(new URL(base).hostname, '127.0.0.1', 'the QA API must be on loopback');
  const status = spawnSync(process.execPath, [resolve(root, 'node_modules/supabase/dist/supabase.js'), 'status', '--output', 'json', '--workdir', manifest.workdir],
    { encoding: 'utf8', maxBuffer: 1 << 24 });
  assert.equal(status.status, 0, 'supabase status failed for the QA run');
  const parsed = JSON.parse(status.stdout);
  const key = parsed.ANON_KEY || parsed.PUBLISHABLE_KEY;
  assert.ok(key, 'QA status has no publishable key');
  return { base, key, label: manifest.projectId, database: `supabase_db_${manifest.projectId}` };
}

const { base, key, label, database } = target();
const timings = {};
const rejections = {};
const requestId = prefix => `${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}`;

async function post(path, token, body, extraHeaders = {}) {
  const response = await fetch(`${base}${path}`, {
    method: 'POST', signal: AbortSignal.timeout(60000),
    headers: { apikey: key, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...extraHeaders },
    body: JSON.stringify(body),
  });
  let json = {};
  try { json = await response.json(); } catch { /* keep empty */ }
  return { status: response.status, body: json };
}

/** One request. A 5xx answer (the server is too busy) is sent again unchanged, as the app's outbox does. */
async function call(user, command, args = {}, label_ = command) {
  for (let attempt = 1; ; attempt += 1) {
    const result = await once(user, command, args, label_);
    if (result.status < 500 || attempt === 12) return result;
    await new Promise(done => setTimeout(done, 500 * attempt));
  }
}

async function once(user, command, args, label_) {
  const started = performance.now();
  const result = await post('/rest/v1/rpc/dish_session', user.token, { command, payload: { contractVersion, ...args } });
  (timings[label_] ??= []).push(performance.now() - started);
  if (result.body.ok !== true) {
    const reason = `${command}:${result.body.error?.messageKey ?? `HTTP_${result.status}`}`;
    rejections[reason] = (rejections[reason] ?? 0) + 1;
  }
  return result;
}

async function api(user, command, args = {}, label_ = command) {
  const { status, body } = await call(user, command, args, label_);
  assert.equal(body.ok, true, `${command} rejected: ${body.error?.messageKey ?? status}`);
  return body.data;
}

const snapshot = (user, roomId) => api(user, 'snapshot', { roomId });
const versionArgs = (roomId, s) => ({ roomId, expectedVersion: s.version, round: s.round, poolVersion: s.poolVersion });

/** A write that lost a version race re-reads the room and tries again, as the app does. */
async function write(user, roomId, command, build, label_ = command) {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const s = await snapshot(user, roomId);
    const payload = { requestId: requestId(command), ...build(s) };
    const { status, body } = await call(user, command, payload, label_);
    if (body.ok === true) return { data: body.data, payload };
    assert.equal(body.error?.messageKey, 'VERSION_CONFLICT', `${command} rejected: ${body.error?.messageKey ?? status}`);
    await new Promise(done => setTimeout(done, 20 * attempt));
  }
  throw new Error(`${command} still conflicting after 30 attempts`);
}

let seed = 20261214;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

const created = [];
async function guest(name) {
  const { status, body } = await post('/auth/v1/signup', null, { data: { display_name: name } });
  assert.ok(status === 200 && body.access_token && body.user?.id, `guest signup failed (${status})`);
  const user = { id: body.user.id, token: body.access_token };
  created.push(user);
  return user;
}

async function deleteGuests() {
  if (!argv.includes('--delete-guests')) return;
  const left = created.splice(0);
  // Try every guest: one refusal (an open room) must not leave the others behind.
  const refused = [];
  for (const user of left) {
    const gone = await post('/functions/v1/delete-account', user.token, { requestId: randomUUID() });
    if (gone.status !== 200) refused.push(gone.status);
  }
  assert.equal(refused.length, 0, `delete-account refused ${refused.length} guests, http ${refused[0]}`);
  if (left.length) console.log('PASS guests deleted');
}
// A failed run must not leave anonymous users on a hosted project (those still in an open room are refused).
process.on('uncaughtException', error => {
  console.error(error);
  void deleteGuests().catch(cleanup => console.error(cleanup.message)).finally(() => process.exit(1));
});

const KINDS = ['agree', 'two-rounds', 'host-closes'];

async function setUpRoom(index) {
  const users = [];
  for (let i = 0; i < PLAYERS; i += 1) users.push(await guest(`Load ${index}-${i}`));
  const [host, ...members] = users;
  const made = await api(host, 'create', { requestId: requestId('create'), displayName: 'Load host', settings: { dishCount: 10, mealSlot: 'lunch', desiredAt: null }, preferences });
  for (const [i, member] of members.entries()) {
    await api(member, 'join', { requestId: requestId('join'), code: made.code, displayName: `Load ${i + 1}` });
    const own = await snapshot(member, made.roomId);
    await api(member, 'updatePreferences', { requestId: requestId('prefs'), roomId: made.roomId, expectedVersion: own.version, preferences: own.ownPreferences });
  }
  const lobby = await snapshot(host, made.roomId);
  assert.equal(lobby.members.length, PLAYERS, `room ${index}: everyone joined`);
  await api(host, 'start', { requestId: requestId('start'), roomId: made.roomId, expectedVersion: lobby.version });
  const kind = ROOMS === 1 ? 'two-rounds' : KINDS[index % KINDS.length];
  // Early close needs more than half of the members.
  const voters = kind === 'host-closes' ? users.slice(0, Math.floor(PLAYERS / 2) + 1) : users;
  return { index, kind, roomId: made.roomId, users, host, voters };
}

const roundOneChoice = (kind, dishIndex) => {
  if (kind === 'agree') return dishIndex === 0 ? 'WANT' : 'OK';
  // Dishes 0..5 are never refused, so something always survives round one.
  const choices = dishIndex < 6 ? ['WANT', 'OK'] : ['WANT', 'OK', 'NO'];
  return choices[Math.floor(random() * choices.length)];
};

async function vote(room, round) {
  return Promise.all(room.voters.map(user => write(user, room.roomId, 'submit', s => {
    assert.equal(s.round, round, `room ${room.index}: expected round ${round}`);
    // In round two only the last two candidates are ever removed, so the room still gets a winner.
    const removed = round === 2 ? s.pool.length - 1 - Math.floor(random() * 2) : -1;
    return { ...versionArgs(room.roomId, s), votes: s.pool.map((d, i) => ({ roundDishId: d.roundDishId, choice: round === 1 ? roundOneChoice(room.kind, i) : i === removed ? 'REMOVE' : 'KEEP' })) };
  }, `submit round ${round}`)));
}

async function close(room, round) {
  await Promise.all(room.voters.map(async user => {
    const s = await snapshot(user, room.roomId);
    // The room may already have moved on: the last ballot or waiting call closes it.
    if (s.round !== round || s.result) return;
    const { body } = await call(user, 'waiting', { ...versionArgs(room.roomId, s), requestId: requestId('waiting') });
    assert.ok(body.ok === true || ['VERSION_CONFLICT', 'INVALID_STATE', 'ROOM_NOT_ACTIVE'].includes(body.error?.messageKey), `waiting rejected: ${body.error?.messageKey}`);
  }));
  if (room.kind !== 'host-closes') return;
  const s = await snapshot(room.host, room.roomId);
  if (s.round !== round || s.result) return;
  await write(room.host, room.roomId, 'finalize', current => ({ roomId: room.roomId, expectedVersion: current.version }));
}

async function play(room) {
  const first = await vote(room, 1);
  // Resending the same request is answered again; a changed ballot from the same person is refused.
  const replay = await call(room.voters[0], 'submit', first[0].payload, 'resend');
  assert.equal(replay.body.ok, true, `room ${room.index}: resending the same request is acknowledged`);
  const [head, ...rest] = first[0].payload.votes;
  const changed = { ...first[0].payload, requestId: requestId('second'), votes: [{ ...head, choice: head.choice === 'WANT' ? 'OK' : 'WANT' }, ...rest] };
  const again = await call(room.voters[0], 'submit', changed, 'changed ballot');
  assert.equal(again.body.error?.messageKey, 'ALREADY_SUBMITTED', `room ${room.index}: a changed ballot is refused`);
  await close(room, 1);
  let state = await snapshot(room.host, room.roomId);
  if (!state.result && state.round === 2) {
    await vote(room, 2);
    await close(room, 2);
    state = await snapshot(room.host, room.roomId);
  }
  assert.ok(state.result, `room ${room.index}: has a result`);
  room.status = state.result.status;
  room.round = state.result.round;
}

/** Another member's choices must not appear anywhere in what a member reads. */
function assertNoForeignVotes(value, ownId, path) {
  if (!value || typeof value !== 'object') return;
  const owner = value.userId ?? value.user_id;
  if (owner && owner !== ownId) assert.ok(!('votes' in value) && !('choice' in value) && !('ballot' in value), `foreign votes at ${path}`);
  for (const [name, child] of Object.entries(value)) assertNoForeignVotes(child, ownId, `${path}.${name}`);
}

async function verify(room, stranger) {
  const results = await Promise.all(room.users.map(user => api(user, 'result', { roomId: room.roomId })));
  for (const other of results.slice(1)) assert.deepEqual(other, results[0], `room ${room.index}: everyone reads the same result`);
  const views = await Promise.all(room.users.map(user => snapshot(user, room.roomId)));
  views.forEach((view, i) => assertNoForeignVotes(view, room.users[i].id, `room ${room.index}`));
  if (!stranger) return;
  const refused = await call(stranger, 'result', { roomId: room.roomId }, 'stranger');
  assert.equal(refused.body.ok, false, `room ${room.index}: a stranger reads nothing`);
  assert.equal(refused.body.error?.messageKey, 'NOT_MEMBER');
}

const sql = query => {
  const run = spawnSync('docker', ['exec', database, 'psql', '-U', 'postgres', '-d', 'postgres', '-At', '-c', query], { encoding: 'utf8' });
  assert.equal(run.status, 0, 'database check failed');
  return run.stdout.trim();
};

const started = Date.now();
const rooms = [];
// Guests are created one after another so that set-up does not measure the sign-up service.
for (let index = 0; index < ROOMS; index += 1) rooms.push(await setUpRoom(index));
console.log(`PASS ${ROOMS} rooms of ${PLAYERS} set up and started`);

for (const name of Object.keys(timings)) delete timings[name];
for (const name of Object.keys(rejections)) delete rejections[name];
const burst = Date.now();
await Promise.all(rooms.map(play));
const burstSeconds = Math.round((Date.now() - burst) / 100) / 10;
console.log(`PASS every room reached one result in ${burstSeconds} s of concurrent voting`);

const percentile = (list, p) => Math.round(list.slice().sort((a, b) => a - b)[Math.min(list.length - 1, Math.ceil((p / 100) * list.length) - 1)]);
const latency = Object.fromEntries(Object.entries(timings).map(([name, list]) => [name, { calls: list.length, p50: percentile(list, 50), p95: percentile(list, 95), max: percentile(list, 100) }]));
const conflicts = { ...rejections };

for (const [i, room] of rooms.entries()) await verify(room, ROOMS > 1 ? rooms[(i + 1) % ROOMS].host : null);
console.log('PASS members read one shared result, no foreign votes, strangers refused');

let databaseCheck = 'not run (hosted project)';
if (database) {
  const ids = rooms.map(room => `'${room.roomId}'`).join(',');
  assert.ok(/^['0-9a-f,-]+$/.test(ids), 'unexpected room id');
  const duplicates = sql(`select count(*) from (select room_id,user_id,round from dish_v4_private.ballots where room_id in (${ids}) group by 1,2,3 having count(*)>1) d`);
  // New rooms keep their result in the canonical table; older policies keep it in the runtime table.
  const resultRows = sql(`select count(*)||','||count(distinct id) from (select room_ref_id id from gm06_canonical.results union all select room_id from dish_v4_private.results) r where id in (${ids})`);
  const ballots = Number(sql(`select count(*) from dish_v4_private.ballots where room_id in (${ids})`));
  assert.equal(duplicates, '0', 'duplicate ballots');
  assert.equal(resultRows, `${ROOMS},${ROOMS}`, 'exactly one result per room');
  const expected = rooms.reduce((sum, room) => sum + room.voters.length * room.round, 0);
  assert.equal(ballots, expected, 'one ballot per voter and round');
  databaseCheck = `${ballots} ballots, 0 duplicates, ${ROOMS} results`;
  console.log(`PASS database: ${databaseCheck}`);
}

await deleteGuests();

const report = {
  target: label, at: new Date().toISOString(), rooms: ROOMS, players: PLAYERS, contractVersion,
  outcomes: rooms.map(room => ({ kind: room.kind, status: room.status, round: room.round })),
  burstSeconds, totalSeconds: Math.round((Date.now() - started) / 1000), latencyMs: latency, rejectedDuringVoting: conflicts, databaseCheck, result: 'Pass',
};
const outDir = resolve(root, '.work/e2e');
mkdirSync(outDir, { recursive: true });
const file = resolve(outDir, `load-${Date.now()}.json`);
writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
console.table(latency);
console.log('rejected during voting:', conflicts);
console.log('report:', file);
