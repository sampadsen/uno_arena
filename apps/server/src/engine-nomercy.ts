/**
 * UNO Show 'Em No Mercy engine — pure, no I/O.
 * 168-card deck, draw-until-playable, stacking, 7-swap, 0-pass, Mercy elimination.
 */
import { buildNoMercyDefs, nmFaceOf } from "@arena/shared";
import type { CardInstance, Rng } from "@arena/shared";

export interface NmState {
  mode: "no-mercy";
  players: { id: string; hand: CardInstance[]; eliminated: boolean; teamId: null }[];
  draw: CardInstance[];
  discard: CardInstance[];
  cur: number;
  dir: 1 | -1;
  color: string;
  drawn: string | null;
  winner: string | null;
  pending: number;      // accumulated stacking penalty
  minStack: number;     // minimum draw-amt needed to continue the stack (0 = not stacking)
  pendingTargetAction: "swap-7" | null;
  pendingTargetActor: string | null;
  rouletteTarget: string | null;
  rouletteChosenColor: string | null;
  rouletteAccum: CardInstance[];
  scores: Record<string, number>;
}

type Ev = { type: string; actor: string; defId?: string; n?: number; targetId?: string; color?: string };
type Res = { ok: true; ev: Ev[] } | { ok: false; code: string };
const bad = (code: string): Res => ({ ok: false, code });

function nmRefill(s: NmState, rng: Rng) {
  if (s.draw.length || s.discard.length < 2) return;
  const top = s.discard.pop()!;
  s.draw = rng.shuffle(s.discard); s.discard = [top];
}
function nmGive(s: NmState, p: { hand: CardInstance[] }, n: number, rng: Rng) {
  for (let i = 0; i < n; i++) { nmRefill(s, rng); const c = s.draw.pop(); if (!c) return; p.hand.push(c); }
}
function nmStep(s: NmState, k = 1) {
  const n = s.players.length;
  s.cur = (((s.cur + s.dir * k) % n) + n) % n;
}

/** Check and eliminate players with ≥25 cards. Returns eliminated IDs. */
export function nmCheckMercy(s: NmState): string[] {
  const eliminated: string[] = [];
  for (const p of s.players) {
    if (!p.eliminated && p.hand.length >= 25) {
      p.eliminated = true;
      s.draw.unshift(...p.hand); p.hand = [];
      eliminated.push(p.id);
    }
  }
  // Recalculate winner if only 1 active player left
  const active = s.players.filter(p => !p.eliminated);
  if (active.length === 1) s.winner = active[0]!.id;
  // Fix cur index if current player was eliminated
  const n = active.length;
  if (n > 0) {
    const curPlayer = s.players[s.cur];
    if (curPlayer?.eliminated) {
      // advance cur to next non-eliminated
      let tries = s.players.length;
      while (tries-- > 0) {
        nmStep(s);
        if (!s.players[s.cur]?.eliminated) break;
      }
    }
  }
  return eliminated;
}

/** Is card `c` playable on the current discard pile with given color? */
function nmFits(s: NmState, hand: CardInstance[], c: CardInstance): boolean {
  const f = nmFaceOf(c.defId);
  // During stacking: only stackable cards with equal-or-higher draw amount
  if (s.pending > 0) {
    if (!f.isStack) return false;
    return (f.drawAmt ?? 0) >= s.minStack;
  }
  // Wild cards always playable (except w4 color restriction enforced in play())
  if (f.isWild) return true;
  if (f.color === s.color) return true;
  const top = nmFaceOf(s.discard.at(-1)!.defId);
  if (f.kind === "num" && top.kind === "num" && f.value === top.value) return true;
  if (f.kind === top.kind && f.kind !== "num") return true;
  return false;
}

export function nmPlayableIds(s: NmState, pid: string): string[] {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid || p.eliminated) return [];
  if (s.pendingTargetAction) return [];
  if (s.rouletteTarget) return [];
  if (s.drawn) return p.hand.filter(c => c.id === s.drawn).map(c => c.id);
  return p.hand.filter(c => nmFits(s, p.hand, c)).map(c => c.id);
}

export function createNmGame(ids: string[], rng: Rng): NmState {
  let n = 0;
  const deck = rng.shuffle(buildNoMercyDefs().flatMap(d => Array.from({ length: d.qty }, () => ({ id: `nm${n++}`, defId: d.defId }))));
  // First discard must be a number card
  const firstIdx = deck.findIndex(c => nmFaceOf(c.defId).kind === "num");
  const first = deck.splice(firstIdx < 0 ? 0 : firstIdx, 1)[0]!;
  const players = ids.map(id => ({ id, hand: deck.splice(-7), eliminated: false, teamId: null as null }));
  const color = nmFaceOf(first.defId).color ?? "RED";
  const scores = Object.fromEntries(ids.map(id => [id, 0]));
  return { mode: "no-mercy", players, draw: deck, discard: [first], cur: 0, dir: 1, color, drawn: null, winner: null, pending: 0, minStack: 0, pendingTargetAction: null, pendingTargetActor: null, rouletteTarget: null, rouletteChosenColor: null, rouletteAccum: [], scores };
}

export function nmPlay(s: NmState, pid: string, cardId: string, chosenColor: string | undefined, targetId: string | undefined, rng: Rng): Res {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid || p.eliminated) return bad("NOT_YOUR_TURN");
  if (s.pendingTargetAction || s.rouletteTarget) return bad("ILLEGAL_MOVE");
  if (!nmPlayableIds(s, pid).includes(cardId)) return bad("ILLEGAL_MOVE");

  const card = p.hand.find(c => c.id === cardId)!;
  const f = nmFaceOf(card.defId);
  const pick = chosenColor?.toUpperCase() ?? null;
  if (f.isWild && !pick) return bad("ILLEGAL_MOVE");
  // w4 color restriction: must have no color-matching card (wilds count as matching)
  if (f.kind === "w4") {
    const hasColor = p.hand.some(c => { const cf = nmFaceOf(c.defId); return c.id !== cardId && (cf.color === s.color || cf.isWild); });
    if (hasColor) return bad("ILLEGAL_MOVE");
  }

  p.hand.splice(p.hand.indexOf(card), 1);
  s.discard.push(card);
  s.drawn = null;
  s.color = f.isWild ? pick! : f.color!;
  const ev: Ev[] = [{ type: "PLAY", actor: pid, defId: card.defId }];
  if (!p.hand.length) { s.winner = pid; return { ok: true, ev }; }
  if (p.hand.length === 1) ev.push({ type: "UNO", actor: pid });

  const n = s.players.length;

  // 7-swap
  if (f.kind === "num" && f.value === 7) {
    s.pendingTargetAction = "swap-7"; s.pendingTargetActor = pid;
    ev.push({ type: "NEED_TARGET", actor: pid });
    return { ok: true, ev };
  }
  // 0-pass: all hands rotate
  if (f.kind === "num" && f.value === 0) {
    const hands = s.players.map(pl => [...pl.hand]);
    for (let i = 0; i < s.players.length; i++) {
      const nextIdx = (((i + s.dir) % n) + n) % n;
      s.players[nextIdx]!.hand = hands[i]!;
    }
    ev.push({ type: "PASS_ALL", actor: pid });
    nmStep(s);
    return { ok: true, ev };
  }

  // Stacking draw cards
  if (f.isStack && f.drawAmt) {
    s.pending += f.drawAmt;
    s.minStack = f.drawAmt;
    // Check if next player can stack
    nmStep(s);
    const victim = s.players[s.cur]!;
    const canStack = victim.hand.some(c => { const cf = nmFaceOf(c.defId); return cf.isStack && (cf.drawAmt ?? 0) >= f.drawAmt!; });
    if (!canStack) {
      nmGive(s, victim, s.pending, rng);
      ev.push({ type: "PENALTY", actor: victim.id, n: s.pending });
      s.pending = 0; s.minStack = 0;
      nmStep(s); // victim loses turn
      const elim = nmCheckMercy(s);
      elim.forEach(id => ev.push({ type: "ELIMINATED", actor: id }));
    }
    return { ok: true, ev };
  }

  // Reverse
  if (f.kind === "rev") {
    s.dir = (s.dir * -1) as 1 | -1;
    nmStep(s, n === 2 ? 2 : 1);
    ev.push({ type: "REVERSE", actor: pid });
    return { ok: true, ev };
  }

  // Wild Reverse Draw 4
  if (f.kind === "wrd4") {
    s.dir = (s.dir * -1) as 1 | -1;
    if (n === 2) {
      // 2 player: other player skips; current player draws 4
      nmGive(s, p, 4, rng);
      ev.push({ type: "PENALTY", actor: pid, n: 4 });
      nmStep(s, 2);
    } else {
      nmStep(s);
      const victim = s.players[s.cur]!;
      nmGive(s, victim, 4, rng);
      ev.push({ type: "PENALTY", actor: victim.id, n: 4 });
      nmStep(s);
    }
    nmCheckMercy(s).forEach(id => ev.push({ type: "ELIMINATED", actor: id }));
    return { ok: true, ev };
  }

  // Skip
  if (f.kind === "skip") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    ev.push({ type: "SKIP", actor: victim.id });
    nmStep(s, 2);
    return { ok: true, ev };
  }

  // Skip All (colored skipall)
  if (f.kind === "skipall") {
    for (let i = 1; i < n; i++) {
      const skipped = s.players[(((s.cur + s.dir * i) % n) + n) % n]!;
      ev.push({ type: "SKIP", actor: skipped.id });
    }
    // current player goes again — don't step
    return { ok: true, ev };
  }

  // Wild Color Roulette
  if (f.kind === "roulette") {
    if (!targetId) return bad("ILLEGAL_MOVE");
    const target = s.players.find(pl => pl.id === targetId);
    if (!target) return bad("ILLEGAL_MOVE");
    // Target must choose a color in a follow-up intent (game:target carries the chosen color)
    s.rouletteTarget = targetId;
    s.rouletteChosenColor = null;
    s.rouletteAccum = [];
    ev.push({ type: "NEED_TARGET", actor: pid, targetId });
    nmStep(s, 2); // skip roulette victim's turn
    return { ok: true, ev };
  }

  // Discard All (discard player's own cards of matching color)
  if (f.kind === "discardall") {
    const removed = p.hand.filter(c => nmFaceOf(c.defId).color === f.color);
    p.hand = p.hand.filter(c => !removed.includes(c));
    s.discard.push(...removed);
    ev.push({ type: "DISCARD_COLOR", actor: pid, n: removed.length });
    if (!p.hand.length) { s.winner = pid; return { ok: true, ev }; }
    nmStep(s);
    return { ok: true, ev };
  }

  // Wild (plain)
  if (f.kind === "wild") { nmStep(s); return { ok: true, ev }; }

  nmStep(s);
  return { ok: true, ev };
}

/** Start/continue Wild Color Roulette: target chooses color, then we draw. */
export function nmRoulette(s: NmState, pid: string, chosenColor: string, rng: Rng): Res {
  if (!s.rouletteTarget || s.rouletteTarget !== pid) return bad("ILLEGAL_MOVE");
  s.rouletteChosenColor = chosenColor.toUpperCase();
  const ev: Ev[] = [{ type: "ROULETTE_COLOR", actor: pid, color: s.rouletteChosenColor }];
  const target = s.players.find(p => p.id === pid)!;
  // Draw until chosen color appears (wilds don't count)
  let safety = 0;
  while (safety++ < 500) {
    nmRefill(s, rng);
    const c = s.draw.pop();
    if (!c) break;
    s.rouletteAccum.push(c);
    const cf = nmFaceOf(c.defId);
    if (!cf.isWild && cf.color === s.rouletteChosenColor) break;
  }
  target.hand.push(...s.rouletteAccum);
  ev.push({ type: "PENALTY", actor: pid, n: s.rouletteAccum.length });
  s.rouletteTarget = null; s.rouletteChosenColor = null; s.rouletteAccum = [];
  nmCheckMercy(s).forEach(id => ev.push({ type: "ELIMINATED", actor: id }));
  return { ok: true, ev };
}

export function nmTarget(s: NmState, pid: string, targetId: string, rng: Rng): Res {
  if (!s.pendingTargetAction || s.pendingTargetActor !== pid) return bad("ILLEGAL_MOVE");
  const actor = s.players.find(p => p.id === pid)!;
  const target = s.players.find(p => p.id === targetId);
  if (!target || targetId === pid || target.eliminated) return bad("ILLEGAL_MOVE");

  const ev: Ev[] = [];
  s.pendingTargetAction = null; s.pendingTargetActor = null;
  // Swap hands (7-swap)
  const actorHand = [...actor.hand]; actor.hand = [...target.hand]; target.hand = actorHand;
  ev.push({ type: "SWAP", actor: pid, targetId });
  if (actor.hand.length === 1)  ev.push({ type: "UNO", actor: pid });
  if (target.hand.length === 1) ev.push({ type: "UNO", actor: targetId });
  nmStep(s);
  return { ok: true, ev };
}

export function nmDraw(s: NmState, pid: string, rng: Rng): Res {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid || p.eliminated) return bad("NOT_YOUR_TURN");
  if (s.pendingTargetAction || s.rouletteTarget) return bad("ILLEGAL_MOVE");
  // If stacking: take the full pending
  if (s.pending > 0) {
    nmGive(s, p, s.pending, rng);
    const ev: Ev[] = [{ type: "PENALTY", actor: pid, n: s.pending }];
    s.pending = 0; s.minStack = 0; s.drawn = null; nmStep(s);
    nmCheckMercy(s).forEach(id => ev.push({ type: "ELIMINATED", actor: id }));
    return { ok: true, ev };
  }
  // No Mercy draw-until-playable
  const ev: Ev[] = [];
  let drew = 0;
  let safety = 0;
  while (safety++ < 200) {
    nmRefill(s, rng);
    const c = s.draw.pop();
    if (!c) { nmStep(s); return { ok: true, ev: [{ type: "DRAW", actor: pid }] }; }
    p.hand.push(c); drew++;
    if (nmFits(s, p.hand, c)) { s.drawn = c.id; break; }
  }
  ev.push({ type: "DRAW", actor: pid, n: drew });
  nmCheckMercy(s).forEach(id => ev.push({ type: "ELIMINATED", actor: id }));
  return { ok: true, ev };
}

export function nmPass(s: NmState, pid: string): Res {
  if (s.winner || s.players[s.cur]?.id !== pid || !s.drawn) return bad("ILLEGAL_MOVE");
  s.drawn = null; nmStep(s);
  return { ok: true, ev: [{ type: "PASS", actor: pid }] };
}

export function nmTimeout(s: NmState, rng: Rng): Res {
  const p = s.players[s.cur]!;
  if (s.pendingTargetAction) {
    const other = s.players.find(x => x.id !== p.id && !x.eliminated);
    if (other) return nmTarget(s, p.id, other.id, rng);
  }
  if (s.rouletteTarget === p.id) {
    return nmRoulette(s, p.id, "RED", rng);
  }
  if (s.pending > 0) return nmDraw(s, p.id, rng);
  if (!s.drawn) return nmDraw(s, p.id, rng);
  s.drawn = null; nmStep(s);
  return { ok: true, ev: [{ type: "TIMEOUT", actor: p.id }] };
}

export function nmCalculateScore(s: NmState, winnerId: string, eliminatedThisHand: string[]): Record<string, number> {
  const delta: Record<string, number> = { [winnerId]: 0 };
  for (const p of s.players) {
    if (p.id === winnerId) continue;
    for (const c of p.hand) {
      delta[winnerId] = (delta[winnerId] ?? 0) + (nmFaceOf(c.defId).score ?? 0);
    }
  }
  // 250 bonus per eliminated player
  delta[winnerId] = (delta[winnerId] ?? 0) + eliminatedThisHand.length * 250;
  return delta;
}

export type NmMove =
  | { kind: "play"; cardId: string; color?: string; targetId?: string }
  | { kind: "draw" }
  | { kind: "pass" }
  | { kind: "target"; targetId: string }
  | { kind: "roulette"; color: string };

export function nmBotMove(s: NmState, pid: string, rng: Rng): NmMove {
  if (s.pendingTargetAction) {
    const other = s.players.find(p => p.id !== pid && !p.eliminated);
    return { kind: "target", targetId: other?.id ?? pid };
  }
  if (s.rouletteTarget === pid) return { kind: "roulette", color: "RED" };
  const ids = nmPlayableIds(s, pid);
  if (!ids.length) return s.drawn ? { kind: "pass" } : { kind: "draw" };
  const p = s.players.find(x => x.id === pid)!;
  const cards = ids.map(id => p.hand.find(c => c.id === id)!);
  // Prioritize by score (actions > numbers)
  const best = cards.sort((a, b) => (nmFaceOf(b.defId).score ?? 0) - (nmFaceOf(a.defId).score ?? 0))[0]!;
  const f = nmFaceOf(best.defId);
  const needsColor = f.isWild;
  const color = needsColor ? (["RED","YELLOW","GREEN","BLUE"] as const)[Math.floor(rng.next() * 4)]! : undefined;
  const needsTarget = f.kind === "roulette" || f.kind === "wrd4";
  const targetId = needsTarget ? (s.players.find(pl => pl.id !== pid && !pl.eliminated)?.id) : undefined;
  return { kind: "play", cardId: best.id, ...(color ? { color } : {}), ...(targetId ? { targetId } : {}) };
}

