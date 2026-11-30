// QA only: two guests; only the host submits. The server must move the room on after the 60 s wait.
// node .work/stacks/timeout-check.mjs <runId>
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const runId = process.argv[2] ?? 'gcd-test';
const { apiUrl, anonKey } = JSON.parse(readFileSync(new URL(`../qa/${runId}/credentials.private.json`, import.meta.url)));
if (!/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(apiUrl)) throw new Error('LOOPBACK_ONLY');
const base = apiUrl.replace(/\/$/, '');
const CV = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const rid = p => `${p}-${randomUUID()}`;
const PREFS = { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false };

async function guest(name) {
  const body = await (await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: { apikey: anonKey, 'content-type': 'application/json' }, body: JSON.stringify({ data: { display_name: name } }) })).json();
  const ds = async (command, payload) => {
    const response = await fetch(`${base}/rest/v1/rpc/dish_session`, { method: 'POST', headers: { apikey: anonKey, authorization: `Bearer ${body.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ command, payload: { contractVersion: CV, ...payload } }) });
    const value = await response.json();
    if (!value.ok) throw new Error(`${command}: ${value.error?.messageKey ?? response.status}`);
    return value.data;
  };
  return { name, ds };
}

const host = await guest('Kiem tra gio');
const member = await guest('Nguoi cham');
const room = await host.ds('create', { requestId: rid('c'), displayName: host.name, settings: { dishCount: 10, mealSlot: 'lunch', desiredAt: null }, preferences: PREFS });
await member.ds('previewJoin', { requestId: rid('p'), code: room.code });
await member.ds('join', { requestId: rid('j'), code: room.code, displayName: member.name });
await member.ds('setReady', { requestId: rid('r'), roomId: room.roomId, ready: true });
let s = await host.ds('snapshot', { roomId: room.roomId });
await host.ds('start', { requestId: rid('s'), roomId: room.roomId, expectedVersion: s.version });
s = await host.ds('snapshot', { roomId: room.roomId });
const art = s.pool.filter(d => d.artwork?.uri).length;
await host.ds('submit', { requestId: rid('v'), roomId: room.roomId, round: 1, poolVersion: s.poolVersion, expectedVersion: s.version, votes: s.pool.map(d => ({ roundDishId: d.roundDishId, choice: 'OK' })) });
s = await host.ds('snapshot', { roomId: room.roomId });
await host.ds('waiting', { requestId: rid('w'), roomId: room.roomId, round: 1, poolVersion: s.poolVersion, expectedVersion: s.version });
const started = Date.now();
let state = 'ROUND_1';
while (Date.now() - started < 90_000) {
  await new Promise(r => setTimeout(r, 3000));
  s = await host.ds('snapshot', { roomId: room.roomId });
  if (!/^(ROUND_1|WAITING)/.test(s.state)) break;
  state = s.state;
}
const seconds = Math.round((Date.now() - started) / 1000);
console.log(JSON.stringify({ runId, dishes: 10, withArtwork: art, moved: s.state !== state, from: state, to: s.state, round: s.round, secondsAfterWaiting: seconds }));
process.exit(s.state === 'ROUND_2' && seconds >= 55 ? 0 : 1);
