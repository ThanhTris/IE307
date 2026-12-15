import { render, screen } from '@testing-library/react-native';
import { decideDishSessionV4, DISH_POLICY_V4 } from '../../src/domain/decision/dishPolicyV4';
import { matchSummary, matchTierOf, type ScoredResult } from '../../src/features/result/services/resultPresentation';
import { DishResultScreen } from '../../src/features/result/screens/DishResultScreen';
import { DishNoConsensusScreen } from '../../src/features/result/screens/DishNoConsensusScreen';
import { WinnerCelebration } from '../../src/features/result/components/WinnerCelebration';
import { scoredResultFixture } from '../fixtures/result/dishResultFixtures';

/** Deterministic pseudo-random numbers, so a failure can be replayed. */
function random(seed: number) {
  let state = seed;
  return () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
}

function playSession(next: () => number) {
  const roster = Array.from({ length: 2 + Math.floor(next() * 5) }, (_, i) => `member-${i}`);
  const pool = Array.from({ length: 5 + Math.floor(next() * 3) }, (_, i) => `dish-${i}`);
  // A shared taste per dish makes unanimous and majority outcomes common enough to be tested.
  const liking = new Map(pool.map(dish => [dish, next()]));
  const round1 = Object.fromEntries(roster.map(member => [member, Object.fromEntries(pool.map(dish => {
    const draw = next() * 0.35 + liking.get(dish)! * 0.65;
    return [dish, draw > 0.55 ? 'WANT' : draw > 0.18 ? 'OK' : 'NO'];
  }))]));
  const base = { policyVersion: DISH_POLICY_V4, roster, pool, round1, round2: {}, seed: '00c0ffee' };
  const first = decideDishSessionV4({ ...base, round: 1 });
  if (first.status !== 'ROUND_2') return { round: 1 as const, decision: first, round1 };
  const round2 = Object.fromEntries(roster.map(member => [member, Object.fromEntries(first.eligibleIds.map(dish => [dish, 'KEEP']))]));
  return { round: 2 as const, decision: decideDishSessionV4({ ...base, round: 2, round2 }), round1 };
}

test('the tier rebuilt from score and ballot count equals the engine tier and the counted WANT votes', () => {
  const next = random(20261214), seen = new Map<string, number>();
  for (let i = 0; i < 4000; i += 1) {
    const { round, decision, round1 } = playSession(next);
    if (decision.status !== 'DECIDED') continue;
    const winner = decision.topDishes.find(dish => dish.isWinner)!;
    const wants = Object.values(round1).filter(ballot => ballot[winner.dishId] === 'WANT').length;
    const tier = matchTierOf({ status: 'DECIDED', round, round1BallotCount: decision.round1BallotCount, topDishes: [{ score: winner.score, isWinner: true }] } as unknown as ScoredResult);
    expect(tier).toBe(decision.matchTier);
    expect(tier).toBe(wants === decision.round1BallotCount ? 'PERFECT' : 2 * wants > decision.round1BallotCount ? 'CONSENSUS' : 'COMPROMISE');
    seen.set(`${round}:${tier}`, (seen.get(`${round}:${tier}`) ?? 0) + 1);
  }
  expect([...seen.keys()].sort()).toEqual(['1:PERFECT', '2:COMPROMISE', '2:CONSENSUS']);
});

test.each([
  ['half of an even group is a compromise', 4, 6, 'COMPROMISE'],
  ['one more than half is a consensus', 4, 7, 'CONSENSUS'],
  ['two of three is a consensus', 3, 5, 'CONSENSUS'],
  ['one of two is a compromise', 2, 3, 'COMPROMISE'],
  ['both of two is perfect', 2, 4, 'PERFECT'],
  ['a single ballot that wants it is perfect', 1, 2, 'PERFECT'],
  ['nobody wanting it is a compromise', 3, 3, 'COMPROMISE'],
])('%s', (_name, ballots, score, expected) => {
  expect(matchTierOf({ status: 'DECIDED', round1BallotCount: ballots, topDishes: [{ score, isWinner: true }] } as unknown as ScoredResult)).toBe(expected);
});

test('no tier without a ballot count, without a winner or with a score that cannot happen', () => {
  const without = { ...scoredResultFixture('one') };
  delete without.round1BallotCount;
  expect(matchSummary(without, 2)).toBeUndefined();
  expect(matchSummary(scoredResultFixture('empty-r1'), 2)).toBeUndefined();
  expect(matchTierOf({ ...scoredResultFixture('one'), round1BallotCount: 5 })).toBeUndefined();
});

test('the result screen names the tier and why the dish won', async () => {
  await render(<DishResultScreen memberCount={scoredResultFixture('tie-first').round1BallotCount} result={scoredResultFixture('tie-first')} onHome={jest.fn()} onNewSession={jest.fn()} />);
  expect(screen.getByText('Đa số đồng thuận')).toBeOnTheScreen();
  expect(screen.getByText('Không ai chọn Không ăn, và hơn một nửa số phiếu chọn Muốn ăn. Món này còn lại sau vòng 2 và đứng đầu về điểm.')).toBeOnTheScreen();
  expect(screen.getByLabelText(/^Mức đồng thuận: Đa số đồng thuận/)).toBeOnTheScreen();
});

test('a unanimous first round is named as a perfect match', async () => {
  await render(<DishResultScreen memberCount={scoredResultFixture('top3').round1BallotCount} result={scoredResultFixture('top3')} onHome={jest.fn()} onNewSession={jest.fn()} />);
  expect(screen.getByText('Hợp ý tuyệt đối')).toBeOnTheScreen();
  expect(screen.getByText('Mọi phiếu đều chọn Muốn ăn.')).toBeOnTheScreen();
});

test('the result screen stays without a tier when the server did not send the ballot count', async () => {
  const result = { ...scoredResultFixture('top3'), contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B' as const };
  delete result.round1BallotCount;
  await render(<DishResultScreen memberCount={3} result={result} onHome={jest.fn()} onNewSession={jest.fn()} />);
  expect(screen.queryByTestId('match-tier-note')).toBeNull();
});

test.each([
  ['one of two sent: half is not enough', 1, 2, 'Chưa đủ phiếu cả nhóm'],
  ['two of four sent', 2, 4, 'Chưa đủ phiếu cả nhóm'],
  ['one of three sent', 1, 3, 'Chưa đủ phiếu cả nhóm'],
  ['two of three sent: a majority says nothing', 2, 3, undefined],
  ['three of four sent: a majority says nothing', 3, 4, undefined],
  ['nine of ten sent: a majority says nothing', 9, 10, undefined],
  ['all ten sent and want it', 10, 10, 'Hợp ý tuyệt đối'],
])('%s', (_name, ballots, members, label) => {
  // Every submitted ballot is a WANT, so only the missing ballots can change the label.
  const result = { status: 'DECIDED', round: 1, round1BallotCount: ballots, topDishes: [{ score: ballots * 2, isWinner: true }] } as unknown as ScoredResult;
  expect(matchSummary(result, members)?.label).toBe(label);
});

test('more than half but not everyone sent: no note at all, as a majority is how a group vote works', async () => {
  const partial = { ...scoredResultFixture('top3'), status: 'DECIDED', round: 2 } as ScoredResult;
  const ballots = partial.round1BallotCount!;
  expect(matchSummary(partial, ballots + 1)).toBeUndefined();
  await render(<DishResultScreen memberCount={ballots + 1} result={partial} onHome={jest.fn()} onNewSession={jest.fn()} />);
  expect(screen.queryByTestId('match-tier-note')).toBeNull();
  expect(screen.queryByText('Chưa đủ phiếu cả nhóm')).toBeNull();
});

test('the result screen never calls a partial vote a perfect match', async () => {
  const result = scoredResultFixture('top3'), ballots = result.round1BallotCount!;
  expect(matchSummary(result)).toBeUndefined();
  await render(<DishResultScreen memberCount={ballots * 2} result={result} onHome={jest.fn()} onNewSession={jest.fn()} />);
  expect(screen.queryByText('Hợp ý tuyệt đối')).toBeNull();
  expect(screen.getByText('Chưa đủ phiếu cả nhóm')).toBeOnTheScreen();
  expect(screen.getByText(`Chỉ ${ballots}/${ballots * 2} người gửi phiếu vòng 1, nên không xếp mức đồng thuận.`)).toBeOnTheScreen();
});

test('the winner popup shows the tier', async () => {
  const result = scoredResultFixture('one');
  await render(<WinnerCelebration winner={result.topDishes[0]!} match={matchSummary(result, result.round1BallotCount)} onDismiss={jest.fn()} />);
  expect(screen.getByTestId('winner-match-tier')).toHaveTextContent('Thỏa hiệp');
});

test.each([
  ['EMPTY_INTERSECTION', 'Bớt điều kiện khẩu vị để có thêm món.'],
  ['ALL_REMOVED', 'Ở vòng 2, chỉ loại món thật sự không muốn ăn.'],
] as const)('%s keeps the screen short and says how to try again', async (reason, tip) => {
  await render(<DishNoConsensusScreen reason={reason} onHome={jest.fn()} onNewSession={jest.fn()} />);
  expect(screen.queryByTestId('no-consensus-reason')).toBeNull();
  expect(screen.getByTestId('no-consensus-tips')).toHaveTextContent(new RegExp(tip.replace('.', '\\.')));
  expect(screen.getByRole('button', { name: 'Tạo phòng mới' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Về trang chủ' })).toBeOnTheScreen();
});
