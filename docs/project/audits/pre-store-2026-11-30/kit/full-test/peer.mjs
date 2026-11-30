// QA only: a second member for rooms on gcd-test (REST, same contract as the app).
// node .work/full-test/peer.mjs join <CODE> [ban1|ban2|guest:<name>]
// node .work/full-test/peer.mjs r1 <want|ok|noall|mix|firstok> | r2 <keep|removeall> | waiting | snap | leave
// node .work/full-test/peer.mjs host-create [mealSlot] | host-start | host-cancel | host-kick | invite-owner
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const creds = JSON.parse(readFileSync(new URL('qa/gcd-test/credentials.private.json', root)));
const accounts = JSON.parse(readFileSync(new URL('stacks/accounts.private.json', root)));
const stateFile = new URL('full-test/peer.private.json', root);
const base = creds.apiUrl.replace(/\/$/, '');
const CV = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const rid = p => `${p}-${randomUUID()}`;
const PREFS = { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false };
const headers = token => ({ apikey: creds.anonKey, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) });

async function login(who) {
  if (who.startsWith('guest:')) {
    const body = await (await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: headers(), body: JSON.stringify({ data: { display_name: who.slice(6) } }) })).json();
    return { token: body.access_token, userId: body.user.id, name: who.slice(6) };
  }
  const account = accounts[who];
  const body = await (await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: headers(), body: JSON.stringify({ email: account.email, password: account.password }) })).json();
  if (!body.access_token) throw new Error(`LOGIN_FAILED ${who}`);
  return { token: body.access_token, userId: body.user.id, name: account.displayName };
}
const call = async (me, fn, body) => {
  const response = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers: headers(me.token), body: JSON.stringify(body) });
  const value = await response.json();
  if (!response.ok || value?.ok === false) throw new Error(`${fn}: ${value?.error?.messageKey ?? value?.messageKey ?? response.status}`);
  return value?.ok === true && 'data' in value ? value.data : value;
};
const ds = (me, command, payload) => call(me, 'dish_session', { command, payload: { contractVersion: CV, ...payload } });

const [command, arg1, arg2] = process.argv.slice(2);
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile)) : {};
const save = () => writeFileSync(stateFile, JSON.stringify(state));
const summary = s => JSON.stringify({ state: s.state, round: s.round, members: s.members?.length, pool: s.pool?.length, ready: s.members?.map(m => `${m.displayName}:${m.ready ?? m.readyStatus ?? ''}/${m.submissionStatus ?? ''}`) });

if (command === 'join') {
  const me = await login(arg2 ?? 'ban1');
  await ds(me, 'previewJoin', { requestId: rid('pv'), code: arg1 });
  const joined = await ds(me, 'join', { requestId: rid('join'), code: arg1, displayName: me.name });
  await ds(me, 'setReady', { requestId: rid('ready'), roomId: joined.roomId, ready: true });
  state.member = { ...me, roomId: joined.roomId };
  save();
  console.log(`${me.name} joined and is ready`);
} else if (command === 'host-create') {
  const me = await login(arg2 ?? 'ban1');
  const room = await ds(me, 'create', { requestId: rid('c'), displayName: me.name, settings: { dishCount: 10, mealSlot: arg1 ?? 'lunch', desiredAt: null }, preferences: PREFS });
  state.member = { ...me, roomId: room.roomId, code: room.code };
  save();
  console.log(`code ${room.code}`);
} else {
  const me = state.member;
  const s = await ds(me, 'snapshot', { roomId: me.roomId });
  if (command === 'snap') console.log(summary(s));
  else if (command === 'r1') {
    const mode = arg1 ?? 'ok';
    const votes = s.pool.map((d, i) => ({ roundDishId: d.roundDishId, choice: mode === 'want' ? 'WANT' : mode === 'noall' ? 'NO' : mode === 'mix' ? (i < 4 ? 'OK' : 'NO') : mode === 'firstok' ? (i === 0 ? 'OK' : 'NO') : 'OK' }));
    await ds(me, 'submit', { requestId: rid('v1'), roomId: me.roomId, round: 1, poolVersion: s.poolVersion, expectedVersion: s.version, votes });
    const after = await ds(me, 'snapshot', { roomId: me.roomId });
    if (/^(ROUND_1|WAITING_1)/.test(after.state)) {
      try { await ds(me, 'waiting', { requestId: rid('w1'), roomId: me.roomId, round: 1, poolVersion: after.poolVersion, expectedVersion: after.version }); } catch (error) { console.log(`waiting: ${error.message}`); }
    }
    console.log('peer sent round 1', summary(await ds(me, 'snapshot', { roomId: me.roomId })));
  } else if (command === 'r2') {
    const cap = Math.max(1, Math.ceil(0.3 * s.pool.length));
    const votes = s.pool.map((d, i) => ({ roundDishId: d.roundDishId, choice: arg1 === 'removeall' && i < cap ? 'REMOVE' : 'KEEP' }));
    await ds(me, 'submit', { requestId: rid('v2'), roomId: me.roomId, round: 2, poolVersion: s.poolVersion, expectedVersion: s.version, votes });
    const after = await ds(me, 'snapshot', { roomId: me.roomId });
    if (/^(ROUND_2|WAITING_2)/.test(after.state)) {
      try { await ds(me, 'waiting', { requestId: rid('w2'), roomId: me.roomId, round: 2, poolVersion: after.poolVersion, expectedVersion: after.version }); } catch (error) { console.log(`waiting: ${error.message}`); }
    }
    console.log('peer sent round 2', summary(await ds(me, 'snapshot', { roomId: me.roomId })));
  } else if (command === 'leave') {
    await ds(me, 'leave', { requestId: rid('lv'), roomId: me.roomId, expectedVersion: s.version });
    console.log('peer left');
  } else if (command === 'host-start') {
    await ds(me, 'start', { requestId: rid('st'), roomId: me.roomId, expectedVersion: s.version });
    console.log('started');
  } else if (command === 'host-cancel') {
    await ds(me, 'cancel', { requestId: rid('cx'), roomId: me.roomId, expectedVersion: s.version });
    console.log('cancelled');
  } else if (command === 'host-kick') {
    const target = s.members.find(m => m.userId !== me.userId);
    await call(me, 'remove_room_member', { requestId: rid('kick'), room_ref: me.roomId, member_ref: target.userId, expected_version: s.version });
    console.log('kicked');
  } else if (command === 'invite-owner') {
    await call(me, 'invite_to_room', { requestId: rid('inv'), room_id: me.roomId, partner_id: accounts.chu.userId, expected_version: s.version });
    console.log('owner invited');
  } else console.log('unknown command');
}
