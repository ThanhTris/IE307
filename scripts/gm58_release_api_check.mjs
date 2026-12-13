#!/usr/bin/env node
// GM-58: release-schema API checks for the qa-local test cases that no other runner asserts.
//   node scripts/gm58_release_api_check.mjs --qa-manifest .work/qa/<run-id>/manifest.json [--report <file>]
// Loopback GM-03 QA stack only. Creates disposable guests and e-mail accounts there and deletes its rows'
// owners nowhere else. Never prints tokens, ballots, codes or passwords.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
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
const mailUrl = env.INBUCKET_URL || env.MAILPIT_URL;
const container = `supabase_db_${manifest.projectId}`;
const CV = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const preferences = { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false };

const rid = prefix => `${prefix}-${randomUUID()}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const headers = token => ({ apikey: key, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) });
const json = async r => r.json().catch(() => ({}));

function sql(text) {
  const run = spawnSync('docker', ['exec', '-i', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', text], { encoding: 'utf8' });
  assert.equal(run.status, 0, `QA SQL failed: ${run.stderr?.slice(0, 200)}`);
  return run.stdout.trim();
}

async function guest(name) {
  const response = await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: headers(), body: JSON.stringify({ data: { display_name: name } }) });
  const body = await json(response);
  assert.equal(response.status, 200, `guest signup failed (${response.status})`);
  return client(body.access_token, body.user.id, name);
}

async function mailCode(email, since) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const list = (await json(await fetch(`${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`))).messages ?? [];
    const fresh = list.filter(m => Date.parse(m.Created) >= since);
    if (fresh.length) {
      const message = await json(await fetch(`${mailUrl}/api/v1/message/${fresh[0].ID}`));
      const code = `${message.Text ?? ''} ${message.HTML ?? ''}`.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await sleep(500);
  }
  throw new Error('MAIL_CODE_NOT_FOUND');
}

function client(token, userId, name) {
  const user = { token, userId, name };
  user.raw = async (fn, body = {}) => {
    const response = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers: headers(user.token), body: JSON.stringify(body), signal: AbortSignal.timeout(35_000) });
    return { status: response.status, body: await json(response) };
  };
  user.rpc = async (fn, body) => {
    const { status: code, body: value } = await user.raw(fn, body);
    assert.ok(code < 300 && value?.ok !== false, `${fn} rejected: ${value?.error?.messageKey ?? value?.message ?? code}`);
    return value && typeof value === 'object' && 'data' in value && 'ok' in value ? value.data : value;
  };
  user.ds = (command, payload = {}) => user.rpc('dish_session', { command, payload: { contractVersion: CV, ...payload } });
  user.dsRaw = (command, payload = {}) => user.raw('dish_session', { command, payload: { contractVersion: CV, ...payload } });
  return user;
}

/** The request must be refused; returns the server's error key. */
async function refused(promise) {
  const { status: code, body } = await promise;
  assert.ok(code >= 400 || body?.ok === false, 'the server accepted a request it must refuse');
  return `${code} ${body?.error?.messageKey ?? body?.message ?? ''}`.trim();
}

const snap = (user, roomId) => user.ds('snapshot', { roomId });
const createRoom = async (host, mealSlot = 'lunch', dishCount = 10) =>
  host.ds('create', { requestId: rid('create'), displayName: host.name, settings: { dishCount, mealSlot, desiredAt: null }, preferences });
async function joinReady(member, room) {
  await member.ds('join', { requestId: rid('join'), code: room.code, displayName: member.name });
  const own = await snap(member, room.roomId);
  await member.ds('updatePreferences', { requestId: rid('prefs'), roomId: room.roomId, expectedVersion: own.version, preferences: own.ownPreferences });
}
async function start(host, roomId) {
  const s = await snap(host, roomId);
  await host.ds('start', { requestId: rid('start'), roomId, expectedVersion: s.version });
}
const ballotArgs = (roomId, s) => ({ roomId, expectedVersion: s.version, round: s.round, poolVersion: s.poolVersion });
async function vote(user, roomId, choose) {
  const s = await snap(user, roomId);
  await user.ds('submit', { ...ballotArgs(roomId, s), requestId: rid('submit'), votes: s.pool.map((d, i) => ({ roundDishId: d.roundDishId, choice: choose(d, i) })) });
}
async function wait(user, roomId) {
  const s = await snap(user, roomId);
  if (!s.result && /^(ROUND|WAITING)/.test(s.state)) await user.dsRaw('waiting', { ...ballotArgs(roomId, s), requestId: rid('waiting') });
}

/** Subscribes like the app does and collects the room's version signals. */
async function listen(user, roomId) {
  const socket = new WebSocket(`${base.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${key}&vsn=1.0.0`);
  const events = [];
  await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('Realtime join timeout')), 10_000);
    socket.onopen = () => socket.send(JSON.stringify({ topic: `realtime:room-${roomId}`, event: 'phx_join', ref: '1', join_ref: '1', payload: {
      config: { broadcast: { self: false }, presence: { key: '' }, private: false,
        postgres_changes: ['INSERT', 'UPDATE'].map(event => ({ event, schema: 'public', table: 'room_version_signals', filter: `room_id=eq.${roomId}` })) },
      access_token: user.token } }));
    socket.onmessage = e => {
      const message = JSON.parse(String(e.data));
      if (message.event === 'system' && message.payload?.status === 'ok') { clearTimeout(timer); done(); }
      if (message.event === 'postgres_changes') events.push(message.payload.data.record);
    };
    socket.onerror = () => fail(new Error('Realtime socket error'));
  });
  await sleep(1500); // the server starts reading the change stream shortly after it says ok
  return { events, close: () => socket.close() };
}

const results = [];
async function check(cases, body) {
  try {
    const actual = await body();
    for (const id of cases) results.push({ case: id, status: 'Pass', actual });
    console.log('PASS', cases.join(' '), '-', actual);
  } catch (error) {
    for (const id of cases) results.push({ case: id, status: 'Fail', actual: String(error.message).slice(0, 300) });
    console.log('FAIL', cases.join(' '), '-', String(error.message).slice(0, 300));
  }
}

await check(['TC-ROOM-001'], async () => {
  const host = await guest('GM58 host');
  const room = await createRoom(host);
  assert.match(room.code, /^[A-Z2-9]{6}$/);
  const s = await snap(host, room.roomId);
  assert.equal(new Set(s.pool.map(d => d.dishId)).size, 10, 'the pool is not ten different dishes');
  return 'lunch room with 10 different dishes and a six-character code, created without any location';
});

await check(['TC-ROOM-014'], async () => {
  const host = await guest('GM58 solo');
  const room = await createRoom(host);
  const s = await snap(host, room.roomId);
  const error = await refused(host.dsRaw('start', { requestId: rid('start'), roomId: room.roomId, expectedVersion: s.version }));
  assert.match(error, /NOT_ENOUGH_MEMBERS/);
  assert.equal((await snap(host, room.roomId)).state, 'LOBBY');
  return `host alone: ${error}; room stays LOBBY`;
});

await check(['TC-ROOM-005'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member');
  const room = await createRoom(host);
  await member.ds('previewJoin', { requestId: rid('preview'), code: room.code });
  assert.equal((await snap(host, room.roomId)).memberCount, 1, 'preview changed the member count');
  await member.ds('join', { requestId: rid('join'), code: room.code, displayName: member.name });
  await member.dsRaw('join', { requestId: rid('join'), code: room.code, displayName: member.name });
  assert.equal((await snap(host, room.roomId)).memberCount, 2, 'a second join counted the member twice');
  return 'preview left the count at 1; join made it 2; joining again kept 2';
});

await check(['TC-ROOM-007'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member'), late = await guest('GM58 late');
  const started = await createRoom(host);
  await joinReady(member, started);
  await start(host, started.roomId);
  const preview = (await late.dsRaw('previewJoin', { requestId: rid('preview'), code: started.code })).body;
  assert.ok(preview.ok === false || preview.data.joinable === false, 'a started room is offered as joinable');
  const startedPreview = preview.data ? `joinable=false ${preview.data.reasonCode ?? ''}`.trim() : preview.error.messageKey;
  const startedJoin = await refused(late.dsRaw('join', { requestId: rid('join'), code: started.code, displayName: late.name }));
  assert.equal((await snap(host, started.roomId)).memberCount, 2);
  const expired = await createRoom(await guest('GM58 host2'));
  sql(`set session_replication_role=replica; update public.rooms set created_at=clock_timestamp()-interval '2 days', expires_at=clock_timestamp()-interval '1 minute' where id::text='${expired.roomId}'`);
  const expiredJoin = await refused(late.dsRaw('join', { requestId: rid('join'), code: expired.code, displayName: late.name }));
  assert.match(expiredJoin, /EXPIRED|NOT_FOUND/);
  assert.notEqual(expiredJoin, startedJoin, 'expired and started rooms report the same error');
  return `started: preview ${startedPreview}, join ${startedJoin}; expired: ${expiredJoin}; full is asserted by gm_v4_http_check (409 ROOM_FULL)`;
});

await check(['TC-ROOM-017'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member'), stranger = await guest('GM58 stranger');
  const room = await createRoom(host);
  await joinReady(member, room);
  await start(host, room.roomId);
  await member.ds('join', { requestId: rid('rejoin'), code: room.code, displayName: member.name });
  const s = await snap(member, room.roomId);
  assert.equal(s.state, 'ROUND_1');
  const error = await refused(stranger.dsRaw('join', { requestId: rid('join'), code: room.code, displayName: stranger.name }));
  return `member rejoined and reads ROUND_1; a newcomer is refused: ${error}`;
});

await check(['TC-ROOM-021'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member');
  const room = await createRoom(host);
  await joinReady(member, room);
  const s = await snap(host, room.roomId);
  await host.ds('cancel', { requestId: rid('cancel'), roomId: room.roomId, expectedVersion: s.version });
  const seen = await member.dsRaw('snapshot', { roomId: room.roomId });
  const state = seen.body?.data?.state ?? seen.body?.error?.messageKey;
  assert.match(String(state), /CANCEL|CLOSED/);
  return `after the host cancels, the member reads ${state}`;
});

await check(['TC-ROOM-012', 'TC-SEC-002', 'TC-RT-001', 'TC-RT-002'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member'), other = await guest('GM58 other'), outsider = await guest('GM58 outsider');
  const room = await createRoom(host);
  await joinReady(member, room);
  const inside = await listen(member, room.roomId), outside = await listen(outsider, room.roomId);
  await joinReady(other, room);
  await sleep(2500);
  assert.ok(inside.events.length > 0, 'the member received no signal when someone joined');
  for (const record of inside.events) assert.deepEqual(Object.keys(record).sort(), ['room_id', 'version']);
  assert.equal(outside.events.length, 0, 'an outsider received a room signal');
  const s = await snap(host, room.roomId);
  const target = s.members.find(m => m.userId === member.userId);
  await host.rpc('remove_room_member', { requestId: rid('remove'), room_ref: room.roomId, member_ref: target.memberId ?? target.userId, expected_version: s.version });
  await sleep(2500);
  const before = inside.events.length;
  const error = await refused(member.dsRaw('snapshot', { roomId: room.roomId }));
  const now = await snap(host, room.roomId);
  await host.ds('updateSettings', { requestId: rid('settings'), roomId: room.roomId, expectedVersion: now.version, settings: now.settings });
  await sleep(2500);
  assert.equal(inside.events.length, before, 'the removed member still receives signals');
  inside.close(); outside.close();
  return `member got {room_id, version} signals, outsider none; after removal: ${error} and no further signal`;
});

await check(['TC-PREF-002', 'TC-PREF-009'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member'), outsider = await guest('GM58 outsider');
  const room = await createRoom(host);
  await joinReady(member, room);
  for (const user of [host, member]) {
    const s = await snap(user, room.roomId);
    assert.ok(s.ownPreferences, 'no own preferences');
    for (const m of s.members) assert.equal(Object.keys(m).filter(k => /pref|flavor|temperature|cuisine|categor|avoid/i.test(k)).length, 0, 'a member row carries preferences');
  }
  const error = await refused(outsider.dsRaw('snapshot', { roomId: room.roomId }));
  return `each member reads only ownPreferences; member rows carry none; outsider: ${error}`;
});

await check(['TC-VOTE2-005'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member');
  const room = await createRoom(host);
  await joinReady(member, room);
  await start(host, room.roomId);
  await vote(host, room.roomId, (_, i) => (i === 0 ? 'WANT' : 'OK'));
  await vote(member, room.roomId, (_, i) => (i === 1 ? 'WANT' : 'OK'));
  await wait(host, room.roomId);
  await wait(member, room.roomId);
  let s = await snap(host, room.roomId);
  for (let i = 0; i < 10 && s.round !== 2; i += 1) { await sleep(1000); s = await snap(host, room.roomId); }
  assert.equal(s.round, 2, `no second round, state ${s.state}`);
  const removed = s.pool[0].dishId;
  await vote(host, room.roomId, d => (d.dishId === removed ? 'REMOVE' : 'KEEP'));
  s = await snap(host, room.roomId);
  await host.ds('waiting', { ...ballotArgs(room.roomId, s), requestId: rid('waiting') });
  sql(`update dish_v4_private.sessions set waiting_started_at=clock_timestamp()-interval '61 seconds' where room_id='${room.roomId}'`);
  for (let i = 0; i < 20; i += 1) { await sleep(1000); s = await snap(host, room.roomId); if (s.result) break; }
  assert.equal(s.result?.status, 'DECIDED', 'the round was not closed after 60 s');
  assert.ok(!s.result.topDishes.some(d => d.dishId === removed), 'the removed dish is still in the result');
  const podium = JSON.stringify(s.result.topDishes);
  for (const reader of [host, member, host]) assert.equal(JSON.stringify((await snap(reader, room.roomId)).result.topDishes), podium, 'the result changed between reads');
  const mine = await member.dsRaw('snapshot', { roomId: room.roomId });
  assert.doesNotMatch(JSON.stringify(mine.body.data?.ownBallot ?? mine.body.data?.ownVotes ?? {}), /KEEP/, 'KEEP was written for the member');
  return 'round 2 closed on the timer with only the host ballot; the removed dish left the result; the silent member has no KEEP';
});

const social = async name => {
  const user = await guest(name);
  const identity = await user.rpc('get_my_social_identity');
  user.code = identity.friendCode ?? identity.friend_code;
  return user;
};
const friends = async user => (await user.rpc('list_friends')).map(f => f.userId ?? f.friend_id ?? f.partnerId ?? f.partner_id);
const inbox = async user => user.rpc('list_partner_inbox', { cursor: null });
const invite = async (from, to) => {
  const found = await from.rpc('find_partner_by_code', { friend_code: to.code });
  await from.rpc('invite_partner', { requestId: rid('invite'), friend_code: to.code, partner_id: found.partnerId ?? found.partner_id ?? found.userId });
  const item = (await inbox(to)).find(i => i.type === 'friend_invite');
  assert.ok(item, 'the invitation is not in the inbox');
  return item.metadata.invitationId;
};
const befriend = async (a, b) => b.rpc('accept_partner', { requestId: rid('accept'), invitation_id: await invite(a, b) });

await check(['TC-SOC-001'], async () => {
  const a = await social('GM58 A'), b = await social('GM58 B');
  const id = await invite(a, b);
  assert.equal((await friends(a)).length + (await friends(b)).length, 0, 'friends before accepting');
  await b.rpc('accept_partner', { requestId: rid('accept'), invitation_id: id });
  assert.equal((await friends(a)).length, 1);
  assert.equal((await friends(b)).length, 1);
  return 'not friends before accept; both list each other after';
});

await check(['TC-SOC-002'], async () => {
  const a = await social('GM58 A'), b = await social('GM58 B');
  await b.rpc('reject_partner', { requestId: rid('reject'), invitation_id: await invite(a, b) });
  assert.ok(!(await inbox(b)).some(i => i.type === 'friend_invite'), 'the rejected invitation is still listed');
  assert.equal((await friends(a)).length, 0);
  await befriend(a, b);
  await a.rpc('unfriend', { requestId: rid('unfriend'), partner_id: b.userId });
  assert.equal((await friends(a)).length, 0);
  assert.equal((await friends(b)).length, 0);
  return 'rejected invitation is gone; unfriend removes the pair on both sides';
});

await check(['TC-SOC-005', 'TC-SOC-006'], async () => {
  const host = await social('GM58 host'), pal = await social('GM58 pal'), late = await social('GM58 late');
  await befriend(host, pal);
  await befriend(host, late);
  const room = await createRoom(host);
  const send = async to => {
    const s = await snap(host, room.roomId);
    await host.rpc('invite_to_room', { requestId: rid('room-invite'), room_id: room.roomId, partner_id: to.userId, expected_version: s.version });
    return (await inbox(to)).find(i => i.type === 'room_invite').metadata.invitationId;
  };
  const first = await send(pal), second = await send(late);
  assert.equal((await snap(host, room.roomId)).memberCount, 1, 'an invitation alone joined the room');
  await pal.rpc('accept_room_invite', { requestId: rid('accept'), invitation_id: first, display_name: pal.name });
  assert.equal((await snap(host, room.roomId)).memberCount, 2);
  const again = await refused(pal.raw('accept_room_invite', { requestId: rid('accept'), invitation_id: first, display_name: pal.name }));
  assert.equal((await snap(host, room.roomId)).memberCount, 2, 'the second accept duplicated the member');
  const s = await snap(pal, room.roomId);
  await pal.ds('updatePreferences', { requestId: rid('prefs'), roomId: room.roomId, expectedVersion: s.version, preferences: s.ownPreferences });
  await start(host, room.roomId);
  const started = await refused(late.raw('accept_room_invite', { requestId: rid('accept'), invitation_id: second, display_name: late.name }));
  assert.equal((await snap(host, room.roomId)).memberCount, 2);
  return `invite alone does not join; accept joins once; accepting again: ${again}; accepting after start: ${started}`;
});

await check(['TC-SOC-007'], async () => {
  const a = await social('GM58 A'), b = await social('GM58 B'), target = await social('GM58 target');
  await invite(a, target);
  await invite(b, target);
  const rows = await inbox(target);
  assert.equal(rows.length, 2);
  await target.rpc('mark_partner_inbox_item_read', { requestId: rid('read'), event_ref: rows[0].eventId });
  const after = await inbox(target);
  const unread = after.filter(i => !i.read);
  assert.equal(unread.length, 1, 'marking one row changed the others');
  return 'two rows; marking one read leaves the other unread';
});

await check(['TC-HIS-004'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member');
  const consentScope = async (user, scope) => user.rpc('update_history_consent', { requestId: rid('consent'), scope, consent: true });
  for (const user of [host, member]) await consentScope(user, 'group');
  const room = await createRoom(host);
  await joinReady(member, room);
  await start(host, room.roomId);
  for (const user of [host, member]) await vote(user, room.roomId, () => 'WANT');
  for (const user of [host, member]) await wait(user, room.roomId);
  const items = async (user, scope) => (await user.ds('history')).items.filter(i => i.roomId === room.roomId && i.scope === scope);
  const mine = await items(member, 'group');
  assert.ok(mine.length, 'no group entry');
  await member.ds('deleteHistory', { requestId: rid('delete'), historyId: mine[0].historyId });
  assert.equal((await items(member, 'group')).length, 0, 'still listed for the deleter');
  assert.ok((await items(host, 'group')).length, 'the other member lost the group entry');
  return 'deleted entry is gone for the deleter on re-read; the other member still sees the group entry';
});

await check(['TC-AUTH-010'], async () => {
  const user = await guest('GM58 link');
  const room = await createRoom(user);
  const email = `gm58.${randomBytes(6).toString('hex')}@qa.test`;
  const since = Date.now() - 1000;
  const update = await fetch(`${base}/auth/v1/user`, { method: 'PUT', headers: headers(user.token), body: JSON.stringify({ email }) });
  assert.equal(update.status, 200, `email change http ${update.status}`);
  const wrong = await fetch(`${base}/auth/v1/verify`, { method: 'POST', headers: headers(), body: JSON.stringify({ type: 'email_change', email, token: '000000' }) });
  assert.ok(wrong.status >= 400, 'a wrong code was accepted');
  assert.equal((await snap(user, room.roomId)).state, 'LOBBY', 'the guest session was lost after a wrong code');
  const code = await mailCode(email, since);
  const session = await json(await fetch(`${base}/auth/v1/verify`, { method: 'POST', headers: headers(), body: JSON.stringify({ type: 'email_change', email, token: code }) }));
  assert.ok(session.access_token, 'verification returned no session');
  assert.equal(session.user.id, user.userId, 'the user id changed');
  user.token = session.access_token;
  const after = await snap(user, room.roomId);
  assert.ok(after.ownPreferences && after.memberCount === 1);
  return 'wrong code keeps the guest session; after the right code the UUID, room and preferences are unchanged';
});

await check(['TC-VOTE1-013', 'TC-VOTE1-020'], async () => {
  const host = await guest('GM58 host'), one = await guest('GM58 one'), two = await guest('GM58 two');
  const room = await createRoom(host);
  await joinReady(one, room);
  await joinReady(two, room);
  await start(host, room.roomId);
  await vote(one, room.roomId, () => 'NO');
  await wait(one, room.roomId);
  const first = await snap(one, room.roomId);
  assert.equal(Date.parse(first.deadline) - Date.parse(first.waitingStartedAt), 60_000);
  await sleep(1500);
  await vote(host, room.roomId, () => 'OK');
  await wait(host, room.roomId);
  const second = await snap(host, room.roomId);
  assert.equal(second.waitingStartedAt, first.waitingStartedAt, 'the second player moved the clock');
  for (const seen of [second, await snap(two, room.roomId)]) assert.doesNotMatch(JSON.stringify(seen), /"NO"/, 'another player\'s choices are visible while waiting');
  return 'deadline = first ACK + 60 s, the second player does not move it; host and third player see no NO choice of the first';
});

await check(['TC-HIS-003'], async () => {
  const host = await guest('GM58 host'), member = await guest('GM58 member');
  for (const user of [host, member]) for (const scope of ['personal', 'group']) await user.rpc('update_history_consent', { requestId: rid('consent'), scope, consent: false });
  const room = await createRoom(host);
  await joinReady(member, room);
  await start(host, room.roomId);
  for (const user of [host, member]) await vote(user, room.roomId, () => 'WANT');
  for (const user of [host, member]) await wait(user, room.roomId);
  assert.equal((await snap(host, room.roomId)).result?.status, 'DECIDED');
  for (const user of [host, member]) assert.equal((await user.ds('history')).items.filter(i => i.roomId === room.roomId).length, 0, 'history was written');
  return 'both switched history off; the decided room appears in neither player\'s history';
});

await check(['TC-SOC-008'], async () => {
  const a = await social('GM58 A'), b = await social('GM58 B');
  const socket = new WebSocket(`${base.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${key}&vsn=1.0.0`);
  const rows = [];
  await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('Realtime join timeout')), 10_000);
    socket.onopen = () => socket.send(JSON.stringify({ topic: `realtime:inbox:${b.userId}`, event: 'phx_join', ref: '1', join_ref: '1', payload: {
      config: { broadcast: { self: false }, presence: { key: '' }, private: false,
        postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'inbox', filter: `owner_user_id=eq.${b.userId}` }] }, access_token: b.token } }));
    socket.onmessage = e => {
      const message = JSON.parse(String(e.data));
      if (message.event === 'system' && message.payload?.status === 'ok') { clearTimeout(timer); done(); }
      if (message.event === 'postgres_changes') rows.push(message.payload.data.record);
    };
    socket.onerror = () => fail(new Error('Realtime socket error'));
  });
  await sleep(1500);
  await invite(a, b);
  await sleep(2500);
  socket.close();
  assert.equal(rows.length, 1, `expected one pushed row, got ${rows.length}`);
  return 'the new inbox row is pushed to its owner over Realtime, without reading on a timer';
});

await check(['TC-PREF-003', 'TC-PREF-004'], async () => {
  const cards = `'[{"dishId":"a","mealSlots":["lunch"],"cuisineIds":[],"categoryIds":[]},{"dishId":"b","mealSlots":["lunch"],"cuisineIds":[],"categoryIds":["fam"]},{"dishId":"c","mealSlots":["lunch"],"cuisineIds":[],"categoryIds":["other"]}]'::jsonb`;
  const prefs = `'[{"categoryIds":["fam"]}]'::jsonb`;
  const draw = n => sql(`select string_agg(d->>'dishId', ',' order by d->>'dishId') from jsonb_array_elements(dish_v4_private.ranked_pool(${cards}, ${n}, 'lunch', 'seed', ${prefs})) d`);
  assert.equal(draw(1), 'b', 'the matching dish is not drawn first');
  assert.equal(draw(3), 'a,b,c', 'a dish without a matching label was left out');
  return 'ranked_pool draws the matching dish first and still draws the unlabelled and non-matching ones';
});

await check(['TC-PREF-006'], async () => {
  const cards = `'[{"dishId":"a","mealSlots":["lunch"]},{"dishId":"b","mealSlots":["lunch"]},{"dishId":"c","mealSlots":["lunch"]}]'::jsonb`;
  const draw = n => sql(`begin; set local dish_v4.avoid_dishes='b'; select string_agg(d->>'dishId', ',' order by d->>'dishId') from jsonb_array_elements(dish_v4_private.ranked_pool(${cards}, ${n}, 'lunch', 'seed', '[]'::jsonb)) d; commit;`).split('\n').find(line => /^[abc](,[abc])*$/.test(line));
  assert.equal(draw(2), 'a,c', 'the recent dish was drawn while others remained');
  assert.equal(draw(3), 'a,b,c', 'the recent dish was not used when dishes ran short');
  return 'a recent dish is drawn last, and still used when the pool would run short';
});

const report = { run: 'gm58-release-api', stack: manifest.projectId, checkedAt: new Date().toISOString(), results };
const out = resolve(root, option('--report') ?? '.work/release/gm58-api-check.json');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2));
const failed = results.filter(r => r.status === 'Fail').length;
console.log(JSON.stringify({ result: failed ? 'FAIL' : 'PASS', cases: results.length, failed }));
process.exit(failed ? 1 : 0);
