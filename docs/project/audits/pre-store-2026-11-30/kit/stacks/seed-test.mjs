// QA only: prepare reusable test data in the gcd-test stack (accounts, friends, invites, history, a report).
// node .work/stacks/seed-test.mjs [runId]   Passwords go to .work/stacks/accounts.private.json and are never printed.
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const runId = process.argv[2] ?? 'gcd-test';
const creds = JSON.parse(readFileSync(new URL(`../qa/${runId}/credentials.private.json`, import.meta.url)));
const { apiUrl, anonKey } = creds;
const { ports } = JSON.parse(readFileSync(new URL(`../qa/${runId}/state.json`, import.meta.url)));
const mailUrl = `http://127.0.0.1:${ports.mail}`;
if (!/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(apiUrl)) throw new Error('LOOPBACK_ONLY');
const base = apiUrl.replace(/\/$/, '');
const accountsFile = new URL('./accounts.private.json', import.meta.url);
const CV = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const rid = prefix => `${prefix}-${randomUUID()}`;
const json = async response => response.json().catch(() => ({}));
const headers = token => ({ apikey: anonKey, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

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

async function emailAccount(key, email, displayName) {
  const saved = existsSync(accountsFile) ? JSON.parse(readFileSync(accountsFile, 'utf8')) : {};
  const password = saved[key]?.password ?? `Qa-${randomBytes(9).toString('base64url')}1`;
  let session = await json(await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: headers(), body: JSON.stringify({ email, password }) }));
  if (!session.access_token) {
    const since = Date.now() - 1000;
    await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: headers(), body: JSON.stringify({ email, password, data: { display_name: displayName } }) });
    const code = await mailCode(email, since);
    session = await json(await fetch(`${base}/auth/v1/verify`, { method: 'POST', headers: headers(), body: JSON.stringify({ type: 'signup', email, token: code }) }));
  }
  if (!session.access_token) throw new Error(`ACCOUNT_FAILED ${key}`);
  saved[key] = { email, password, displayName, userId: session.user.id };
  writeFileSync(accountsFile, JSON.stringify(saved, null, 2));
  return client(session.access_token, session.user.id, displayName);
}

function client(token, userId, name) {
  const rpc = async (fn, body) => {
    const response = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers: headers(token), body: JSON.stringify(body) });
    const value = await json(response);
    if (!response.ok || value?.ok === false) throw new Error(`${fn}: ${value?.error?.messageKey ?? value?.messageKey ?? response.status}`);
    return value?.ok === true && 'data' in value ? value.data : value;
  };
  const ds = (command, payload) => rpc('dish_session', { command, payload: { contractVersion: CV, ...payload } });
  return { token, userId, name, rpc, ds };
}

async function befriend(from, to) {
  const code = (await to.rpc('get_my_social_identity', {})).friendCode;
  try {
    await from.rpc('invite_partner', { requestId: rid('fp'), friend_code: code, partner_id: null });
  } catch (error) {
    if (!/NOT_PARTNER|ALREADY/.test(error.message)) throw error;
  }
  return code;
}

async function accept(user) {
  const inbox = await user.rpc('list_partner_inbox', { cursor: null });
  const items = Array.isArray(inbox) ? inbox : inbox.items ?? [];
  for (const item of items) {
    const invitation = item.metadata?.invitationId ?? item.invitationId;
    if (invitation && item.type === 'friend_invite') {
      try { await user.rpc('accept_partner', { requestId: rid('ap'), invitation_id: invitation }); } catch { /* already answered */ }
    }
  }
}

const PREFS = { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false };

async function playRoom(host, member, mealSlot) {
  const room = await host.ds('create', { requestId: rid('create'), displayName: host.name, settings: { dishCount: 10, mealSlot, desiredAt: null }, preferences: PREFS });
  await member.ds('previewJoin', { requestId: rid('pv'), code: room.code });
  await member.ds('join', { requestId: rid('join'), code: room.code, displayName: member.name });
  await member.ds('setReady', { requestId: rid('ready'), roomId: room.roomId, ready: true });
  let s = await host.ds('snapshot', { roomId: room.roomId });
  await host.ds('start', { requestId: rid('start'), roomId: room.roomId, expectedVersion: s.version });
  for (const user of [host, member]) {
    s = await user.ds('snapshot', { roomId: room.roomId });
    const votes = s.pool.map((d, i) => ({ roundDishId: d.roundDishId, choice: i === 0 ? 'WANT' : 'OK' }));
    await user.ds('submit', { requestId: rid('submit'), roomId: room.roomId, round: 1, poolVersion: s.poolVersion, expectedVersion: s.version, votes });
  }
  for (const user of [host, member]) {
    s = await user.ds('snapshot', { roomId: room.roomId });
    if (s.state !== 'DECIDED') {
      try { await user.ds('waiting', { requestId: rid('wait'), roomId: room.roomId, round: 1, poolVersion: s.poolVersion, expectedVersion: s.version }); } catch { /* round already closed */ }
    }
  }
  for (let attempt = 0; attempt < 90; attempt += 1) {
    s = await host.ds('snapshot', { roomId: room.roomId });
    if (s.state === 'DECIDED' || s.state === 'NO_CONSENSUS') return s.state;
    await sleep(1000);
  }
  return s.state;
}

const owner = await emailAccount('chu', 'chu.phong@qa.test', 'Minh Chủ Phòng');
const friend = await emailAccount('ban1', 'ban.mot@qa.test', 'Lan Bạn Thân');
const colleague = await emailAccount('ban2', 'ban.hai@qa.test', 'Huy Đồng Nghiệp');
const codes = { chu: (await owner.rpc('get_my_social_identity', {})).friendCode };
await befriend(owner, friend); await accept(friend);
await befriend(colleague, owner); // stays pending in the owner's inbox
for (const user of [owner, friend]) {
  await user.rpc('update_history_consent', { requestId: rid('consent'), scope: 'personal', consent: true });
}
const results = [];
for (const slot of ['lunch', 'dinner']) results.push(await playRoom(owner, friend, slot));
// A pending room invitation for the owner, from a room the friend hosts.
const invited = await friend.ds('create', { requestId: rid('create'), displayName: friend.name, settings: { dishCount: 10, mealSlot: 'snack', desiredAt: null }, preferences: PREFS });
await friend.rpc('invite_to_room', { requestId: rid('inv'), room_id: invited.roomId, partner_id: owner.userId, expected_version: invited.version });
const report = await fetch(`${base}/rest/v1/rpc/report_app_error`, { method: 'POST', headers: headers(), body: JSON.stringify({ payload: {
  clientReportId: randomUUID(), installId: randomUUID(), errorCode: 'NETWORK_ERROR', screen: 'room/lobby', action: 'start',
  appVersion: '0.1.0', platform: 'android', osVersion: '37', occurredAt: new Date().toISOString(), note: 'Dữ liệu mẫu cho QA', urgent: false,
} }) });
console.log(JSON.stringify({ accounts: 3, friendCodeSaved: Boolean(codes.chu), history: results, roomInvite: invited.code, sampleReport: report.status }));
