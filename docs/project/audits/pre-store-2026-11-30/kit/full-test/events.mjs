// QA only: server events aimed at the AVD user (chu) on gcd-test, to raise the in-app banners.
// node .work/full-test/events.mjs <step> [<step> ...]
//   request:<key>   a new person sends chu a friend request
//   accepted:<key>  chu invites a new person (API) and that person accepts at once
//   roominvite      ban1 creates a room and invites chu
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const creds = JSON.parse(readFileSync(new URL('qa/gcd-test/credentials.private.json', root)));
const { ports } = JSON.parse(readFileSync(new URL('qa/gcd-test/state.json', root)));
const accountsFile = new URL('stacks/accounts.private.json', root);
const mail = `http://127.0.0.1:${ports.mail}`;
const base = creds.apiUrl.replace(/\/$/, '');
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw new Error('LOOPBACK_ONLY');
const CV = 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
const rid = p => `${p}-${randomUUID()}`;
const headers = token => ({ apikey: creds.anonKey, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) });
const sleep = ms => new Promise(done => setTimeout(done, ms));
const NAMES = { n1: 'Vy Hàng Xóm', n2: 'Khoa Lớp Trưởng', n3: 'Ngân Phòng Bên', n4: 'Phúc Bạn Cũ', n5: 'Tú Cùng Nhóm', n6: 'An Đàn Anh' };

const accounts = () => JSON.parse(readFileSync(accountsFile, 'utf8'));
async function signIn(key) {
  const saved = accounts();
  const entry = saved[key] ?? { email: `su.kien.${key}@qa.test`, password: `Qa-${randomBytes(9).toString('base64url')}1`, displayName: NAMES[key] };
  let body = await (await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: headers(), body: JSON.stringify({ email: entry.email, password: entry.password }) })).json();
  if (!body.access_token) {
    const since = Date.now() - 1000;
    await fetch(`${base}/auth/v1/signup`, { method: 'POST', headers: headers(), body: JSON.stringify({ email: entry.email, password: entry.password, data: { display_name: entry.displayName } }) });
    let code;
    for (let i = 0; !code && i < 40; i += 1) {
      const list = (await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:${entry.email}`)}`)).json()).messages ?? [];
      const fresh = list.find(m => Date.parse(m.Created) >= since);
      if (fresh) {
        const message = await (await fetch(`${mail}/api/v1/message/${fresh.ID}`)).json();
        code = `${message.Text ?? ''} ${message.HTML ?? ''}`.match(/\b(\d{6})\b/)?.[1];
      }
      if (!code) await sleep(500);
    }
    body = await (await fetch(`${base}/auth/v1/verify`, { method: 'POST', headers: headers(), body: JSON.stringify({ type: 'signup', email: entry.email, token: code }) })).json();
  }
  if (!body.access_token) throw new Error(`ACCOUNT_FAILED ${key}`);
  saved[key] = { ...entry, userId: body.user.id };
  writeFileSync(accountsFile, JSON.stringify(saved, null, 2));
  const rpc = async (fn, payload) => {
    const response = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: 'POST', headers: headers(body.access_token), body: JSON.stringify(payload) });
    const value = await response.json().catch(() => ({}));
    if (!response.ok || value?.ok === false) throw new Error(`${fn}: ${value?.error?.messageKey ?? value?.messageKey ?? response.status}`);
    return value?.ok === true && 'data' in value ? value.data : value;
  };
  return { rpc, userId: body.user.id, name: entry.displayName };
}
const friendCode = async user => (await user.rpc('get_my_social_identity', {})).friendCode;

for (const step of process.argv.slice(2)) {
  const [name, key] = step.split(':');
  const owner = await signIn('chu');
  if (name === 'request') {
    const other = await signIn(key);
    await other.rpc('invite_partner', { requestId: rid('fp'), friend_code: await friendCode(owner), partner_id: null });
    console.log(`${other.name} sent a friend request`);
  } else if (name === 'accepted') {
    const other = await signIn(key);
    await owner.rpc('invite_partner', { requestId: rid('fp'), friend_code: await friendCode(other), partner_id: null });
    const inbox = await other.rpc('list_partner_inbox', { cursor: null });
    const item = (Array.isArray(inbox) ? inbox : inbox.items ?? []).find(i => i.type === 'friend_invite');
    await other.rpc('accept_partner', { requestId: rid('ap'), invitation_id: item.metadata?.invitationId ?? item.invitationId });
    console.log(`${other.name} accepted chu's request`);
  } else if (name === 'roominvite') {
    const host = await signIn('ban1');
    const ds = (command, payload) => host.rpc('dish_session', { command, payload: { contractVersion: CV, ...payload } });
    const room = await ds('create', { requestId: rid('c'), displayName: host.name, settings: { dishCount: 10, mealSlot: 'snack', desiredAt: null }, preferences: { cuisineIds: [], categoryIds: [], temperature: null, flavor: null, budget: null, avoidRecent: false } });
    await host.rpc('invite_to_room', { requestId: rid('inv'), room_id: room.roomId, partner_id: owner.userId, expected_version: room.version });
    console.log(`${host.name} invited chu to room ${room.code}`);
  } else console.log(`UNKNOWN ${step}`);
}
