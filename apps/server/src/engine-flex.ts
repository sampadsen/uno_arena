/**
 * UNO Flex game engine — pure functions, no I/O.
 * Power Cards: GREEN=flex available, RED=flex unavailable.
 * Flip-icon number cards (3,6,8): playing one MUST flip your own power card.
 * Wild Draw Four (regular): restricted + challenge mechanic.
 */
import { randomInt } from "node:crypto";
import {
  FX_COLORS, fxFaceOf, buildFlexDefs,
} from "@arena/shared";
import type { FxFace } from "@arena/shared";
import type { CardInstance } from "@arena/shared";
import type { Rng } from "@arena/shared";

// ─── State ────────────────────────────────────────────────────────────────────
export interface FxState {
  mode: "flex";
  players: { id: string; hand: CardInstance[]; eliminated: boolean }[];
  draw: CardInstance[];
  discard: CardInstance[];
  cur: number;
  dir: 1 | -1;
  color: string;          // current play color (uppercase)
  drawn: string | null;   // card id if player drew and may play it
  winner: string | null;
  powerCards: Record<string, "GREEN" | "RED">;  // playerId → power state
  pendingChallenge: {
    actor: string;         // who played wild-d4
    cardId: string;        // the card that was played
    handSnapshot: CardInstance[]; // actor's hand BEFORE playing (for reveal)
    prevColor: string;     // color before the wild was played
  } | null;
  pendingTargetAction: "wild-tgt-d2" | "wild-alldraw" | null;
  pendingTargetActor: string | null;
  pendingColorActor: string | null;   // who needs to pick a color
  scores: Record<string, number>;
  pending: number;         // compat (unused in flex, always 0)
}

export type FxEv = { type: string; actor: string; defId?: string; n?: number };
export type FxRes = { ok: true; ev: FxEv[] } | { ok: false; code: string };
const bad = (code: string): FxRes => ({ ok: false, code });

// ─── Deck ─────────────────────────────────────────────────────────────────────
function buildFxDeck(rng: Rng): CardInstance[] {
  const defs = buildFlexDefs();
  let n = 0;
  const cards = defs.flatMap(d =>
    Array.from({ length: d.qty }, () => ({ id: `fx${n++}`, defId: d.defId }))
  );
  return rng.shuffle(cards);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const stepFx = (s: FxState, k = 1) => {
  const n = s.players.length;
  s.cur = (((s.cur + s.dir * k) % n) + n) % n;
};
function refillFx(s: FxState, rng: Rng) {
  if (s.draw.length || s.discard.length < 2) return;
  const top = s.discard.pop()!;
  s.draw = rng.shuffle(s.discard);
  s.discard = [top];
}
function giveFx(s: FxState, p: { hand: CardInstance[] }, n: number, rng: Rng) {
  for (let i = 0; i < n; i++) {
    refillFx(s, rng);
    const c = s.draw.pop();
    if (!c) return;
    p.hand.push(c);
  }
}

/** Flip a player's power card: GREEN→RED or RED→GREEN */
function flipPower(s: FxState, pid: string): "GREEN" | "RED" {
  s.powerCards[pid] = s.powerCards[pid] === "GREEN" ? "RED" : "GREEN";
  return s.powerCards[pid]!;
}

/** After any flex use, check if ALL power cards are RED → reset all to GREEN */
function checkAllRed(s: FxState): FxEv[] {
  if (Object.values(s.powerCards).every(v => v === "RED")) {
    for (const pid of Object.keys(s.powerCards)) s.powerCards[pid] = "GREEN";
    return [{ type: "POWER_RESET", actor: "all" }];
  }
  return [];
}

// ─── Playability ──────────────────────────────────────────────────────────────

/** Does card fit on regular side (normal matching rules)? */
function fxFitsRegular(s: FxState, f: FxFace): boolean {
  if (f.isWild) return true; // wilds always playable on regular side
  const topCard = s.discard.at(-1)!;
  const tf = fxFaceOf(topCard.defId);
  if (!tf) return false;
  if (f.color && f.color === s.color) return true;
  if (tf.kind === f.kind) return true;
  if (f.kind === "num" && tf.kind === "num" && f.value === tf.value) return true;
  return false;
}

/** Does card fit on FLEX side (player can use it if powerCard=GREEN)?
 *  Flex-side color = the paired color of the card.
 *  For flex action cards: flex color is the paired color; also matches by kind.
 *  For wild flex cards: always playable on flex side. */
function fxFitsFlexSide(s: FxState, f: FxFace): boolean {
  if (!f.isFlex) return false;
  if (f.isWild) return true; // flex wilds always fit on flex side
  // Flex action card: flex side uses flexColor
  if (f.flexColor && f.flexColor === s.color) return true;
  // also can be played if its kind matches top (flex side is a matching rule upgrade)
  const topCard = s.discard.at(-1)!;
  const tf = fxFaceOf(topCard.defId);
  if (tf && tf.kind === f.kind) return true;
  return false;
}

/** All regular-playable card IDs for pid */
export function fxPlayableIds(s: FxState, pid: string): string[] {
  if (s.winner) return [];
  const p = s.players[s.cur];
  if (!p || p.id !== pid) return [];
  const hand = s.drawn ? p.hand.filter(c => c.id === s.drawn) : p.hand;
  return hand
    .filter(c => {
      const f = fxFaceOf(c.defId);
      return f && fxFitsRegular(s, f);
    })
    .map(c => c.id);
}

/** Flex-side playable IDs (only cards that can be played on flex side, requires GREEN power) */
export function fxFlexPlayableIds(s: FxState, pid: string): string[] {
  if (s.winner) return [];
  const p = s.players[s.cur];
  if (!p || p.id !== pid) return [];
  if (s.powerCards[pid] !== "GREEN") return [];
  const hand = s.drawn ? p.hand.filter(c => c.id === s.drawn) : p.hand;
  return hand
    .filter(c => {
      const f = fxFaceOf(c.defId);
      return f && f.isFlex && fxFitsFlexSide(s, f);
    })
    .map(c => c.id);
}

// ─── Game creation ────────────────────────────────────────────────────────────
export function createFxGame(ids: string[], rng: Rng): FxState {
  const deck = buildFxDeck(rng);
  // First discard: must be a number card
  const firstIdx = deck.findIndex(c => {
    const f = fxFaceOf(c.defId);
    return f && f.kind === "num";
  });
  const first = deck.splice(firstIdx, 1)[0]!;
  const players = ids.map(id => ({ id, hand: deck.splice(-7), eliminated: false }));
  const powerCards: Record<string, "GREEN" | "RED"> = {};
  for (const id of ids) powerCards[id] = "GREEN";
  const startColor = (fxFaceOf(first.defId)?.color ?? "RED").toUpperCase();
  return {
    mode: "flex",
    players, draw: deck, discard: [first],
    cur: Math.floor(rng.next() * ids.length), dir: 1,
    color: startColor,
    drawn: null, winner: null,
    powerCards, pendingChallenge: null,
    pendingTargetAction: null, pendingTargetActor: null, pendingColorActor: null,
    scores: Object.fromEntries(ids.map(id => [id, 0])),
    pending: 0,
  };
}

// ─── Play (regular side) ──────────────────────────────────────────────────────
export function fxPlay(
  s: FxState, pid: string, cardId: string,
  chosenColor: string | undefined, rng: Rng
): FxRes {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.pendingChallenge) return bad("PENDING_CHALLENGE");
  if (!fxPlayableIds(s, pid).includes(cardId)) return bad("ILLEGAL_MOVE");

  const card = p.hand.find(c => c.id === cardId)!;
  const f = fxFaceOf(card.defId)!;
  const col = chosenColor?.toUpperCase();
  const needsColor = f.isWild;
  if (needsColor && (!col || !FX_COLORS.map(c => c.toUpperCase()).includes(col))) return bad("NEED_COLOR");

  const ev: FxEv[] = [{ type: "PLAY", actor: pid, defId: card.defId }];

  // Remove from hand
  p.hand.splice(p.hand.indexOf(card), 1);
  s.drawn = null;

  // ── Wild Draw Four (regular): restriction check + challenge flow ──
  if (f.kind === "wild-d4") {
    // Check restriction: player must have no matching-color card (wilds count as match)
    const hasColorMatch = p.hand.some(c => {
      const cf = fxFaceOf(c.defId);
      return cf && (cf.color === s.color || cf.isWild);
    });
    if (hasColorMatch) {
      // Technically illegal but we let it be played; store for challenge
      // (some rule variants allow it; we keep it as challengeable)
    }
    // Snapshot hand before playing (for reveal during challenge)
    const handSnap = [...p.hand];
    const prevColor = s.color;
    s.discard.push(card);
    if (!col) return bad("NEED_COLOR");
    s.color = col;
    // Set pending challenge — next player decides
    s.pendingChallenge = { actor: pid, cardId: card.id, handSnapshot: handSnap, prevColor };
    if (p.hand.length === 0) { s.winner = pid; s.pendingChallenge = null; }
    else if (p.hand.length === 1) ev.push({ type: "UNO", actor: pid });
    return { ok: true, ev };
  }

  // Push to discard
  s.discard.push(card);
  if (!p.hand.length) { s.winner = pid; return { ok: true, ev }; }
  if (p.hand.length === 1) ev.push({ type: "UNO", actor: pid });

  const n = s.players.length;

  // ── Flip-icon number card: playing player MUST flip their own power card ──
  if (f.kind === "num" && f.hasFlipIcon) {
    flipPower(s, pid);
    ev.push({ type: "POWER_FLIP", actor: pid });
    ev.push(...checkAllRed(s));
  }

  // ── Wild All Flip: all players flip; then it's a wild (need color) ──
  if (f.kind === "allflip") {
    for (const pl of s.players) {
      flipPower(s, pl.id);
      ev.push({ type: "POWER_FLIP", actor: pl.id });
    }
    // No "all red" reset needed here because we just flipped all simultaneously
    s.color = col!;
    stepFx(s);
    return { ok: true, ev };
  }

  // ── Wild Target Draw 2 (regular side): just a wild, choose color ──
  if (f.kind === "wild-tgt-d2") {
    s.color = col!;
    stepFx(s);
    return { ok: true, ev };
  }

  // ── Wild All Draw (regular side): just a wild, choose color ──
  if (f.kind === "wild-alldraw") {
    s.color = col!;
    stepFx(s);
    return { ok: true, ev };
  }

  // ── Standard actions ──
  s.color = needsColor ? col! : f.color!;

  if (f.kind === "num") {
    stepFx(s);
    return { ok: true, ev };
  }
  if (f.kind === "skip") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    ev.push({ type: "SKIP", actor: victim.id });
    stepFx(s, 2);
    return { ok: true, ev };
  }
  if (f.kind === "rev") {
    s.dir = (s.dir * -1) as 1 | -1;
    stepFx(s, n === 2 ? 2 : 1);
    return { ok: true, ev };
  }
  if (f.kind === "d2") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    giveFx(s, victim, 2, rng);
    ev.push({ type: "PENALTY", actor: victim.id, n: 2 });
    stepFx(s, 2);
    return { ok: true, ev };
  }

  // flex actions on REGULAR side
  if (f.kind === "fskip") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    ev.push({ type: "SKIP", actor: victim.id });
    stepFx(s, 2);
    return { ok: true, ev };
  }
  if (f.kind === "frev") {
    s.dir = (s.dir * -1) as 1 | -1;
    stepFx(s, n === 2 ? 2 : 1);
    return { ok: true, ev };
  }
  if (f.kind === "fd2") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    giveFx(s, victim, 2, rng);
    ev.push({ type: "PENALTY", actor: victim.id, n: 2 });
    stepFx(s, 2);
    return { ok: true, ev };
  }

  stepFx(s);
  return { ok: true, ev };
}

// ─── Play (flex side) ─────────────────────────────────────────────────────────
export function fxPlayFlex(
  s: FxState, pid: string, cardId: string,
  chosenColor: string | undefined, targetId: string | undefined, rng: Rng
): FxRes {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.powerCards[pid] !== "GREEN") return bad("POWER_UNAVAILABLE");
  if (s.pendingChallenge) return bad("PENDING_CHALLENGE");

  const flexIds = fxFlexPlayableIds(s, pid);
  if (!flexIds.includes(cardId)) return bad("ILLEGAL_MOVE");

  const card = p.hand.find(c => c.id === cardId)!;
  const f = fxFaceOf(card.defId)!;
  const col = chosenColor?.toUpperCase();
  const needsColor = f.isWild;
  if (needsColor && (!col || !FX_COLORS.map(c => c.toUpperCase()).includes(col))) return bad("NEED_COLOR");

  const ev: FxEv[] = [{ type: "PLAY_FLEX", actor: pid, defId: card.defId }];
  p.hand.splice(p.hand.indexOf(card), 1);
  s.drawn = null;

  // The continuing color after a flex action card is the REGULAR-SIDE color of the card
  // (the card's color property in fxFaceOf), not the flex side color
  const continuingColor = needsColor ? col! : f.color!;

  // Push to discard
  s.discard.push(card);

  // Flip the actor's power card
  flipPower(s, pid);
  ev.push({ type: "POWER_FLIP", actor: pid });

  if (!p.hand.length) {
    s.winner = pid;
    ev.push(...checkAllRed(s));
    return { ok: true, ev };
  }
  if (p.hand.length === 1) ev.push({ type: "UNO", actor: pid });

  s.color = continuingColor;
  const n = s.players.length;
  const others = s.players.filter((_, i) => i !== s.cur);

  // ── Flex Draw Two: every OTHER player draws 1; next does NOT lose turn ──
  if (f.kind === "fd2") {
    for (const other of others) {
      giveFx(s, other, 1, rng);
      ev.push({ type: "PENALTY", actor: other.id, n: 1 });
    }
    stepFx(s);
    ev.push(...checkAllRed(s));
    return { ok: true, ev };
  }

  // ── Flex Reverse: Reverse + Skip first in new direction ──
  if (f.kind === "frev") {
    s.dir = (s.dir * -1) as 1 | -1;
    // Skip the first player in the new direction
    const skipped = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    ev.push({ type: "SKIP", actor: skipped.id });
    stepFx(s, 2); // skip one after reversing
    ev.push(...checkAllRed(s));
    return { ok: true, ev };
  }

  // ── Flex Skip: Skip All — all others skip, turn stays with current player ──
  if (f.kind === "fskip") {
    for (const other of others) ev.push({ type: "SKIP", actor: other.id });
    // Don't step — current player goes again
    ev.push(...checkAllRed(s));
    return { ok: true, ev };
  }

  // ── Flex Wild Target Draw 2: choose target, target draws 2, play continues ──
  if (f.kind === "wild-tgt-d2") {
    if (!targetId) {
      // Need target selection
      s.pendingTargetAction = "wild-tgt-d2";
      s.pendingTargetActor = pid;
      s.color = col!;
      return { ok: true, ev };
    }
    const target = s.players.find(pl => pl.id === targetId);
    if (!target || target.id === pid) return bad("ILLEGAL_MOVE");
    giveFx(s, target, 2, rng);
    ev.push({ type: "PENALTY", actor: target.id, n: 2 });
    s.color = col!;
    stepFx(s);
    ev.push(...checkAllRed(s));
    return { ok: true, ev };
  }

  // ── Flex Wild All Draw: every other player draws 2, next does NOT lose turn ──
  if (f.kind === "wild-alldraw") {
    for (const other of others) {
      giveFx(s, other, 2, rng);
      ev.push({ type: "PENALTY", actor: other.id, n: 2 });
    }
    s.color = col!;
    stepFx(s);
    ev.push(...checkAllRed(s));
    return { ok: true, ev };
  }

  // ── Flex Wild Draw Four: choose target, target draws 4, play continues ──
  if (f.kind === "wild-d4") {
    if (!targetId) {
      s.pendingTargetAction = "wild-tgt-d2"; // reuse target pending mechanism
      s.pendingTargetActor = pid;
      s.color = col!;
      return { ok: true, ev };
    }
    const target = s.players.find(pl => pl.id === targetId);
    if (!target || target.id === pid) return bad("ILLEGAL_MOVE");
    giveFx(s, target, 4, rng);
    ev.push({ type: "PENALTY", actor: target.id, n: 4 });
    s.color = col!;
    stepFx(s);
    ev.push(...checkAllRed(s));
    return { ok: true, ev };
  }

  stepFx(s);
  ev.push(...checkAllRed(s));
  return { ok: true, ev };
}

// ─── Target selection (for pending target actions) ───────────────────────────
export function fxTarget(s: FxState, pid: string, targetId: string, rng: Rng): FxRes {
  if (!s.pendingTargetAction || s.pendingTargetActor !== pid) return bad("ILLEGAL_MOVE");
  const target = s.players.find(pl => pl.id === targetId);
  if (!target || target.id === pid) return bad("ILLEGAL_MOVE");

  const ev: FxEv[] = [];
  const drawAmt = s.pendingTargetAction === "wild-tgt-d2" ? 2 : 4;
  giveFx(s, target, drawAmt, rng);
  ev.push({ type: "PENALTY", actor: target.id, n: drawAmt });
  s.pendingTargetAction = null;
  s.pendingTargetActor = null;
  stepFx(s);
  ev.push(...checkAllRed(s));
  return { ok: true, ev };
}

// ─── Challenge (Wild Draw Four regular) ──────────────────────────────────────
export function fxChallenge(s: FxState, challengerId: string, rng: Rng): FxRes {
  if (!s.pendingChallenge) return bad("ILLEGAL_MOVE");
  const { actor, handSnapshot, prevColor } = s.pendingChallenge;
  const challenger = s.players.find(p => p.id === challengerId)!;
  const ev: FxEv[] = [{ type: "CHALLENGE", actor: challengerId }];

  // Did the actor have a card matching prevColor before playing?
  const hadMatch = handSnapshot.some(c => {
    const f = fxFaceOf(c.defId);
    return f && (f.color === prevColor || f.isWild);
  });

  s.pendingChallenge = null;

  if (hadMatch) {
    // Actor was lying — actor draws 4, challenger takes nothing
    const actorP = s.players.find(p => p.id === actor)!;
    giveFx(s, actorP, 4, rng);
    ev.push({ type: "PENALTY", actor, n: 4 });
    ev.push({ type: "CHALLENGE_WIN", actor: challengerId });
    // Challenger does NOT lose turn — step to challenger
    s.cur = s.players.findIndex(p => p.id === challengerId);
  } else {
    // Actor was innocent — challenger draws 6 and loses turn
    giveFx(s, challenger, 6, rng);
    ev.push({ type: "PENALTY", actor: challengerId, n: 6 });
    ev.push({ type: "CHALLENGE_FAIL", actor: challengerId });
    stepFx(s, 2); // skip challenger
  }
  return { ok: true, ev };
}

/** Accept W4 penalty without challenge: draw 4 and lose turn */
export function fxAccept(s: FxState, pid: string, rng: Rng): FxRes {
  if (!s.pendingChallenge) return bad("ILLEGAL_MOVE");
  const p = s.players.find(pl => pl.id === pid)!;
  const ev: FxEv[] = [{ type: "ACCEPT", actor: pid }];
  giveFx(s, p, 4, rng);
  ev.push({ type: "PENALTY", actor: pid, n: 4 });
  s.pendingChallenge = null;
  stepFx(s, 2); // skip the accepting player
  return { ok: true, ev };
}

// ─── Draw ─────────────────────────────────────────────────────────────────────
export function fxDraw(s: FxState, pid: string, rng: Rng): FxRes {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.drawn) return bad("ILLEGAL_MOVE");
  const before = p.hand.length;
  giveFx(s, p, 1, rng);
  const c = p.hand.length > before ? p.hand.at(-1) : undefined;
  const f = c ? fxFaceOf(c.defId) : null;
  if (c && f && fxFitsRegular(s, f)) s.drawn = c.id;
  else stepFx(s);
  return { ok: true, ev: [{ type: "DRAW", actor: pid }] };
}

// ─── Pass ─────────────────────────────────────────────────────────────────────
export function fxPass(s: FxState, pid: string): FxRes {
  if (s.winner || s.players[s.cur]?.id !== pid || !s.drawn) return bad("ILLEGAL_MOVE");
  s.drawn = null; stepFx(s);
  return { ok: true, ev: [{ type: "PASS", actor: pid }] };
}

// ─── Timeout ──────────────────────────────────────────────────────────────────
export function fxTimeout(s: FxState, rng: Rng): FxRes {
  const p = s.players[s.cur]!;
  if (!s.drawn) giveFx(s, p, 1, rng);
  if (s.pendingChallenge) {
    // Auto-accept
    giveFx(s, p, 4, rng);
    s.pendingChallenge = null;
    stepFx(s, 2);
  } else {
    s.drawn = null; stepFx(s);
  }
  return { ok: true, ev: [{ type: "TIMEOUT", actor: p.id }] };
}

// ─── Score calculation ────────────────────────────────────────────────────────
export function fxCalculateScore(s: FxState, winnerId: string): number {
  let total = 0;
  for (const p of s.players) {
    if (p.id === winnerId) continue;
    for (const c of p.hand) {
      const f = fxFaceOf(c.defId);
      total += f?.score ?? 0;
    }
  }
  return total;
}

// ─── Bot AI ───────────────────────────────────────────────────────────────────
export function fxBotMove(s: FxState, pid: string, rng: Rng): {
  kind: "play" | "flex" | "draw" | "pass" | "challenge" | "accept";
  cardId?: string; color?: string; targetId?: string;
} {
  if (s.pendingChallenge) {
    // Bot always accepts (simple AI)
    return { kind: "accept" };
  }
  const p = s.players.find(x => x.id === pid)!;
  const regularIds = fxPlayableIds(s, pid);
  const flexIds = fxFlexPlayableIds(s, pid);

  if (!regularIds.length && !flexIds.length) {
    return s.drawn ? { kind: "pass" } : { kind: "draw" };
  }

  // Prefer regular if available, flex otherwise
  const ids = regularIds.length ? regularIds : flexIds;
  const isFlex = !regularIds.length && flexIds.length > 0;

  const tally: Record<string, number> = {};
  for (const c of p.hand) {
    const f = fxFaceOf(c.defId);
    if (f?.color) tally[f.color] = (tally[f.color] ?? 0) + 1;
  }
  const best = ids.map(id => p.hand.find(c => c.id === id)!).map(c => {
    const f = fxFaceOf(c.defId)!;
    const sc = f.isWild ? 0 : f.kind === "num" ? (2 + (tally[f.color!] ?? 0) * 0.1) : 3;
    return { c, sc: sc + rng.next() * 0.05 };
  }).sort((a, b) => b.sc - a.sc)[0]!.c;

  const topColor = (Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0])
    ?? FX_COLORS[Math.floor(rng.next() * 4)]!.toUpperCase();
  const f = fxFaceOf(best.defId)!;
  const needsColor = f.isWild;
  const otherPlayers = s.players.filter(pl => pl.id !== pid);
  const targetId = otherPlayers[Math.floor(rng.next() * otherPlayers.length)]?.id;

  return {
    kind: isFlex ? "flex" : "play",
    cardId: best.id,
    ...(needsColor ? { color: topColor } : {}),
    ...(targetId ? { targetId } : {}),
  };
}
