import type { BallotVoteItem, SubmissionReceipt } from '../../../data/api';
import { getDurableOutbox } from '../../../data/local/outbox';

export interface VoteScope {
  identityId: string;
  roomId: string;
  round: 1 | 2;
  poolVersion: number;
}

export interface VoteContextToken {
  key: string;
  generation: number;
}

export interface StoredBallotIntent extends VoteScope {
  requestId: string;
  intentId: string;
  expectedVersion: number;
  votes: BallotVoteItem[];
  /** Milliseconds spent on each flashcard (round 1 only); the server uses it only to break ties. */
  pace?: { roundDishId: string; ms: number }[];
}

export interface StoredWaitingIntent extends VoteScope {
  requestId: string;
  expectedVersion: number;
}

export interface DurableVoteDraft {
  round: 1;
  poolVersion: number;
  votes: Record<string, string>;
  pace?: Record<string, number>;
}

const ballotIntents = new Map<string, StoredBallotIntent>();
const voteDrafts = new Map<string, Record<string, string>>();
const votePaceDrafts = new Map<string, Record<string, number>>();
const clearedDurableScopes = new Set<string>();
const submissionReceipts = new Map<string, SubmissionReceipt>();
const waitingIntents = new Map<string, StoredWaitingIntent>();
let durableOpsChain: Promise<void> = Promise.resolve();
// Swipes arrive in bursts. Each scope keeps only its newest draft and writes it after a short pause,
// so a burst costs one SecureStore write instead of one per card.
export const DRAFT_WRITE_DELAY_MS = 300;
const pendingDraftWrites = new Map<string, { timer: ReturnType<typeof setTimeout>; write: () => Promise<void> }>();

function enqueueDurableOp(op: () => Promise<void>): void {
  durableOpsChain = durableOpsChain.then(op, op).catch(() => undefined);
}

function cancelPendingDraftWrite(key: string): void {
  const pending = pendingDraftWrites.get(key);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingDraftWrites.delete(key);
}

function scheduleDraftWrite(key: string, write: () => Promise<void>): void {
  cancelPendingDraftWrite(key);
  const timer = setTimeout(() => {
    pendingDraftWrites.delete(key);
    enqueueDurableOp(write);
  }, DRAFT_WRITE_DELAY_MS);
  pendingDraftWrites.set(key, { timer, write });
}

/** Writes every waiting draft now, e.g. when the app goes to the background. */
export function flushVoteDrafts(): Promise<void> {
  for (const [key, pending] of [...pendingDraftWrites]) {
    clearTimeout(pending.timer);
    pendingDraftWrites.delete(key);
    enqueueDurableOp(pending.write);
  }
  return durableOpsChain;
}

function scopeKey(scope: VoteScope): string {
  return JSON.stringify([scope.identityId, scope.roomId, scope.round, scope.poolVersion]);
}

function hasScopedIdentity(scope: VoteScope): boolean {
  return Boolean(scope.identityId) && scope.identityId !== 'anonymous' && scope.identityId !== 'unresolved';
}

function draftContractVersion(scope: VoteScope): string {
  return `vote-draft-r${scope.round}-p${scope.poolVersion}`;
}

export function getBallotIntent(scope: VoteScope): StoredBallotIntent | null {
  return ballotIntents.get(scopeKey(scope)) ?? null;
}

export function saveBallotIntent(intent: StoredBallotIntent): void {
  ballotIntents.set(scopeKey(intent), { ...intent, votes: intent.votes.map(vote => ({ ...vote })) });
}

export function clearBallotIntent(scope: VoteScope): void {
  ballotIntents.delete(scopeKey(scope));
}

export function getVoteDraft(scope: VoteScope): Record<string, string> | null {
  if (!hasScopedIdentity(scope)) return null;
  const draft = voteDrafts.get(scopeKey(scope));
  return draft ? { ...draft } : null;
}

export function getVotePaceDraft(scope: VoteScope): Record<string, number> | null {
  if (!hasScopedIdentity(scope)) return null;
  const pace = votePaceDrafts.get(scopeKey(scope));
  return pace ? { ...pace } : null;
}

export function saveVoteDraft(
  scope: VoteScope,
  draft: Record<string, string>,
  pace?: Record<string, number>,
): void {
  if (!hasScopedIdentity(scope)) return;
  const key = scopeKey(scope);
  const votesCopy = { ...draft };
  const paceCopy = pace && Object.keys(pace).length > 0 ? { ...pace } : undefined;
  if (Object.keys(votesCopy).length === 0) {
    cancelPendingDraftWrite(key);
    voteDrafts.delete(key);
    votePaceDrafts.delete(key);
    if (scope.round === 1 && !clearedDurableScopes.has(key)) {
      clearedDurableScopes.add(key);
      const contractVersion = draftContractVersion(scope);
      enqueueDurableOp(async () => {
        await getDurableOutbox().clearSnapshotCache?.(scope.identityId, scope.roomId, contractVersion);
      });
    }
    return;
  }
  clearedDurableScopes.delete(key);
  voteDrafts.set(key, votesCopy);
  if (paceCopy) votePaceDrafts.set(key, paceCopy);
  else votePaceDrafts.delete(key);

  if (scope.round === 1) {
    const contractVersion = draftContractVersion(scope);
    const payload: DurableVoteDraft = {
      round: 1,
      poolVersion: scope.poolVersion,
      votes: votesCopy,
      ...(paceCopy ? { pace: paceCopy } : {}),
    };
    scheduleDraftWrite(key, async () => {
      await getDurableOutbox().cacheSnapshot?.({
        identityId: scope.identityId,
        roomId: scope.roomId,
        contractVersion,
        value: payload,
      });
    });
  }
}

export async function loadDurableVoteDraft(scope: VoteScope): Promise<DurableVoteDraft | null> {
  if (!hasScopedIdentity(scope) || scope.round !== 1) return null;
  await flushVoteDrafts();
  try {
    const outbox = getDurableOutbox();
    if (typeof outbox.readSnapshotCache !== 'function') return null;
    const cached = await outbox.readSnapshotCache<DurableVoteDraft>(
      scope.identityId,
      scope.roomId,
      draftContractVersion(scope),
    );
    const draft = cached?.value;
    const key = scopeKey(scope);
    if (
      !draft
      || draft.round !== 1
      || draft.poolVersion !== scope.poolVersion
      || !draft.votes
      || typeof draft.votes !== 'object'
      || Object.keys(draft.votes).length === 0
    ) {
      clearedDurableScopes.add(key);
      return null;
    }
    clearedDurableScopes.delete(key);
    if (!voteDrafts.has(key)) {
      voteDrafts.set(key, { ...draft.votes });
      if (draft.pace && typeof draft.pace === 'object') {
        votePaceDrafts.set(key, { ...draft.pace });
      }
    }
    return {
      round: 1,
      poolVersion: draft.poolVersion,
      votes: { ...draft.votes },
      ...(draft.pace && typeof draft.pace === 'object' ? { pace: { ...draft.pace } } : {}),
    };
  } catch {
    return null;
  }
}

export function clearVoteDraft(scope: VoteScope): void {
  const key = scopeKey(scope);
  cancelPendingDraftWrite(key);
  voteDrafts.delete(key);
  votePaceDrafts.delete(key);
  if (hasScopedIdentity(scope) && scope.round === 1 && !clearedDurableScopes.has(key)) {
    clearedDurableScopes.add(key);
    const contractVersion = draftContractVersion(scope);
    enqueueDurableOp(async () => {
      await getDurableOutbox().clearSnapshotCache?.(scope.identityId, scope.roomId, contractVersion);
    });
  }
}

export function getSubmissionReceipt(scope: VoteScope): SubmissionReceipt | null {
  if (!hasScopedIdentity(scope)) return null;
  const receipt = submissionReceipts.get(scopeKey(scope));
  return receipt ? { ...receipt } : null;
}

export function saveSubmissionReceipt(scope: VoteScope, receipt: SubmissionReceipt): void {
  if (!hasScopedIdentity(scope)) return;
  submissionReceipts.set(scopeKey(scope), { ...receipt });
}

export function getWaitingIntent(scope: VoteScope, expectedVersion: number, create: () => string): StoredWaitingIntent {
  const key = scopeKey(scope);
  const existing = waitingIntents.get(key);
  if (existing) return { ...existing };
  const intent = { ...scope, expectedVersion, requestId: create() };
  waitingIntents.set(key, intent);
  return { ...intent };
}

export function clearWaitingIntent(scope: VoteScope): void {
  waitingIntents.delete(scopeKey(scope));
}

/** In-memory request state and durable private outbox/cache belong to the authenticated identity and are discarded at logout. */
export function clearVoteSession(identityId: string, clearDurable = true): void {
  for (const [key, intent] of ballotIntents) {
    if (intent.identityId === identityId) ballotIntents.delete(key);
  }
  for (const [key, intent] of waitingIntents) {
    if (intent.identityId === identityId) waitingIntents.delete(key);
  }
  for (const key of [...voteDrafts.keys()]) {
    const [storedIdentity] = JSON.parse(key) as [string];
    if (storedIdentity === identityId) voteDrafts.delete(key);
  }
  for (const key of [...pendingDraftWrites.keys()]) {
    const [storedIdentity] = JSON.parse(key) as [string];
    if (storedIdentity === identityId) cancelPendingDraftWrite(key);
  }
  for (const key of [...votePaceDrafts.keys()]) {
    const [storedIdentity] = JSON.parse(key) as [string];
    if (storedIdentity === identityId) votePaceDrafts.delete(key);
  }
  for (const key of [...clearedDurableScopes]) {
    const [storedIdentity] = JSON.parse(key) as [string];
    if (storedIdentity === identityId) clearedDurableScopes.delete(key);
  }
  for (const key of [...submissionReceipts.keys()]) {
    const [storedIdentity] = JSON.parse(key) as [string];
    if (storedIdentity === identityId) submissionReceipts.delete(key);
  }
  if (clearDurable && identityId && identityId !== 'anonymous' && identityId !== 'unresolved') {
    enqueueDurableOp(async () => {
      await getDurableOutbox().clearIdentity?.(identityId);
    });
  }
}

export interface SnapshotReadTicket {
  contextKey: string;
  generation: number;
  sequence: number;
}

interface SnapshotVersionState {
  version: number;
  state: string;
  sequence: number;
}

const STATE_RANK: Record<string, number> = {
  ROUND_1: 1,
  WAITING_1: 2,
  ROUND_2: 3,
  WAITING_2: 4,
  DECIDED: 5,
  NO_CONSENSUS: 5,
  CANCELLED: 5,
  EXPIRED: 5,
};

/** Prevents late reads from regressing a room's version or round within one view context. */
export class SnapshotReadOrder {
  private contextKey: string | null = null;
  private generation = 0;
  private sequence = 0;
  private applied: SnapshotVersionState | null = null;

  activate(contextKey: string): void {
    if (contextKey === this.contextKey) return;
    this.contextKey = contextKey;
    this.generation += 1;
    this.sequence = 0;
    this.applied = null;
  }

  begin(contextKey: string): SnapshotReadTicket {
    this.activate(contextKey);
    this.sequence += 1;
    return { contextKey, generation: this.generation, sequence: this.sequence };
  }

  accepts(ticket: SnapshotReadTicket, snapshot: { version: number; state: string }): boolean {
    if (ticket.contextKey !== this.contextKey || ticket.generation !== this.generation) return false;
    const current = this.applied;
    const incomingRank = STATE_RANK[snapshot.state] ?? 0;
    const currentRank = current ? (STATE_RANK[current.state] ?? 0) : 0;
    const incomingTerminal = incomingRank === 5;
    const currentTerminal = currentRank === 5;

    if (!current) {
      this.applied = { version: snapshot.version, state: snapshot.state, sequence: ticket.sequence };
      return true;
    }
    if (snapshot.version < current.version) return false;
    if (snapshot.version === current.version && ticket.sequence <= current.sequence) return false;
    if (currentTerminal && (!incomingTerminal || snapshot.state !== current.state)) return false;
    if (incomingRank < currentRank) return false;
    this.applied = { version: snapshot.version, state: snapshot.state, sequence: ticket.sequence };
    return true;
  }

  isLatest(ticket: SnapshotReadTicket): boolean {
    return ticket.contextKey === this.contextKey
      && ticket.generation === this.generation
      && ticket.sequence >= (this.applied?.sequence ?? 0);
  }
}
