import type { RoomResult } from '../../../data/api/contracts';
import { classifyTier } from '../../../domain/decision';

/** Allowlisted presentation input. GM-27 owns decoding/mapping the received wire contract. */
export type ResultDish = {
  dishId: string; roundDishId: string; name: string; description: string | null;
  artwork: { uri: string; altText: string; attribution: string | null } | null;
  priceReference: { amount: number; currency: string; unit: string; servingSize: string | null; sourceRef: string; checkedAt: string } | null;
};
export type RankedDish = { dish: ResultDish; score: number; rank: number; isWinner: boolean };
export type ScoredResult = {
  resultId: string;
  contractVersion: 'dish-session-v4/roadmap-v2/GM-07.B' | 'dish-session-v4/roadmap-v2/GM-07.B-supplement';
  policyVersion: 'dish-decision-v4/ADR-019-30PCT-MIN1';
  status: 'DECIDED' | 'NO_CONSENSUS'; round: 1 | 2; winner: ResultDish | null;
  reasonCode: 'UNANIMOUS_WANT' | 'ACCEPTABLE_FINAL' | 'EMPTY_INTERSECTION' | 'ALL_REMOVED';
  finalizedAt: string; scoreVersion: 'want2-ok1-round1-v1' | null;
  rankingVersion: 'score-desc-dense-rank-v1' | null;
  topDishes: readonly RankedDish[]; round1BallotCount?: number;
};
export type ResultInput = { capability: 'scored-v4'; result: ScoredResult } | { capability: 'legacy-unscored-v1'; result: RoomResult };
export type ResultReadState = 'ready' | 'loading' | 'finalizing' | 'error' | 'unknown';
export type ResultCompanion = { id: string; label: string };
export type ResultExternalAction = 'maps' | 'tiktok' | 'youtube';
export type ResultActionTarget = { resultId: string; dishId: string; dishName: string };
export type ResultActionReply = { ok: boolean };
export type ResultPresentationActions = {
  onHome: () => void; onNewSession: () => void; onRetryResult: () => void;
  onExternalAction?: (action: ResultExternalAction, target: ResultActionTarget) => ResultActionReply | Promise<ResultActionReply>;
};
const versions = ['dish-session-v4/roadmap-v2/GM-07.B', 'dish-session-v4/roadmap-v2/GM-07.B-supplement'];
const validDish = (dish: ResultDish | null | undefined): dish is ResultDish => !!dish && typeof dish.dishId === 'string' && !!dish.dishId.trim() && typeof dish.roundDishId === 'string' && !!dish.roundDishId.trim() && typeof dish.name === 'string' && !!dish.name.trim();
/** Compare the complete locked projection, including fields not displayed by this UI. */
function equalProjection(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = Object.keys(x).sort();
  return keys.length === Object.keys(y).length && keys.every(key => Object.hasOwn(y, key) && equalProjection(x[key], y[key]));
}
export function validScoredResult(value: ScoredResult | null): value is ScoredResult {
  if (!value || !value.resultId?.trim() || !versions.includes(value.contractVersion) || value.policyVersion !== 'dish-decision-v4/ADR-019-30PCT-MIN1' || ![1, 2].includes(value.round) || !Number.isFinite(Date.parse(value.finalizedAt)) || !Array.isArray(value.topDishes)) return false;
  const count = value.round1BallotCount;
  if (count !== undefined && (!Number.isInteger(count) || count < 0 || count > 20)) return false;
  if (value.contractVersion.endsWith('-supplement') && count === undefined) return false;
  if (value.status === 'NO_CONSENSUS') return value.winner === null && value.topDishes.length === 0 && value.scoreVersion === null && value.rankingVersion === null && value.reasonCode === (value.round === 1 ? 'EMPTY_INTERSECTION' : 'ALL_REMOVED');
  if (value.status !== 'DECIDED' || !validDish(value.winner) || value.scoreVersion !== 'want2-ok1-round1-v1' || value.rankingVersion !== 'score-desc-dense-rank-v1' || value.reasonCode !== (value.round === 1 ? 'UNANIMOUS_WANT' : 'ACCEPTABLE_FINAL') || (count !== undefined && count < 1) || value.topDishes.length < 1 || value.topDishes.length > 3) return false;
  let rank = 0, previous: number | undefined;
  const ids = new Set<string>(), roundIds = new Set<string>();
  for (const entry of value.topDishes) {
    if (!entry || !validDish(entry.dish) || !Number.isInteger(entry.score) || entry.score < 0 || entry.score > 2 * (count ?? 20) || typeof entry.isWinner !== 'boolean' || ids.has(entry.dish.dishId) || roundIds.has(entry.dish.roundDishId)) return false;
    if (previous !== undefined && entry.score > previous) return false;
    if (entry.score !== previous) rank++;
    if (entry.rank !== rank) return false;
    previous = entry.score; ids.add(entry.dish.dishId); roundIds.add(entry.dish.roundDishId);
  }
  const winners = value.topDishes.filter(entry => entry.isWinner);
  return winners.length === 1 && winners[0]!.rank === 1 && equalProjection(winners[0]!.dish, value.winner);
}
/**
 * Podium order: score first, then the server's own order for equal scores, with the winner leading its group.
 * Every dish gets its own place (1, 2, 3), so equal scores never share a pedestal.
 */
export function podiumOrder<T extends { score: number; isWinner: boolean }>(entries: readonly T[]): T[] {
  return entries.map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.score - a.entry.score || Number(b.entry.isWinner) - Number(a.entry.isWinner) || a.index - b.index)
    .map(item => item.entry);
}

export type ResultTier = 'PERFECT' | 'CONSENSUS' | 'COMPROMISE';

/**
 * The tier the server gave this result, rebuilt from what the result already shows. A dish still in the running has
 * no NO vote, so each round-1 ballot gave it WANT (2 points) or OK (1): WANT count = score - ballots. Same rule as
 * `0007_voting.sql`. Nothing when the ballot count is unknown (contract without it).
 */
export function matchTierOf(result: ScoredResult): ResultTier | undefined {
  const ballots = result.round1BallotCount;
  if (result.status !== 'DECIDED' || !ballots) return undefined;
  const score = result.topDishes.find(entry => entry.isWinner)?.score;
  const want = score === undefined ? -1 : score - ballots;
  if (want < 0 || want > ballots) return undefined;
  return classifyTier(ballots, want, true) as ResultTier;
}

const tierCopy: Record<ResultTier, { label: string; reason: string }> = {
  PERFECT: { label: 'Hợp ý tuyệt đối', reason: 'Mọi phiếu đều chọn Muốn ăn.' },
  CONSENSUS: { label: 'Đa số đồng thuận', reason: 'Không ai chọn Không ăn, và hơn một nửa số phiếu chọn Muốn ăn.' },
  COMPROMISE: { label: 'Thỏa hiệp', reason: 'Không ai chọn Không ăn; đây là món cả nhóm đều ăn được.' },
};

/**
 * The tier name and one sentence that says why this dish won; nothing when the tier cannot be known. A tier describes
 * the whole group, so it needs the room's locked member count: a missing ballot is not a WANT or an OK. Decided by the
 * owner on 2026-12-15: with half of the group or fewer voting, no tier is named; with more than half but not everyone,
 * it is a majority consensus, never a perfect match.
 */
export function matchSummary(result: ScoredResult, memberCount?: number): { label: string; reason: string } | undefined {
  const tier = matchTierOf(result), ballots = result.round1BallotCount;
  if (!tier || !ballots || !memberCount || ballots > memberCount) return undefined;
  if (ballots * 2 <= memberCount) {
    return { label: 'Chưa đủ phiếu cả nhóm', reason: `Chỉ ${ballots}/${memberCount} người gửi phiếu vòng 1, nên không xếp mức đồng thuận.` };
  }
  const { label, reason } = ballots < memberCount
    ? { label: tierCopy.CONSENSUS.label, reason: `${ballots}/${memberCount} người gửi phiếu vòng 1, không ai trong số đó chọn Không ăn.` }
    : tierCopy[tier];
  return { label, reason: result.round === 2 ? `${reason} Món này còn lại sau vòng 2 và đứng đầu về điểm.` : reason };
}

/** Says which dishes share a score and how the server ranked them; nothing when every score differs. */
export function tieNote(ordered: readonly RankedDish[]): string | undefined {
  const tied = ordered.filter(entry => ordered.filter(other => other.score === entry.score).length > 1);
  if (!tied.length) return undefined;
  const names = tied.filter(entry => entry.score === tied[0]!.score).map(entry => entry.dish.name);
  const list = `${names.slice(0, -1).join(', ')} và ${names.at(-1)}`;
  return `${list} cùng ${tied[0]!.score} điểm. Món nhiều người chọn Muốn ăn hơn xếp trên; vẫn bằng thì món được chọn sớm hơn xếp trên.`;
}
