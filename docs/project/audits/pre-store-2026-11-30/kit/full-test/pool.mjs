// QA only: list the current room's pool (name, has price, AI picture) using the second member's session.
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const creds = JSON.parse(readFileSync(new URL('qa/gcd-test/credentials.private.json', root)));
const { member } = JSON.parse(readFileSync(new URL('full-test/peer.private.json', root)));
const response = await fetch(`${creds.apiUrl.replace(/\/$/, '')}/rest/v1/rpc/dish_session`, {
  method: 'POST',
  headers: { apikey: creds.anonKey, 'content-type': 'application/json', authorization: `Bearer ${member.token}` },
  body: JSON.stringify({ command: 'snapshot', payload: { contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B-supplement', roomId: member.roomId } }),
});
const value = await response.json();
const snapshot = value?.data ?? value;
for (const [index, dish] of (snapshot.pool ?? []).entries()) {
  const art = dish.artwork ?? {};
  console.log(index + 1, dish.name, dish.priceMin != null || dish.priceMax != null ? 'PRICE ' + dish.priceMin + '-' + dish.priceMax : '-', /AI/.test(art.attribution ?? '') ? `AI (${art.attribution})` : '');
}
