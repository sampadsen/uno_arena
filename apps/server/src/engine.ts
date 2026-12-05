import { randomInt } from "node:crypto";
import { CLASSIC_COLORS, classicDefs, faceOf, type CardInstance, type ClassicColor, type Rng } from "@arena/shared";

export const cryptoRng: Rng = {
  next: () => randomInt(0, 2 ** 32) / 2 ** 32,
  shuffle: (items) => { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(0, i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; },
};

// ─── Shared state shape ───────────────────────────────────────────────────────
export interface GState {
  mode: "classic" | "no-mercy" | "all-wild";
  players: { id: string; hand: CardInstance[] }[]; draw: CardInstance[]; discard: CardInstance[];
  cur: number; dir: 1 | -1; color: ClassicColor; drawn: string | null; winner: string | null;
  /** No Mercy: accumulated draw penalty waiting to land */
  pending: number;
}
export type Ev = { type: string; actor: string; defId?: string; n?: number };
export type Res = { ok: true; ev: Ev[] } | { ok: false; code: string };
const bad = (code: string): Res => ({ ok: false, code });

// ─── Deck builders ────────────────────────────────────────────────────────────

/** Classic 108-card deck */
function buildClassicDeck(rng: Rng): CardInstance[] {
  let n = 0;
  return rng.shuffle(classicDefs().flatMap((d) => Array.from({ length: d.qty }, () => ({ id: `c${n++}`, defId: d.defId }))));
}

/**
 * No Mercy deck = Classic + extra penalty cards:
 *   4× Wild Draw 10  (defId: "w10")
 *   4× Wild Skip All (defId: "wsa")   — skips ALL other players
 *   4× Wild Discard  (defId: "wdc")   — discard all cards in chosen color
 */
function buildNoMercyDeck(rng: Rng): CardInstance[] {
  let n = 0;
  const base = classicDefs().flatMap((d) => Array.from({ length: d.qty }, () => ({ id: `nm${n++}`, defId: d.defId })));
  const extras: CardInstance[] = [
    ...Array.from({ length: 4 }, () => ({ id: `nm${n++}`, defId: "w10" })),
    ...Array.from({ length: 4 }, () => ({ id: `nm${n++}`, defId: "wsa" })),
    ...Array.from({ length: 4 }, () => ({ id: `nm${n++}`, defId: "wdc" })),
  ];
  return rng.shuffle([...base, ...extras]);
}

/**
 * All Wild deck = Classic deck but every card is playable at any time.
 * We reuse the classic defIds — the rule engine decides playability, not the deck.
 */
function buildAllWildDeck(rng: Rng): CardInstance[] {
  return buildClassicDeck(rng);
}

// ─── Playability ──────────────────────────────────────────────────────────────

/** Classic fit — also used as base for no-mercy */
function fitsClassic(s: GState, hand: CardInstance[], c: CardInstance): boolean {
  const f = faceOf(c.defId);
  if (f.kind === "wild" || f.kind === "w4") return true;
  // No Mercy extra wilds
  if (c.defId === "w10" || c.defId === "wsa" || c.defId === "wdc") return true;
  if (f.color === s.color) return true;
  const t = faceOf(s.discard.at(-1)!.defId);
  return t.kind === f.kind && t.n === f.n;
}

/** No Mercy: +2 can be stacked on +2, +4 on +4 — when a penalty is pending only matching stackers playable */
function fitsNoMercy(s: GState, hand: CardInstance[], c: CardInstance): boolean {
  if (s.pending > 0) {
    const f = faceOf(c.defId);
    const top = faceOf(s.discard.at(-1)!.defId);
    // can only play same category of draw card to stack
    if (top.kind === "d2") return f.kind === "d2";
    if (top.kind === "w4" || s.discard.at(-1)!.defId === "w10") return f.kind === "w4" || c.defId === "w10";
    return false;
  }
  // No color restriction on w4 in No Mercy
  if (c.defId === "w10" || c.defId === "wsa" || c.defId === "wdc") return true;
  const f = faceOf(c.defId);
  if (f.kind === "wild" || f.kind === "w4") return true;
  if (f.color === s.color) return true;
  const t = faceOf(s.discard.at(-1)!.defId);
  return t.kind === f.kind && t.n === f.n;
}

/** All Wild: every card is always playable */
function fitsAllWild(_s: GState, _hand: CardInstance[], _c: CardInstance): boolean {
  return true;
}

function fitsFor(mode: GState["mode"]) {
  if (mode === "no-mercy") return fitsNoMercy;
  if (mode === "all-wild") return fitsAllWild;
  return fitsClassic;
}

export function playableIds(s: GState, pid: string): string[] {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return [];
  const fits = fitsFor(s.mode);
  return (s.drawn ? p.hand.filter((c) => c.id === s.drawn) : p.hand).filter((c) => fits(s, p.hand, c)).map((c) => c.id);
}

// ─── Game creation ────────────────────────────────────────────────────────────
export function createGame(ids: string[], rng: Rng, mode: GState["mode"] = "classic"): GState {
  const draw = mode === "no-mercy" ? buildNoMercyDeck(rng) : mode === "all-wild" ? buildAllWildDeck(rng) : buildClassicDeck(rng);
  // First discard must be a number card
  const firstIdx = draw.findIndex((c) => { const f = faceOf(c.defId); return f.kind === "num"; });
  const first = draw.splice(firstIdx, 1)[0]!;
  const players = ids.map((id) => ({ id, hand: draw.splice(-7) }));
  return { mode, players, draw, discard: [first], cur: Math.floor(rng.next() * ids.length), dir: 1, color: faceOf(first.defId).color!, drawn: null, winner: null, pending: 0 };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const step = (s: GState, k = 1) => { const n = s.players.length; s.cur = (((s.cur + s.dir * k) % n) + n) % n; };
function refill(s: GState, rng: Rng) { if (s.draw.length || s.discard.length < 2) return; const top = s.discard.pop()!; s.draw = rng.shuffle(s.discard); s.discard = [top]; }
function give(s: GState, p: { hand: CardInstance[] }, n: number, rng: Rng) { for (let i = 0; i < n; i++) { refill(s, rng); const c = s.draw.pop(); if (!c) return; p.hand.push(c); } }

// ─── Play ─────────────────────────────────────────────────────────────────────
export function play(s: GState, pid: string, cardId: string, color: string | undefined, rng: Rng): Res {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (!playableIds(s, pid).includes(cardId)) return bad("ILLEGAL_MOVE");
  const card = p.hand.find((c) => c.id === cardId)!, f = faceOf(card.defId), pick = color?.toUpperCase() as ClassicColor | undefined;
  const isWild = f.color === null || card.defId === "w10" || card.defId === "wsa" || card.defId === "wdc";
  if (isWild && (!pick || !CLASSIC_COLORS.includes(pick))) return bad("ILLEGAL_MOVE");
  p.hand.splice(p.hand.indexOf(card), 1); s.discard.push(card); s.drawn = null;
  s.color = isWild ? pick! : f.color!;
  const ev: Ev[] = [{ type: "PLAY", actor: pid, defId: card.defId }];
  const n = s.players.length;
  if (!p.hand.length) { s.winner = pid; return { ok: true, ev }; }
  if (p.hand.length === 1) ev.push({ type: "UNO", actor: pid });

  const nextIdx = (((s.cur + s.dir) % n) + n) % n;
  const victim = s.players[nextIdx]!;
  const hit = (k: number) => { give(s, victim, k, rng); ev.push({ type: "PENALTY", actor: victim.id, n: k }); step(s, 2); };

  // ── No Mercy: stacking logic ──
  if (s.mode === "no-mercy") {
    if (f.kind === "d2") {
      s.pending += 2;
      // Victim must either stack or take the full pending amount
      const victimPlayable = victim.hand.some((c) => faceOf(c.defId).kind === "d2");
      if (!victimPlayable) { give(s, victim, s.pending, rng); ev.push({ type: "PENALTY", actor: victim.id, n: s.pending }); s.pending = 0; step(s, 2); }
      else step(s); // victim can still stack — let their turn come
      return { ok: true, ev };
    }
    if (f.kind === "w4" || card.defId === "w10") {
      const amount = card.defId === "w10" ? 10 : 4;
      s.pending += amount;
      const victimPlayable = victim.hand.some((c) => faceOf(c.defId).kind === "w4" || c.defId === "w10");
      if (!victimPlayable) { give(s, victim, s.pending, rng); ev.push({ type: "PENALTY", actor: victim.id, n: s.pending }); s.pending = 0; step(s, 2); }
      else step(s);
      return { ok: true, ev };
    }
    // wsa = Skip All
    if (card.defId === "wsa") {
      for (let i = 1; i < n; i++) { const skipped = s.players[(((s.cur + s.dir * i) % n) + n) % n]!; ev.push({ type: "SKIP", actor: skipped.id }); }
      // everyone skipped: current player goes again — don't step
      return { ok: true, ev };
    }
    // wdc = Discard All of chosen color from victim's hand
    if (card.defId === "wdc") {
      const removed = victim.hand.filter((c) => { const vf = faceOf(c.defId); return vf.color === pick; });
      victim.hand = victim.hand.filter((c) => !removed.includes(c));
      s.discard.push(...removed);
      ev.push({ type: "DISCARD_COLOR", actor: victim.id, n: removed.length });
      step(s);
      return { ok: true, ev };
    }
  }

  // ── All Wild: color must always be declared for any card ──
  if (s.mode === "all-wild") {
    // All Wild action effects still apply, but no w4 color restriction
    if (f.kind === "skip") { step(s, 2); ev.push({ type: "SKIP", actor: victim.id }); }
    else if (f.kind === "rev") { s.dir = (s.dir * -1) as 1 | -1; step(s, n === 2 ? 2 : 1); }
    else if (f.kind === "d2") hit(2);
    else if (f.kind === "w4") hit(4);
    else step(s);
    return { ok: true, ev };
  }

  // ── Classic ──
  if (f.kind === "skip") { step(s, 2); ev.push({ type: "SKIP", actor: victim.id }); }
  else if (f.kind === "rev") { s.dir = (s.dir * -1) as 1 | -1; step(s, n === 2 ? 2 : 1); }
  else if (f.kind === "d2") hit(2);
  else if (f.kind === "w4") hit(4);
  else step(s);
  return { ok: true, ev };
}

export function draw(s: GState, pid: string, rng: Rng): Res {
  const p = s.players[s.cur];
  if (s.winner || !p || p.id !== pid) return bad("NOT_YOUR_TURN");
  if (s.drawn) return bad("ILLEGAL_MOVE");
  // No Mercy: forced to take pending if any, then turn passes
  if (s.mode === "no-mercy" && s.pending > 0) {
    give(s, p, s.pending, rng);
    const ev: Ev[] = [{ type: "PENALTY", actor: pid, n: s.pending }];
    s.pending = 0; s.drawn = null; step(s);
    return { ok: true, ev };
  }
  const before = p.hand.length; give(s, p, 1, rng);
  const c = p.hand.length > before ? p.hand.at(-1) : undefined;
  const fits = fitsFor(s.mode);
  if (c && fits(s, p.hand, c)) s.drawn = c.id; else step(s);
  return { ok: true, ev: [{ type: "DRAW", actor: pid }] };
}

export function pass(s: GState, pid: string): Res {
  if (s.winner || s.players[s.cur]?.id !== pid || !s.drawn) return bad("ILLEGAL_MOVE");
  s.drawn = null; step(s); return { ok: true, ev: [{ type: "PASS", actor: pid }] };
}

export function timeout(s: GState, rng: Rng): Res {
  const p = s.players[s.cur]!;
  if (s.pending > 0) { give(s, p, s.pending, rng); s.pending = 0; }
  else if (!s.drawn) give(s, p, 1, rng);
  s.drawn = null; step(s); return { ok: true, ev: [{ type: "TIMEOUT", actor: p.id }] };
}

export function removePlayer(s: GState, pid: string) {
  const i = s.players.findIndex((p) => p.id === pid);
  if (i < 0 || s.winner) return;
  s.draw.unshift(...s.players[i]!.hand); s.players.splice(i, 1);
  const n = s.players.length;
  if (n === 1) { s.winner = s.players[0]!.id; return; }
  if (i < s.cur) s.cur--; else if (i === s.cur) { s.drawn = null; if (s.dir === -1) s.cur--; }
  s.cur = ((s.cur % n) + n) % n;
}

// ─── Bot AI ───────────────────────────────────────────────────────────────────
export type Move = { kind: "play"; cardId: string; color?: string | undefined } | { kind: "draw" } | { kind: "pass" };
export function botMove(s: GState, pid: string, rng: Rng): Move {
  const p = s.players.find((x) => x.id === pid)!, ids = playableIds(s, pid);
  if (!ids.length) return s.drawn ? { kind: "pass" } : { kind: "draw" };
  const tally: Record<string, number> = {};
  for (const c of p.hand) { const col = faceOf(c.defId).color; if (col && CLASSIC_COLORS.includes(col)) tally[col] = (tally[col] ?? 0) + 1; }
  const best = ids.map((id) => p.hand.find((c) => c.id === id)!).map((c) => {
    const f = faceOf(c.defId);
    // No Mercy: prioritise stacking draw cards when pending > 0
    const stackBonus = (s.mode === "no-mercy" && s.pending > 0) ? 10 : 0;
    // All Wild: pick actions / wilds first still; picking by color tally is still smart
    const sc = (c.defId === "wsa" || c.defId === "wdc") ? 2 :
               c.defId === "w10" ? 1 :
               f.kind === "w4" ? 0 : f.kind === "wild" ? 1 : (f.kind === "num" ? 2 : 4) + (tally[f.color!] ?? 0) * 0.1;
    return { c, sc: sc + stackBonus + rng.next() * 0.05 };
  }).sort((a, b) => b.sc - a.sc)[0]!.c;
  const color = (Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] ?? CLASSIC_COLORS[Math.floor(rng.next() * 4)]) as ClassicColor;
  return { kind: "play", cardId: best.id, color };
}
