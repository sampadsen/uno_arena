/**
 * UNO Flip game engine — pure functions, no I/O.
 * Two-sided deck: LIGHT and DARK.
 * When a Flip card is played, the entire deck flips to the other side.
 */
import {
  FP_LIGHT_COLORS, FP_DARK_COLORS, FP_COLOR_PAIR,
  buildFlipDefs, fpFaceOf, fpScore,
} from "@arena/shared";
import type { FpFace } from "@arena/shared";
import type { CardInstance } from "@arena/shared";
import type { Rng } from "@arena/shared";

// ─── State ────────────────────────────────────────────────────────────────────
export interface FpState {
  mode: "flip";
  players: { id: string; hand: CardInstance[]; eliminated: boolean }[];
  draw: CardInstance[];
  discard: CardInstance[];
  side: "LIGHT" | "DARK";
  cur: number;
  dir: 1 | -1;
  color: string;          // current color (uppercase, matches the active side)
  drawn: string | null;
  winner: string | null;
  pendingChallenge: {
    type: "wd2" | "wdc";
    challengerId: string;   // who may challenge (the NEXT player)
    actorId: string;        // who played the wild
    handSnapshot: CardInstance[]; // actor's hand BEFORE playing the wild
    colorBeforeWild: string;      // the color that was active BEFORE the wild was played
  } | null;
  pendingWdcDraw: {        // Wild Draw Color: draw until color found
    targetId: string;
    chosenColor: string;
  } | null;
  scores: Record<string, number>;
  pending: number;         // compat (unused, always 0)
}

export type FpEv = { type: string; actor: string; defId?: string; n?: number };
export type FpRes = { ok: true; ev: FpEv[] } | { ok: false; code: string };
const bad = (code: string): FpRes => ({ ok: false, code });

// ─── Deck ─────────────────────────────────────────────────────────────────────
function buildFpDeck(rng: Rng): CardInstance[] {
  const defs = buildFlipDefs();
  let n = 0;
  const cards = defs.flatMap(d =>
    Array.from({ length: d.qty }, () => ({ id: `fp${n++}`, defId: d.defId }))
  );
  return rng.shuffle(cards);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const stepFp = (s: FpState, k = 1) => {
  const n = s.players.length;
  s.cur = (((s.cur + s.dir * k) % n) + n) % n;
};
function refillFp(s: FpState, rng: Rng) {
  if (s.draw.length || s.discard.length < 2) return;
  const top = s.discard.pop()!;
  s.draw = rng.shuffle(s.discard);
  s.discard = [top];
}
function giveFp(s: FpState, p: { hand: CardInstance[] }, n: number, rng: Rng) {
  for (let i = 0; i < n; i++) {
    refillFp(s, rng);
    const c = s.draw.pop();
    if (!c) return;
    p.hand.push(c);
  }
}

/** Valid colors for the current side */
function validColors(side: "LIGHT" | "DARK"): string[] {
  if (side === "LIGHT") return FP_LIGHT_COLORS.map(c => c.toUpperCase());
  return FP_DARK_COLORS.map(c => c.toUpperCase());
}

// ─── Playability ──────────────────────────────────────────────────────────────

/**
 * Core fit check for a single card against the current game state.
 *
 * UNO Flip playability rules:
 *  - Wild cards (wild-l, wild-d, flip*) → always playable (wild-l/d have extra restriction checked separately)
 *  - Non-wild: playable if  (a) color matches current color, OR
 *                           (b) kind matches top-discard kind AND value matches for number cards
 */
function fpFits(s: FpState, card: CardInstance): boolean {
  const f = fpFaceOf(card.defId, s.side);
  if (!f) return false;

  // Wild Draw Two (wd2) and Wild Draw Color (wdc) are restricted wilds —
  // their extra "no matching color in hand" restriction is enforced in
  // fpPlayableIds (not here, so we can read the full hand there).
  if (f.isWild) return true;

  // (a) Color match
  if (f.color === s.color) return true;

  // (b) Kind + value match against top of discard
  const top = s.discard.at(-1);
  if (!top) return false;
  const tf = fpFaceOf(top.defId, s.side);
  if (!tf) return false;

  // Same action kind (skip, rev, d1, d5, skipall, flip) → playable
  if (tf.kind === f.kind && f.kind !== "num") return true;

  // Number cards: same kind AND same value
  if (tf.kind === "num" && f.kind === "num" && tf.value === f.value) return true;

  return false;
}

/** Wild Draw Two (light) / Wild Draw Color (dark): restricted — only if no matching COLOR non-wild card in hand */
function fpWildRestricted(s: FpState, hand: CardInstance[]): boolean {
  return !hand.some(c => {
    const f = fpFaceOf(c.defId, s.side);
    return f && !f.isWild && f.color === s.color;
  });
}

export function fpPlayableIds(s: FpState, pid: string): string[] {
  if (s.winner) return [];
  const p = s.players[s.cur];
  if (!p || p.id !== pid) return [];
  const fullHand = p.hand;
  const hand = s.drawn ? fullHand.filter(c => c.id === s.drawn) : fullHand;
  return hand.filter(c => {
    const f = fpFaceOf(c.defId, s.side);
    if (!f) return false;
    // Restricted wilds: only playable when no matching-color non-wild in hand
    if (f.kind === "wd2" || f.kind === "wdc") {
      return fpWildRestricted(s, fullHand);
    }
    return fpFits(s, c);
  }).map(c => c.id);
}

// ─── Game creation ────────────────────────────────────────────────────────────
export function createFpGame(ids: string[], rng: Rng): FpState {
  const deck = buildFpDeck(rng);
  // First card: must be a number card (light side)
  const firstIdx = deck.findIndex(c => {
    const f = fpFaceOf(c.defId, "LIGHT");
    return f && f.kind === "num";
  });
  const first = deck.splice(firstIdx, 1)[0]!;
  const players = ids.map(id => ({ id, hand: deck.splice(-7), eliminated: false }));
  const startColor = fpFaceOf(first.defId, "LIGHT")?.color ?? "RED";
  return {
    mode: "flip",
    players, draw: deck, discard: [first],
    side: "LIGHT",
    cur: Math.floor(rng.next() * ids.length), dir: 1,
    color: startColor,
    drawn: null, winner: null,
    pendingChallenge: null, pendingWdcDraw: null,
    scores: Object.fromEntries(ids.map(id => [id, 0])),
    pending: 0,
  };
}

// ─── Wild Draw Color: draw until chosen color appears ─────────────────────────
function resolveWdc(s: FpState, target: { hand: CardInstance[] }, chosenColor: string, rng: Rng): number {
  let drawn = 0;
  while (true) {
    refillFp(s, rng);
    const c = s.draw.pop();
    if (!c) break;
    target.hand.push(c);
    drawn++;
    const f = fpFaceOf(c.defId, s.side);
    if (f && !f.isWild && f.color === chosenColor) break;
  }
  return drawn;
}

// ─── Play ─────────────────────────────────────────────────────────────────────
export function fpPlay(
  s: FpState, pid: string, cardId: string,
  chosenColor: string | undefined, rng: Rng
): FpRes {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.pendingChallenge) return bad("PENDING_CHALLENGE");
  if (s.pendingWdcDraw) return bad("PENDING_WDC");
  if (!fpPlayableIds(s, pid).includes(cardId)) return bad("ILLEGAL_MOVE");

  const card = p.hand.find(c => c.id === cardId)!;
  const f = fpFaceOf(card.defId, s.side)!;
  const col = chosenColor?.toUpperCase();
  const cols = validColors(s.side);
  const needsColor = f.isWild;

  if (needsColor && (!col || !cols.includes(col))) return bad("NEED_COLOR");

  // Capture the color BEFORE we update it, so the challenge check works correctly
  const colorBeforePlay = s.color;

  const ev: FpEv[] = [{ type: "PLAY", actor: pid, defId: card.defId }];
  const handSnapBefore = p.hand.filter(c => c.id !== cardId); // snapshot before removing
  p.hand.splice(p.hand.indexOf(card), 1);
  s.drawn = null;
  s.discard.push(card);

  if (!p.hand.length) { s.winner = pid; return { ok: true, ev }; }
  if (p.hand.length === 1) ev.push({ type: "UNO", actor: pid });

  const n = s.players.length;

  // ── Flip card: flip the entire deck ──
  if (f.kind === "flip") {
    s.side = s.side === "LIGHT" ? "DARK" : "LIGHT";
    // After flip, map current color to its pair on the new side
    const newSideColors = validColors(s.side);
    const paired = s.side === "DARK"
      ? FP_COLOR_PAIR[colorBeforePlay.toLowerCase() as keyof typeof FP_COLOR_PAIR]?.toUpperCase()
      : Object.entries(FP_COLOR_PAIR).find(([, v]) => v === colorBeforePlay.toLowerCase())?.[0]?.toUpperCase();
    s.color = (paired && newSideColors.includes(paired)) ? paired : newSideColors[0]!;
    ev.push({ type: "FLIP", actor: pid });
    stepFp(s);
    return { ok: true, ev };
  }

  // ── Light side Wild (wild-l): just choose color ──
  if (f.kind === "wild-l") {
    s.color = col!;
    stepFp(s);
    return { ok: true, ev };
  }

  // ── Dark side Wild (wild-d): just choose color ──
  if (f.kind === "wild-d") {
    s.color = col!;
    stepFp(s);
    return { ok: true, ev };
  }

  // ── Wild Draw Two (light): choose color, next player draws 2, with challenge option ──
  if (f.kind === "wd2") {
    s.color = col!;
    const nextIdx = (((s.cur + s.dir) % n) + n) % n;
    const victim = s.players[nextIdx]!;
    s.pendingChallenge = {
      type: "wd2",
      challengerId: victim.id,
      actorId: pid,
      handSnapshot: handSnapBefore,
      colorBeforeWild: colorBeforePlay,
    };
    return { ok: true, ev };
  }

  // ── Wild Draw Color (dark): choose target color; victim draws until they get that color ──
  if (f.kind === "wdc") {
    s.color = col!;
    const nextIdx = (((s.cur + s.dir) % n) + n) % n;
    const victim = s.players[nextIdx]!;
    s.pendingChallenge = {
      type: "wdc",
      challengerId: victim.id,
      actorId: pid,
      handSnapshot: handSnapBefore,
      colorBeforeWild: colorBeforePlay,
    };
    return { ok: true, ev };
  }

  // ── Light Draw One: next draws 1 and loses turn ──
  if (f.kind === "d1") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    giveFp(s, victim, 1, rng);
    ev.push({ type: "PENALTY", actor: victim.id, n: 1 });
    stepFp(s, 2);
    s.color = f.color!;
    return { ok: true, ev };
  }

  // ── Dark Draw Five: next draws 5 and loses turn ──
  if (f.kind === "d5") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    giveFp(s, victim, 5, rng);
    ev.push({ type: "PENALTY", actor: victim.id, n: 5 });
    stepFp(s, 2);
    s.color = f.color!;
    return { ok: true, ev };
  }

  // ── Reverse ──
  if (f.kind === "rev") {
    s.dir = (s.dir * -1) as 1 | -1;
    stepFp(s, n === 2 ? 2 : 1);
    s.color = f.color!;
    return { ok: true, ev };
  }

  // ── Light Skip ──
  if (f.kind === "skip") {
    const victim = s.players[(((s.cur + s.dir) % n) + n) % n]!;
    ev.push({ type: "SKIP", actor: victim.id });
    stepFp(s, 2);
    s.color = f.color!;
    return { ok: true, ev };
  }

  // ── Dark Skip Everyone: all others skip, current goes again ──
  if (f.kind === "skipall") {
    for (let i = 1; i < n; i++) {
      const skipped = s.players[(((s.cur + s.dir * i) % n) + n) % n]!;
      ev.push({ type: "SKIP", actor: skipped.id });
    }
    // Don't step — same player again
    s.color = f.color!;
    return { ok: true, ev };
  }

  // ── Number ──
  s.color = f.color!;
  stepFp(s);
  return { ok: true, ev };
}

// ─── Challenge ────────────────────────────────────────────────────────────────
export function fpChallenge(s: FpState, challengerId: string, rng: Rng): FpRes {
  if (!s.pendingChallenge || s.pendingChallenge.challengerId !== challengerId) return bad("ILLEGAL_MOVE");
  const { type, actorId, handSnapshot, colorBeforeWild } = s.pendingChallenge;
  // Use the color that was active BEFORE the wild was played to determine guilt.
  // s.color is now the NEW color the actor declared — we must NOT use that.
  const ev: FpEv[] = [{ type: "CHALLENGE", actor: challengerId }];

  const actorP = s.players.find(p => p.id === actorId)!;
  const challenger = s.players.find(p => p.id === challengerId)!;

  // Was actor guilty? They must have had a matching-color non-wild card BEFORE playing
  const guilty = handSnapshot.some(c => {
    const f = fpFaceOf(c.defId, s.side);
    return f && !f.isWild && f.color === colorBeforeWild;
  });

  s.pendingChallenge = null;

  if (type === "wd2") {
    if (guilty) {
      // Actor draws 2
      giveFp(s, actorP, 2, rng);
      ev.push({ type: "PENALTY", actor: actorId, n: 2 });
      ev.push({ type: "CHALLENGE_WIN", actor: challengerId });
      s.cur = s.players.findIndex(p => p.id === challengerId);
    } else {
      // Challenger draws 4 (2 from WD2 + 2 penalty)
      giveFp(s, challenger, 4, rng);
      ev.push({ type: "PENALTY", actor: challengerId, n: 4 });
      ev.push({ type: "CHALLENGE_FAIL", actor: challengerId });
      stepFp(s, 2);
    }
  } else if (type === "wdc") {
    if (guilty) {
      // Actor takes WDC penalty instead
      const drawn = resolveWdc(s, actorP, s.color, rng);
      ev.push({ type: "PENALTY", actor: actorId, n: drawn });
      ev.push({ type: "CHALLENGE_WIN", actor: challengerId });
      s.cur = s.players.findIndex(p => p.id === challengerId);
    } else {
      // Challenger takes WDC penalty + 2 extra
      const drawn = resolveWdc(s, challenger, s.color, rng);
      giveFp(s, challenger, 2, rng);
      ev.push({ type: "PENALTY", actor: challengerId, n: drawn + 2 });
      ev.push({ type: "CHALLENGE_FAIL", actor: challengerId });
      stepFp(s, 2);
    }
  }

  return { ok: true, ev };
}

/** Accept WD2/WDC penalty without challenge */
export function fpAccept(s: FpState, pid: string, rng: Rng): FpRes {
  if (!s.pendingChallenge || s.pendingChallenge.challengerId !== pid) return bad("ILLEGAL_MOVE");
  const { type } = s.pendingChallenge;
  const challenger = s.players.find(p => p.id === pid)!;
  const ev: FpEv[] = [{ type: "ACCEPT", actor: pid }];

  s.pendingChallenge = null;

  if (type === "wd2") {
    giveFp(s, challenger, 2, rng);
    ev.push({ type: "PENALTY", actor: pid, n: 2 });
    stepFp(s, 2);
  } else if (type === "wdc") {
    const drawn = resolveWdc(s, challenger, s.color, rng);
    ev.push({ type: "PENALTY", actor: pid, n: drawn });
    stepFp(s, 2);
  }

  return { ok: true, ev };
}

// ─── Draw ─────────────────────────────────────────────────────────────────────
export function fpDraw(s: FpState, pid: string, rng: Rng): FpRes {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.drawn) return bad("ILLEGAL_MOVE");
  if (s.pendingChallenge || s.pendingWdcDraw) return bad("ILLEGAL_MOVE");
  const before = p.hand.length;
  giveFp(s, p, 1, rng);
  const c = p.hand.length > before ? p.hand.at(-1) : undefined;
  if (c && fpFits(s, c)) s.drawn = c.id; else stepFp(s);
  return { ok: true, ev: [{ type: "DRAW", actor: pid }] };
}

// ─── Pass ─────────────────────────────────────────────────────────────────────
export function fpPass(s: FpState, pid: string): FpRes {
  if (s.winner || s.players[s.cur]?.id !== pid || !s.drawn) return bad("ILLEGAL_MOVE");
  s.drawn = null; stepFp(s);
  return { ok: true, ev: [{ type: "PASS", actor: pid }] };
}

// ─── Timeout ──────────────────────────────────────────────────────────────────
export function fpTimeout(s: FpState, rng: Rng): FpRes {
  const p = s.players[s.cur]!;
  if (s.pendingChallenge) {
    // Auto-accept
    const pid = s.pendingChallenge.challengerId;
    fpAccept(s, pid, rng);
  } else if (!s.drawn) {
    giveFp(s, p, 1, rng);
    s.drawn = null; stepFp(s);
  } else {
    s.drawn = null; stepFp(s);
  }
  return { ok: true, ev: [{ type: "TIMEOUT", actor: p.id }] };
}

// ─── Score calculation ────────────────────────────────────────────────────────
export function fpCalculateScore(s: FpState, winnerId: string): number {
  let total = 0;
  for (const p of s.players) {
    if (p.id === winnerId) continue;
    for (const c of p.hand) total += fpScore(c.defId, s.side);
  }
  return total;
}

// ─── Bot AI ───────────────────────────────────────────────────────────────────
export function fpBotMove(s: FpState, pid: string, rng: Rng): {
  kind: "play" | "draw" | "pass" | "challenge" | "accept";
  cardId?: string; color?: string;
} {
  if (s.pendingChallenge && s.pendingChallenge.challengerId === pid) {
    // Bot always accepts
    return { kind: "accept" };
  }
  const ids = fpPlayableIds(s, pid);
  if (!ids.length) return s.drawn ? { kind: "pass" } : { kind: "draw" };

  const p = s.players.find(x => x.id === pid)!;
  const tally: Record<string, number> = {};
  for (const c of p.hand) {
    const f = fpFaceOf(c.defId, s.side);
    if (f?.color) tally[f.color] = (tally[f.color] ?? 0) + 1;
  }
  const best = ids.map(id => p.hand.find(c => c.id === id)!).map(c => {
    const f = fpFaceOf(c.defId, s.side)!;
    const sc = f.isWild ? 0 : f.kind === "num" ? (2 + (tally[f.color!] ?? 0) * 0.1) : 3;
    return { c, sc: sc + rng.next() * 0.05 };
  }).sort((a, b) => b.sc - a.sc)[0]!.c;

  const cols = validColors(s.side);
  const topColor = (Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0])
    ?? cols[Math.floor(rng.next() * cols.length)]!;

  const f = fpFaceOf(best.defId, s.side)!;
  return { kind: "play", cardId: best.id, ...(f.isWild ? { color: topColor } : {}) };
}


