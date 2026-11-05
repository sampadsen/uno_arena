/**
 * UNO All Wild game engine — pure, no I/O.
 * Every card is always playable. Game is driven by Wild Action Cards.
 */
import { randomInt } from "node:crypto";
import { allWildDefs, awFaceOf, type AwKind } from "@arena/shared";
import type { CardInstance, Rng } from "@arena/shared";

export interface AwState {
  mode: "all-wild";
  players: { id: string; hand: CardInstance[]; eliminated: boolean }[];
  draw: CardInstance[];
  discard: CardInstance[];
  cur: number;
  dir: 1 | -1;
  drawn: string | null;        // id of card just drawn; can play it or pass
  winner: string | null;
  pendingTargetAction: "tgt-d2" | "swap" | null;
  pendingTargetActor: string | null;
  scores: Record<string, number>;
  pending: number; // unused, kept for interface compatibility
}

type Ev = { type: string; actor: string; defId?: string; n?: number; targetId?: string };
type Res = { ok: true; ev: Ev[] } | { ok: false; code: string };
const bad = (code: string): Res => ({ ok: false, code });

export type AwMove = { kind: "play"; cardId: string; targetId?: string } | { kind: "draw" } | { kind: "pass" } | { kind: "target"; targetId: string };

function awRefill(s: AwState, rng: Rng) {
  if (s.draw.length || s.discard.length < 2) return;
  const top = s.discard.pop()!;
  s.draw = rng.shuffle(s.discard); s.discard = [top];
}
function awGive(s: AwState, p: { hand: CardInstance[] }, n: number, rng: Rng) {
  for (let i = 0; i < n; i++) { awRefill(s, rng); const c = s.draw.pop(); if (!c) return; p.hand.push(c); }
}
function awStep(s: AwState, k = 1) {
  const n = s.players.length;
  s.cur = (((s.cur + s.dir * k) % n) + n) % n;
}
function awNext(s: AwState, skip = 0): { hand: CardInstance[]; id: string } {
  const n = s.players.length;
  const idx = (((s.cur + s.dir * (1 + skip)) % n) + n) % n;
  return s.players[idx]!;
}

function isActionCard(defId: string): boolean {
  const f = awFaceOf(defId);
  return f?.isAction ?? false;
}

export function createAwGame(ids: string[], rng: Rng): AwState {
  let n = 0;
  const deck = rng.shuffle(allWildDefs().flatMap(d => Array.from({ length: d.qty }, () => ({ id: `aw${n++}`, defId: d.defId }))));

  // Opening card must not be a Wild Action Card
  let firstIdx = deck.findIndex(c => !isActionCard(c.defId));
  if (firstIdx < 0) firstIdx = 0;
  const first = deck.splice(firstIdx, 1)[0]!;

  const players = ids.map(id => ({ id, hand: deck.splice(-7), eliminated: false }));
  const scores = Object.fromEntries(ids.map(id => [id, 0]));
  return { mode: "all-wild", players, draw: deck, discard: [first], cur: 0, dir: 1, drawn: null, winner: null, pendingTargetAction: null, pendingTargetActor: null, scores, pending: 0 };
}

export function awPlayableIds(s: AwState, pid: string): string[] {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return [];
  // If a target action is pending, nothing is playable until target chosen
  if (s.pendingTargetAction) return [];
  // If we just drew, can only play the drawn card
  if (s.drawn) return s.players[s.cur]!.hand.filter(c => c.id === s.drawn).map(c => c.id);
  // All cards always playable
  return p.hand.map(c => c.id);
}

export function awPlay(s: AwState, pid: string, cardId: string, rng: Rng): Res {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.pendingTargetAction) return bad("ILLEGAL_MOVE");
  if (!awPlayableIds(s, pid).includes(cardId)) return bad("ILLEGAL_MOVE");

  const card = p.hand.find(c => c.id === cardId)!;
  const f = awFaceOf(card.defId);
  if (!f) return bad("ILLEGAL_MOVE");

  p.hand.splice(p.hand.indexOf(card), 1);
  s.discard.push(card);
  s.drawn = null;
  const ev: Ev[] = [{ type: "PLAY", actor: pid, defId: card.defId }];
  if (!p.hand.length) { s.winner = pid; return { ok: true, ev }; }
  if (p.hand.length === 1) ev.push({ type: "UNO", actor: pid });

  const n = s.players.length;

  switch (f.kind as AwKind) {
    case "wild":
      awStep(s);
      break;
    case "rev":
      s.dir = (s.dir * -1) as 1 | -1;
      awStep(s, n === 2 ? 2 : 1);
      ev.push({ type: "REVERSE", actor: pid });
      break;
    case "skip":
      awStep(s, 2);
      ev.push({ type: "SKIP", actor: awNext(s, 1).id });
      break;
    case "skip2": {
      const v1 = s.players[(((s.cur + s.dir) % n) + n) % n]!;
      const v2 = s.players[(((s.cur + s.dir * 2) % n) + n) % n]!;
      ev.push({ type: "SKIP", actor: v1.id }, { type: "SKIP", actor: v2.id });
      awStep(s, 3);
      break;
    }
    case "d2": {
      const victim = awNext(s, 0);
      awGive(s, victim, 2, rng);
      ev.push({ type: "PENALTY", actor: victim.id, n: 2 });
      awStep(s, 2);
      break;
    }
    case "d4": {
      const victim = awNext(s, 0);
      awGive(s, victim, 4, rng);
      ev.push({ type: "PENALTY", actor: victim.id, n: 4 });
      awStep(s, 2);
      break;
    }
    case "tgt-d2":
      // Needs target selection — don't step yet
      s.pendingTargetAction = "tgt-d2";
      s.pendingTargetActor = pid;
      ev.push({ type: "NEED_TARGET", actor: pid });
      break;
    case "swap":
      // Needs target selection — don't step yet
      s.pendingTargetAction = "swap";
      s.pendingTargetActor = pid;
      ev.push({ type: "NEED_TARGET", actor: pid });
      break;
    default:
      awStep(s);
  }
  return { ok: true, ev };
}

export function awTarget(s: AwState, pid: string, targetId: string, rng: Rng): Res {
  if (!s.pendingTargetAction || s.pendingTargetActor !== pid) return bad("ILLEGAL_MOVE");
  if (s.players[s.cur]?.id !== pid) return bad("NOT_YOUR_TURN");
  const actor = s.players.find(p => p.id === pid)!;
  const target = s.players.find(p => p.id === targetId);
  if (!target || targetId === pid) return bad("ILLEGAL_MOVE");

  const ev: Ev[] = [];
  const action = s.pendingTargetAction;
  s.pendingTargetAction = null; s.pendingTargetActor = null;

  if (action === "tgt-d2") {
    awGive(s, target, 2, rng);
    ev.push({ type: "PENALTY", actor: targetId, n: 2 });
    awStep(s); // next player in direction (target does NOT lose turn)
  } else {
    // swap — exchange complete hands
    const actorHand = [...actor.hand];
    const targetHand = [...target.hand];
    actor.hand = targetHand;
    target.hand = actorHand;
    ev.push({ type: "SWAP", actor: pid, targetId });
    // UNO check for both
    if (actor.hand.length === 1)  ev.push({ type: "UNO", actor: pid });
    if (target.hand.length === 1) ev.push({ type: "UNO", actor: targetId });
    awStep(s);
  }
  return { ok: true, ev };
}

export function awDraw(s: AwState, pid: string, rng: Rng): Res {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.drawn || s.pendingTargetAction) return bad("ILLEGAL_MOVE");
  const before = p.hand.length;
  awGive(s, p, 1, rng);
  const c = p.hand.length > before ? p.hand.at(-1) : undefined;
  s.drawn = c?.id ?? null;
  if (!s.drawn) awStep(s);
  return { ok: true, ev: [{ type: "DRAW", actor: pid }] };
}

export function awPass(s: AwState, pid: string): Res {
  if (s.winner || s.players[s.cur]?.id !== pid || !s.drawn) return bad("ILLEGAL_MOVE");
  s.drawn = null; awStep(s);
  return { ok: true, ev: [{ type: "PASS", actor: pid }] };
}

export function awTimeout(s: AwState, rng: Rng): Res {
  const p = s.players[s.cur]!;
  if (s.pendingTargetAction) {
    // Auto-target: pick first other player
    const target = s.players.find(x => x.id !== p.id);
    if (target) return awTarget(s, p.id, target.id, rng);
  }
  if (!s.drawn) awGive(s, p, 1, rng);
  s.drawn = null; awStep(s);
  return { ok: true, ev: [{ type: "TIMEOUT", actor: p.id }] };
}

export function awCalculateScore(s: AwState, winnerId: string): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const p of s.players) {
    if (p.id === winnerId) continue;
    for (const c of p.hand) {
      const f = awFaceOf(c.defId);
      scores[winnerId] = (scores[winnerId] ?? 0) + (f?.score ?? 0);
    }
  }
  return scores;
}

export function awBotMove(s: AwState, pid: string, rng: Rng): AwMove {
  if (s.pendingTargetAction) {
    const other = s.players.find(p => p.id !== pid);
    return { kind: "target", targetId: other?.id ?? pid };
  }
  const ids = awPlayableIds(s, pid);
  if (!ids.length) return s.drawn ? { kind: "pass" } : { kind: "draw" };
  // Prefer action cards for bot aggression
  const p = s.players.find(x => x.id === pid)!;
  const cards = ids.map(id => p.hand.find(c => c.id === id)!);
  const best = cards.sort((a, b) => {
    const fa = awFaceOf(a.defId), fb = awFaceOf(b.defId);
    return (fb?.score ?? 0) - (fa?.score ?? 0);
  })[0]!;
  const needsTarget = awFaceOf(best.defId)?.kind === "tgt-d2" || awFaceOf(best.defId)?.kind === "swap";
  return { kind: "play", cardId: best.id };
}

