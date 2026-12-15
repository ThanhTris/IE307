/**
 * Monte Carlo comparison of the group decision rule with three simpler rules (GM-74).
 * Synthetic ballots only: no network, database or real votes. The same seed gives the same numbers.
 *
 * Vote model. These are assumptions, not measured behaviour:
 * - every dish has a popularity p ~ U(0,1) shared by the group; a member's liking is x = (p + U(0,1)) / 2;
 * - x below the "Không ăn" threshold is NO, above the "Muốn ăn" threshold is WANT, otherwise OK. The thresholds are
 *   quantiles of x, so each single vote has the configured NO and WANT probabilities;
 * - round two, "full": every member removes dishes up to the cap, least liked first (the worst case);
 *   "restrained": the same, but nobody removes a dish they marked WANT;
 *   "some": restrained, and each member uses a random number of removals from 0 to the cap;
 * - everyone submits both rounds.
 *
 * Usage: node scripts/simulate-consensus.mjs [--sessions 5000] [--seed 20261214] [--out <folder>]
 */
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { domain } from '../tests/helpers/dishV4.mjs';

const GROUPS = [2, 4, 6, 10, 15, 20];
const POOLS = [10, 20];
const NO_RATES = [0.1, 0.2, 0.3];
const WANT_RATE = 0.35;
const METHODS = [
  ['app-full', 'App (Vòng 2 loại hết lượt)'],
  ['app-restrained', 'App (Vòng 2 không loại món mình Muốn ăn)'],
  ['app-some', 'App (Vòng 2 mỗi người loại 0 tới mức trần)'],
  ['unanimous-want', 'Chỉ chọn món cả nhóm Muốn ăn'],
  ['random-acceptable', 'Bỏ món có Không ăn rồi chọn ngẫu nhiên'],
  ['most-want', 'Món nhiều Muốn ăn nhất, kể cả có người Không ăn'],
];

const options = { sessions: 5000, seed: 20261214, out: fileURLToPath(new URL('../../docs/evidence/roadmap-v2/GM-74/simulation/', import.meta.url)) };
for (let index = 2; index < process.argv.length; index += 2) {
  const name = process.argv[index].replace(/^--/, '');
  const value = process.argv[index + 1];
  assert(name in options && value !== undefined, 'Usage: simulate-consensus.mjs [--sessions n] [--seed n] [--out folder]');
  options[name] = name === 'out' ? resolve(value) : Number(value);
}
assert(Number.isInteger(options.sessions) && options.sessions > 0 && Number.isInteger(options.seed), 'sessions and seed must be integers');

/** mulberry32: small seeded generator, enough for a simulation. */
function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Quantile of the average of two uniform numbers. */
const quantile = q => (q <= 0.5 ? Math.sqrt(q / 2) : 1 - Math.sqrt((1 - q) / 2));

const emptyTally = () => ({ decided: 0, vetoed: 0, worstNo: 0, worstOk: 0, worstWant: 0, perfect: 0, consensus: 0, compromise: 0, round2: 0 });

function record(tally, winner, roster, round1) {
  if (winner === null) return;
  const votes = roster.map(member => round1[member][winner]);
  const wants = votes.filter(vote => vote === 'WANT').length;
  tally.decided += 1;
  if (votes.includes('NO')) {
    tally.vetoed += 1;
    tally.worstNo += 1;
    return;
  }
  if (wants === roster.length) tally.worstWant += 1;
  else tally.worstOk += 1;
  if (wants === roster.length) tally.perfect += 1;
  else if (wants * 2 > roster.length) tally.consensus += 1;
  else tally.compromise += 1;
}

function simulate(groupSize, poolSize, noRate) {
  const random = generator(options.seed ^ (groupSize * 73856093) ^ (poolSize * 19349663) ^ (Math.round(noRate * 100) * 83492791));
  const pick = list => list[Math.floor(random() * list.length)];
  const roster = Array.from({ length: groupSize }, (_, i) => `m${String(i).padStart(2, '0')}`);
  const pool = Array.from({ length: poolSize }, (_, i) => `d${String(i).padStart(2, '0')}`);
  const noBelow = quantile(noRate);
  const wantAbove = quantile(1 - WANT_RATE);
  const tallies = Object.fromEntries(METHODS.map(([key]) => [key, emptyTally()]));

  for (let session = 0; session < options.sessions; session += 1) {
    const popularity = pool.map(() => random());
    const liking = {};
    const round1 = {};
    for (const member of roster) {
      liking[member] = {};
      round1[member] = {};
      pool.forEach((dish, i) => {
        const x = (popularity[i] + random()) / 2;
        liking[member][dish] = x;
        round1[member][dish] = x < noBelow ? 'NO' : x > wantAbove ? 'WANT' : 'OK';
      });
    }
    const seed = Math.floor(random() * 4294967296).toString(16).padStart(8, '0');
    const input = { policyVersion: domain.DISH_POLICY_V4, roster, pool, round: 1, round1, round2: {}, seed };
    const first = domain.decideDishSessionV4(input);

    for (const [method, restrained, partial] of [['app-full', false, false], ['app-restrained', true, false], ['app-some', true, true]]) {
      let result = first;
      if (first.status === 'ROUND_2') {
        const cap = domain.removalCapV4(first.eligibleIds.length);
        const round2 = {};
        for (const member of roster) {
          const uses = partial ? Math.floor(random() * (cap + 1)) : cap;
          const removed = new Set(first.eligibleIds
            .filter(dish => !restrained || round1[member][dish] !== 'WANT')
            .sort((a, b) => liking[member][a] - liking[member][b])
            .slice(0, uses));
          round2[member] = Object.fromEntries(first.eligibleIds.map(dish => [dish, removed.has(dish) ? 'REMOVE' : 'KEEP']));
        }
        result = domain.decideDishSessionV4({ ...input, round: 2, round2 });
        tallies[method].round2 += 1;
      }
      // The rule the app promises: a dish somebody refused never wins.
      if (result.winnerId !== null) assert(roster.every(member => round1[member][result.winnerId] !== 'NO'));
      record(tallies[method], result.winnerId, roster, round1);
    }

    const wants = Object.fromEntries(pool.map(dish => [dish, roster.filter(member => round1[member][dish] === 'WANT').length]));
    const acceptable = pool.filter(dish => roster.every(member => round1[member][dish] !== 'NO'));
    const unanimous = pool.filter(dish => wants[dish] === groupSize);
    const most = Math.max(...Object.values(wants));
    record(tallies['unanimous-want'], unanimous.length ? pick(unanimous) : null, roster, round1);
    record(tallies['random-acceptable'], acceptable.length ? pick(acceptable) : null, roster, round1);
    record(tallies['most-want'], pick(pool.filter(dish => wants[dish] === most)), roster, round1);
  }
  return tallies;
}

const percent = (part, whole) => (whole ? Math.round((part * 1000) / whole) / 10 : 0);
const rows = [];
for (const groupSize of GROUPS) {
  for (const poolSize of POOLS) {
    for (const noRate of NO_RATES) {
      const tallies = simulate(groupSize, poolSize, noRate);
      for (const [method] of METHODS) {
        const t = tallies[method];
        rows.push({
          group: groupSize, dishes: poolSize, noRatePct: Math.round(noRate * 100), method, sessions: options.sessions,
          decidedPct: percent(t.decided, options.sessions), noConsensusPct: percent(options.sessions - t.decided, options.sessions),
          winnerRefusedPct: percent(t.vetoed, options.sessions),
          perfectPct: percent(t.perfect, options.sessions), consensusPct: percent(t.consensus, options.sessions),
          compromisePct: percent(t.compromise, options.sessions),
          worstNoPct: percent(t.worstNo, t.decided), worstOkPct: percent(t.worstOk, t.decided), worstWantPct: percent(t.worstWant, t.decided),
          round2Pct: method.startsWith('app-') ? percent(t.round2, options.sessions) : '',
        });
      }
    }
  }
}

const mean = (list, key) => Math.round((list.reduce((sum, row) => sum + row[key], 0) * 10) / list.length) / 10;
const table = (head, body) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...body.map(cells => `| ${cells.join(' | ')} |`)].join('\n');
const byMethod = METHODS.map(([method, label]) => {
  const list = rows.filter(row => row.method === method);
  return [label, ...['decidedPct', 'winnerRefusedPct', 'perfectPct', 'consensusPct', 'compromisePct', 'noConsensusPct'].map(key => mean(list, key))];
});
const byGroup = key => GROUPS.map(groupSize => [groupSize, ...METHODS.map(([method]) => mean(rows.filter(row => row.method === method && row.group === groupSize), key))]);
const appRound2 = GROUPS.map(groupSize => [groupSize, mean(rows.filter(row => row.method === 'app-full' && row.group === groupSize), 'round2Pct')]);

const markdown = `# Mô phỏng thuật toán đồng thuận (GM-74)

Sinh bởi \`node mobile/scripts/simulate-consensus.mjs --sessions ${options.sessions} --seed ${options.seed}\`. Dữ liệu chi tiết ở \`consensus-simulation.csv\`.

Phiếu là **dữ liệu giả lập**, không phải hành vi đo được từ người dùng. Mỗi cấu hình ${options.sessions} phiên; nhóm ${GROUPS.join(', ')} người; ${POOLS.join(' hoặc ')} món; tỉ lệ Không ăn ${NO_RATES.map(rate => `${rate * 100}%`).join(', ')}; tỉ lệ Muốn ăn ${WANT_RATE * 100}%. Mỗi món có độ phổ biến chung, mỗi người thích = trung bình của độ phổ biến và một số ngẫu nhiên. Mọi người đều gửi đủ hai vòng. Luật quyết định lấy nguyên từ \`dishPolicyV4.ts\`.

## Trung bình trên mọi cấu hình (%)

${table(['Cách chọn', 'Chốt được', 'Món thắng bị có người Không ăn', 'Cả nhóm Muốn ăn', 'Hơn nửa Muốn ăn', 'Thỏa hiệp', 'Không chốt được'], byMethod)}

"Cả nhóm Muốn ăn", "Hơn nửa Muốn ăn" và "Thỏa hiệp" chỉ tính món không ai từ chối; cộng với hai cột "bị từ chối" và "không chốt" thì đủ 100% (sai số làm tròn).

## Tỉ lệ chốt được theo số người (%)

${table(['Số người', ...METHODS.map(([, label]) => label)], byGroup('decidedPct'))}

## Món thắng bị có người Không ăn, theo số người (%)

${table(['Số người', ...METHODS.map(([, label]) => label)], byGroup('winnerRefusedPct'))}

## Tỉ lệ phải sang Vòng 2 (%)

${table(['Số người', 'App'], appRound2)}
`;

mkdirSync(options.out, { recursive: true });
const headers = Object.keys(rows[0]);
writeFileSync(join(options.out, 'consensus-simulation.csv'), `${[headers.join(','), ...rows.map(row => headers.map(key => row[key]).join(','))].join('\n')}\n`);
writeFileSync(join(options.out, 'consensus-simulation.md'), markdown);
console.log(table(['Cách chọn', 'Chốt', 'Bị từ chối', 'Cả nhóm', 'Hơn nửa', 'Thỏa hiệp', 'Không chốt'], byMethod));
console.log(`${rows.length} rows written to ${options.out}`);
