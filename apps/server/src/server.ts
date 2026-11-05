import { createServer } from "node:http";
import { randomBytes, randomInt } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import { ClientIntent, type ErrorCode, type PlayerView, type PublicPlayer, type ServerMessage } from "@arena/shared";
import * as E from "./engine";
import {
  createFxGame, fxPlay, fxPlayFlex, fxDraw, fxPass, fxTimeout, fxPlayableIds, fxFlexPlayableIds,
  fxChallenge, fxAccept, fxTarget, fxBotMove, type FxState,
} from "./engine-flex";
import {
  createFpGame, fpPlay, fpDraw, fpPass, fpTimeout, fpPlayableIds,
  fpChallenge, fpAccept, fpBotMove, type FpState,
} from "./engine-flip";

const PORT = Number(process.env.PORT ?? 8787), CLIENT_URL = process.env.CLIENT_URL ?? "";
const TURN_MS = 20_000, MATCH_MS = 15_000, BOT_MIN = 700, BOT_MAX = 1500;
const LIM = { rooms: 5000, conns: 20000, perIp: 30, burst: 20, perSec: 12, guesses: 5 };
const BOT_NAMES = ["Nova", "Pixel", "Rex", "Mochi", "Zed", "Juno", "Kiwi", "Orbit"], AVATARS = ["RED", "YELLOW", "GREEN", "BLUE"];

type Kind = "friends" | "bots" | "online";
type AnyGState = E.GState | FxState | FpState;
interface Seat { id: string; name: string; avatar: string; token: string; ws: WebSocket | null; bot: boolean; auto: boolean; ready: boolean; misses: number; grace: NodeJS.Timeout | null }
interface Room { code: string; kind: Kind; max: number; mode: E.GState["mode"] | "flex" | "flip"; seats: Seat[]; hostId: string; phase: "LOBBY" | "PLAYING" | "RESULTS"; g: AnyGState | null; timer: NodeJS.Timeout | null; deadline: number; idleSince: number | null; touched: number; last: E.Ev[]; started: number; ver: number }
interface Ticket { size: number; name: string; avatar: string; at: number; timer: NodeJS.Timeout; ctx: Ctx }
interface Ctx { ws: WebSocket; ip: string; seat: Seat | null; room: Room | null; ticket: Ticket | null; tokens: number; stamp: number; alive: boolean }

const log = (level: "INFO" | "WARN" | "ERROR", msg: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), level, msg, ...extra }));
const rng = E.cryptoRng;
const rooms = new Map<string, Room>(), sessions = new Map<string, { room: Room; seat: Seat }>(), ctxs = new WeakMap<WebSocket, Ctx>();
const queues = new Map<number, Ticket[]>([[2, []], [3, []], [4, []]]);
const ipConns = new Map<string, number>(), ipFails = new Map<string, number[]>();
let conns = 0;

const send = (ws: WebSocket | null, m: ServerMessage) => {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > 1_000_000) return void ws.terminate();
  ws.send(JSON.stringify(m));
};
const err = (ws: WebSocket | null, code: ErrorCode) => send(ws, { type: "error", code });
const rid = () => randomBytes(6).toString("hex");
const seatOf = (r: Room, id: string) => r.seats.find((s) => s.id === id);
const humansOnline = (r: Room) => r.seats.some((s) => !s.bot && s.ws);

function guard(r: Room | null, fn: () => void) {
  try { fn(); } catch (e) { log("ERROR", "handler_failed", { room: r?.code, e: String(e) }); if (r) { r.seats.forEach((s) => err(s.ws, "ROOM_EXPIRED")); destroy(r); } }
}
function destroy(r: Room) {
  if (r.timer) clearTimeout(r.timer);
  for (const s of r.seats) { sessions.delete(s.token); if (s.grace) clearTimeout(s.grace); const c = s.ws && ctxs.get(s.ws); if (c && c.room === r) { c.room = null; c.seat = null; } }
  rooms.delete(r.code);
}

// ─── Type narrowing helpers ───────────────────────────────────────────────────
const isFx = (g: AnyGState): g is FxState => g.mode === "flex";
const isFp = (g: AnyGState): g is FpState => g.mode === "flip";
const isClassic = (g: AnyGState): g is E.GState => g.mode !== "flex" && g.mode !== "flip";

// ─── Playable IDs dispatch ────────────────────────────────────────────────────
function getPlayableIds(r: Room, pid: string): string[] {
  if (!r.g) return [];
  if (isFx(r.g)) return fxPlayableIds(r.g, pid);
  if (isFp(r.g)) return fpPlayableIds(r.g, pid);
  return E.playableIds(r.g as E.GState, pid);
}

// ─── views ───────────────────────────────────────────────────────────────────
const pub = (r: Room): PublicPlayer[] => r.seats.map((s) => ({
  id: s.id, name: s.name, avatar: s.avatar, isHost: s.id === r.hostId, isBot: s.bot, ready: s.ready,
  eliminated: (() => {
    if (!r.g) return false;
    const gp = r.g.players.find((p) => p.id === s.id);
    return (gp as any)?.eliminated ?? false;
  })(),
  teamId: null, links: [],
  connection: s.bot || s.ws ? "ONLINE" : s.auto ? "RECONNECTING" : "DISCONNECTED",
  handCount: r.g?.players.find((p) => p.id === s.id)?.hand.length ?? 0,
}));

const roomMsg = (r: Room, s: Seat, players: PublicPlayer[], token = false): ServerMessage => ({
  type: "room:state", room: { code: r.code, mode: r.mode as any, maxPlayers: r.max, players, phase: r.phase, kind: r.kind, hostId: r.hostId, youId: s.id },
  ...(token ? { sessionToken: s.token } : {}),
});

function viewFor(r: Room, s: Seat, players: PublicPlayer[]): PlayerView {
  const g = r.g!;
  const baseView: PlayerView = {
    roomCode: r.code, mode: r.mode as any, version: r.ver, players,
    drawCount: g.draw.length, topDiscard: g.discard.at(-1) ?? null,
    currentColor: (g as any).color ?? null,
    you: { id: s.id, hand: g.players.find((p) => p.id === s.id)?.hand ?? [], playableCardIds: getPlayableIds(r, s.id) },
    currentPlayerId: g.players[(g as any).cur]!.id,
    direction: (g as any).dir === 1 ? "CLOCKWISE" : "COUNTERCLOCKWISE",
    turnSecondsLeft: r.phase === "PLAYING" ? Math.max(0, Math.ceil((r.deadline - Date.now()) / 1000)) : null,
    canPass: (g as any).drawn !== null, winnerId: (g as any).winner, last: r.last,
  };

  // Mode-specific extras
  if (isFx(g)) {
    baseView.powerCards = { ...g.powerCards };
    baseView.you.flexPlayableIds = fxFlexPlayableIds(g, s.id);
    if (g.pendingChallenge) {
      baseView.pendingChallenge = { type: "w4", challengerId: g.players[(((g.cur + g.dir) % g.players.length) + g.players.length) % g.players.length]!.id };
    }
    if (g.pendingTargetAction) {
      baseView.pendingTarget = { type: "tgt-d2", actorId: g.pendingTargetActor! };
    }
  }

  if (isFp(g)) {
    baseView.side = g.side;
    if (g.pendingChallenge) {
      baseView.pendingChallenge = { type: g.pendingChallenge.type === "wdc" ? "wdc" : "w4", challengerId: g.pendingChallenge.challengerId };
    }
  }

  if (isClassic(g) && g.mode === "no-mercy") {
    baseView.pendingStack = g.pending;
  }

  return baseView;
}

function sync(r: Room, full = false) {
  r.ver++; r.touched = Date.now();
  const players = pub(r);
  for (const s of r.seats) { if (!s.ws) continue; if (full || !r.g) send(s.ws, roomMsg(r, s, players)); if (r.g && r.phase !== "LOBBY") send(s.ws, { type: "game:view", view: viewFor(r, s, players) }); }
}

// ─── game flow ───────────────────────────────────────────────────────────────
function startGame(r: Room) {
  if (r.kind !== "friends") addBots(r);
  const ids = r.seats.map((s) => s.id);
  if (r.mode === "flex") {
    r.g = createFxGame(ids, rng);
  } else if (r.mode === "flip") {
    r.g = createFpGame(ids, rng);
  } else {
    r.g = E.createGame(ids, rng, r.mode as E.GState["mode"]);
  }
  r.phase = "PLAYING"; r.started = Date.now(); r.last = [];
  r.deadline = Date.now() + TURN_MS;
  r.seats.forEach((s) => { s.misses = 0; s.ready = false; });
  sync(r, true); turn(r);
}

function turn(r: Room) {
  if (r.timer) clearTimeout(r.timer); r.timer = null;
  const g = r.g; if (!g || r.phase !== "PLAYING") return;
  if ((g as any).winner) return finish(r);
  if (!humansOnline(r)) { r.deadline = 0; return; }
  const curId = g.players[(g as any).cur]!.id;
  const s = seatOf(r, curId)!, auto = s.bot || s.auto || !s.ws;
  r.deadline = Date.now() + TURN_MS; sync(r);
  r.timer = setTimeout(() => guard(r, () => act(r, s)), auto ? randomInt(BOT_MIN, BOT_MAX) : TURN_MS);
}

function act(r: Room, s: Seat) {
  const g = r.g; if (!g || r.phase !== "PLAYING" || g.players[(g as any).cur]?.id !== s.id) return;
  let res: { ok: boolean; ev?: E.Ev[]; code?: string };

  if (s.bot || s.auto || !s.ws) {
    if (isFx(g)) {
      const m = fxBotMove(g, s.id, rng);
      if (m.kind === "play") res = fxPlay(g, s.id, m.cardId!, m.color, rng);
      else if (m.kind === "flex") res = fxPlayFlex(g, s.id, m.cardId!, m.color, m.targetId, rng);
      else if (m.kind === "draw") res = fxDraw(g, s.id, rng);
      else if (m.kind === "pass") res = fxPass(g, s.id);
      else if (m.kind === "challenge") res = fxChallenge(g, s.id, rng);
      else res = fxAccept(g, s.id, rng); // accept
    } else if (isFp(g)) {
      const m = fpBotMove(g, s.id, rng);
      if (m.kind === "play") res = fpPlay(g, s.id, m.cardId!, m.color, rng);
      else if (m.kind === "draw") res = fpDraw(g, s.id, rng);
      else if (m.kind === "pass") res = fpPass(g, s.id);
      else if (m.kind === "accept") res = fpAccept(g, s.id, rng);
      else res = fpChallenge(g, s.id, rng);
    } else {
      const cg = g as E.GState;
      const m = E.botMove(cg, s.id, rng);
      res = m.kind === "play" ? E.play(cg, s.id, m.cardId, m.color, rng) : m.kind === "draw" ? E.draw(cg, s.id, rng) : E.pass(cg, s.id);
    }
  } else {
    // Timeout
    if (isFx(g)) res = fxTimeout(g, rng);
    else if (isFp(g)) res = fpTimeout(g, rng);
    else res = E.timeout(g as E.GState, rng);
    if (++s.misses >= 3) s.auto = true;
  }

  if (!res.ok) {
    if (isFx(g)) res = fxTimeout(g, rng);
    else if (isFp(g)) res = fpTimeout(g, rng);
    else res = E.timeout(g as E.GState, rng);
  }
  r.last = (res as any).ev ?? []; turn(r);
}

function finish(r: Room) {
  r.phase = "RESULTS"; r.deadline = 0; if (r.timer) clearTimeout(r.timer); r.timer = null;
  sync(r, true); log("INFO", "game_finished", { room: r.code, kind: r.kind, ms: Date.now() - r.started });
}

function humanAct(ctx: Ctx, fn: () => { ok: boolean; ev?: E.Ev[]; code?: string }) {
  const { room: r, seat: s } = ctx;
  if (!r || !s || r.phase !== "PLAYING" || !r.g) return err(ctx.ws, "ILLEGAL_MOVE");
  const res = fn();
  if (!res.ok) { log("WARN", "suspicious", { code: (res as any).code, room: r.code, ip: ctx.ip }); return err(ctx.ws, (res as any).code as ErrorCode); }
  s.misses = 0; s.auto = false; r.last = (res as any).ev ?? []; turn(r);
}

// ─── rooms ───────────────────────────────────────────────────────────────────
function newSeat(name: string, avatar: string, ws: WebSocket | null, bot = false): Seat {
  return { id: rid(), name, avatar, token: randomBytes(24).toString("base64url"), ws, bot, auto: false, ready: false, misses: 0, grace: null };
}
function addBots(r: Room) {
  const pool = BOT_NAMES.filter((n) => !r.seats.some((s) => s.name === n));
  while (r.seats.length < r.max) r.seats.push(newSeat(pool.shift() ?? `Bot ${r.seats.length}`, AVATARS[r.seats.length % 4]!, null, true));
}
function makeRoom(kind: Kind, max: number): Room | null {
  if (rooms.size >= LIM.rooms) return null;
  for (let i = 0; i < 25; i++) {
    const code = String(randomInt(100000, 1000000)); if (rooms.has(code)) continue;
    const r: Room = { code, kind, max, mode: "classic", seats: [], hostId: "", phase: "LOBBY", g: null, timer: null, deadline: 0, idleSince: null, touched: Date.now(), last: [], started: 0, ver: 0 };
    rooms.set(code, r); return r;
  }
  return null;
}
function bind(ctx: Ctx, r: Room, s: Seat) { ctx.room = r; ctx.seat = s; sessions.set(s.token, { room: r, seat: s }); }
const welcome = (r: Room, s: Seat) => send(s.ws, roomMsg(r, s, pub(r), true));
function leave(r: Room, s: Seat) {
  sessions.delete(s.token); if (s.grace) clearTimeout(s.grace);
  if (r.phase === "PLAYING" && r.g) {
    if (isClassic(r.g)) E.removePlayer(r.g as E.GState, s.id);
    // For flex/flip: just mark as AI-controlled (don't remove mid-game)
  }
  r.seats = r.seats.filter((x) => x !== s); s.ws = null;
  if (!r.seats.some((x) => !x.bot)) return destroy(r);
  if (r.hostId === s.id) r.hostId = (r.seats.find((x) => !x.bot && x.ws) ?? r.seats.find((x) => !x.bot))!.id;
  r.last = [{ type: "LEFT", actor: s.id }];
  if (r.phase === "PLAYING") turn(r); else sync(r, true);
}
function leaveCtx(ctx: Ctx) { if (ctx.room && ctx.seat) leave(ctx.room, ctx.seat); ctx.room = null; ctx.seat = null; }
function enter(ctx: Ctx): boolean {
  cancelQueue(ctx); leaveCtx(ctx);
  if (rooms.size >= LIM.rooms) { err(ctx.ws, "SERVER_BUSY"); return false; }
  return true;
}

// ─── online matchmaking ───────────────────────────────────────────────────────
function statusAll(size: number) {
  const q = queues.get(size)!, left = q[0] ? Math.max(0, Math.ceil((q[0].at + MATCH_MS - Date.now()) / 1000)) : 0;
  for (const t of q) send(t.ctx.ws, { type: "queue:status", found: q.length, needed: size, secondsLeft: left });
}
function cancelQueue(ctx: Ctx) {
  const t = ctx.ticket; if (!t) return;
  clearTimeout(t.timer); ctx.ticket = null;
  const q = queues.get(t.size)!, i = q.indexOf(t); if (i >= 0) q.splice(i, 1);
  statusAll(t.size);
}
function matchNow(size: number) {
  const q = queues.get(size)!, group = q.splice(0, size);
  for (const t of group) { clearTimeout(t.timer); t.ctx.ticket = null; }
  const r = makeRoom("online", size);
  if (!r) return group.forEach((t) => err(t.ctx.ws, "SERVER_BUSY"));
  group.forEach((t, i) => { const s = newSeat(t.name, t.avatar, t.ctx.ws); r.seats.push(s); if (!i) r.hostId = s.id; bind(t.ctx, r, s); });
  addBots(r); startGame(r);
  const players = pub(r); r.seats.filter((s) => !s.bot && s.ws).forEach((s) => send(s.ws, roomMsg(r, s, players, true)));
  statusAll(size);
}
function enqueue(ctx: Ctx, size: number, name: string, avatar: string) {
  if (!enter(ctx)) return;
  const t: Ticket = { ctx, size, name, avatar, at: Date.now(), timer: setTimeout(() => guard(null, () => { if (queues.get(size)!.length) matchNow(size); }), MATCH_MS) };
  ctx.ticket = t; const q = queues.get(size)!; q.push(t);
  if (q.length >= size) matchNow(size); else statusAll(size);
}

// ─── intents ─────────────────────────────────────────────────────────────────
const VALID_MODES = ["classic", "no-mercy", "all-wild", "flex", "flip"] as const;
type ValidMode = typeof VALID_MODES[number];

function handle(ctx: Ctx, m: ClientIntent) {
  const { ws } = ctx, r = ctx.room, s = ctx.seat;
  switch (m.type) {
    case "play:bots": {
      if (!enter(ctx)) return;
      const room = makeRoom("bots", m.playerCount); if (!room) return err(ws, "SERVER_BUSY");
      const mode = m.mode as ValidMode | undefined;
      if (mode && VALID_MODES.includes(mode)) room.mode = mode;
      const me = newSeat(m.name, m.avatar, ws); room.seats.push(me); room.hostId = me.id; bind(ctx, room, me);
      addBots(room); startGame(room);
      send(ws, roomMsg(room, me, pub(room), true));
      return;
    }
    case "play:online": return enqueue(ctx, m.playerCount, m.name, m.avatar);
    case "online:cancel": return cancelQueue(ctx);
    case "room:create": {
      if (!enter(ctx)) return;
      const room = makeRoom("friends", m.playerCount); if (!room) return err(ws, "SERVER_BUSY");
      const mode = m.mode as ValidMode | undefined;
      if (mode && VALID_MODES.includes(mode)) room.mode = mode;
      const me = newSeat(m.name, m.avatar, ws); room.seats.push(me); room.hostId = me.id; bind(ctx, room, me);
      return void welcome(room, me);
    }
    case "room:join": {
      const now = Date.now(), fails = (ipFails.get(ctx.ip) ?? []).filter((t) => now - t < 60_000); ipFails.set(ctx.ip, fails);
      if (fails.length >= LIM.guesses) return err(ws, "RATE_LIMITED");
      const room = rooms.get(m.code);
      if (!room || room.kind !== "friends") { fails.push(now); return err(ws, "ROOM_NOT_FOUND"); }
      if (room.phase !== "LOBBY") return err(ws, "GAME_IN_PROGRESS");
      if (room.seats.length >= room.max) return err(ws, "ROOM_FULL");
      if (!enter(ctx)) return;
      const me = newSeat(m.name, m.avatar, ws); room.seats.push(me); bind(ctx, room, me); welcome(room, me); return sync(room, true);
    }
    case "room:resume": {
      const e = sessions.get(m.sessionToken);
      if (!e || !rooms.has(e.room.code) || !e.room.seats.includes(e.seat)) return err(ws, "SESSION_INVALID");
      const { room, seat } = e; cancelQueue(ctx);
      if (ctx.room && ctx.room !== room) leaveCtx(ctx);
      if (seat.ws && seat.ws !== ws) { const old = ctxs.get(seat.ws); if (old) { old.room = null; old.seat = null; } seat.ws.close(4000); }
      if (seat.grace) { clearTimeout(seat.grace); seat.grace = null; }
      seat.ws = ws; seat.auto = false; seat.misses = 0; bind(ctx, room, seat); welcome(room, seat);
      return room.phase === "PLAYING" ? turn(room) : sync(room, true);
    }
    case "room:leave": return leaveCtx(ctx);
    case "lobby:setMode": {
      if (!r || !s || r.hostId !== s.id) return err(ws, "NOT_HOST");
      const mode = m.mode as ValidMode;
      if (VALID_MODES.includes(mode)) { r.mode = mode; sync(r, true); }
      return;
    }
    case "lobby:ready": if (r && s && r.phase === "LOBBY") { s.ready = m.ready; sync(r, true); } return;
    case "lobby:start": {
      if (!r || !s) return;
      if (r.hostId !== s.id) return err(ws, "NOT_HOST");
      if (r.phase === "PLAYING") return;
      if (r.seats.length < 2 && r.kind === "friends") return err(ws, "NOT_ENOUGH_PLAYERS");
      return startGame(r);
    }

    // ── Game actions ──────────────────────────────────────────────────────────
    case "game:play": {
      return humanAct(ctx, () => {
        const g = r!.g!;
        if (isFx(g)) return fxPlay(g, s!.id, m.cardId, m.chosenColor, rng);
        if (isFp(g)) return fpPlay(g, s!.id, m.cardId, m.chosenColor, rng);
        return E.play(g as E.GState, s!.id, m.cardId, m.chosenColor, rng);
      });
    }
    case "game:flex": {
      return humanAct(ctx, () => {
        const g = r!.g!;
        if (!isFx(g)) return { ok: false, code: "ILLEGAL_MOVE" } as const;
        return fxPlayFlex(g, s!.id, m.cardId, m.chosenColor, m.targetId, rng);
      });
    }
    case "game:draw": {
      return humanAct(ctx, () => {
        const g = r!.g!;
        if (isFx(g)) return fxDraw(g, s!.id, rng);
        if (isFp(g)) return fpDraw(g, s!.id, rng);
        return E.draw(g as E.GState, s!.id, rng);
      });
    }
    case "game:pass": {
      return humanAct(ctx, () => {
        const g = r!.g!;
        if (isFx(g)) return fxPass(g, s!.id);
        if (isFp(g)) return fpPass(g, s!.id);
        return E.pass(g as E.GState, s!.id);
      });
    }
    case "game:challenge": {
      return humanAct(ctx, () => {
        const g = r!.g!;
        if (isFx(g)) return fxChallenge(g, s!.id, rng);
        if (isFp(g)) return fpChallenge(g, s!.id, rng);
        return { ok: false, code: "ILLEGAL_MOVE" } as const;
      });
    }
    case "game:accept": {
      return humanAct(ctx, () => {
        const g = r!.g!;
        if (isFx(g)) return fxAccept(g, s!.id, rng);
        if (isFp(g)) return fpAccept(g, s!.id, rng);
        return { ok: false, code: "ILLEGAL_MOVE" } as const;
      });
    }
    case "game:target": {
      return humanAct(ctx, () => {
        const g = r!.g!;
        if (isFx(g)) return fxTarget(g, s!.id, m.targetId, rng);
        return { ok: false, code: "ILLEGAL_MOVE" } as const;
      });
    }
    default: return;
  }
}

function drop(ctx: Ctx) {
  cancelQueue(ctx);
  const { room: r, seat: s } = ctx; if (!r || !s || s.ws !== ctx.ws) return;
  s.ws = null;
  if (r.phase === "PLAYING") {
    s.auto = true; r.last = [{ type: "AUTO", actor: s.id }];
    if (r.g?.players[(r.g as any).cur]?.id === s.id) turn(r); else sync(r);
  } else { s.grace = setTimeout(() => guard(r, () => leave(r, s)), 30_000); sync(r, true); }
}

// ─── transport ───────────────────────────────────────────────────────────────
const http = createServer((req, res) => {
  if (req.url === "/health") { res.writeHead(200, { "content-type": "application/json" }); return void res.end(JSON.stringify({ ok: true, rooms: rooms.size, conns, queued: [...queues.values()].reduce((a, q) => a + q.length, 0) })); }
  res.writeHead(404).end();
});
const wss = new WebSocketServer({ server: http, maxPayload: 4096, verifyClient: ({ origin }: { origin: string }) => !CLIENT_URL || origin === CLIENT_URL });
wss.on("connection", (ws, req) => {
  const ip = req.socket.remoteAddress ?? "?", n = (ipConns.get(ip) ?? 0) + 1;
  if (conns >= LIM.conns || n > LIM.perIp) return ws.close(1013);
  ipConns.set(ip, n); conns++;
  const ctx: Ctx = { ws, ip, seat: null, room: null, ticket: null, tokens: LIM.burst, stamp: Date.now(), alive: true };
  ctxs.set(ws, ctx);
  ws.on("pong", () => { ctx.alive = true; });
  ws.on("message", (data) => {
    const now = Date.now(); ctx.tokens = Math.min(LIM.burst, ctx.tokens + ((now - ctx.stamp) / 1000) * LIM.perSec); ctx.stamp = now;
    if (ctx.tokens < 1) return err(ws, "RATE_LIMITED");
    ctx.tokens--;
    try {
      const p = ClientIntent.safeParse(JSON.parse(String(data)));
      if (!p.success) return err(ws, "BAD_REQUEST");
      guard(ctx.room, () => handle(ctx, p.data));
    } catch { err(ws, "BAD_REQUEST"); }
  });
  ws.on("error", () => {});
  ws.on("close", () => { conns--; const c = (ipConns.get(ip) ?? 1) - 1; if (c <= 0) ipConns.delete(ip); else ipConns.set(ip, c); guard(ctx.room, () => drop(ctx)); });
});
setInterval(() => { wss.clients.forEach((ws) => { const c = ctxs.get(ws); if (c && !c.alive) return void ws.terminate(); if (c) c.alive = false; ws.ping(); }); }, 20_000).unref();
setInterval(() => {
  const now = Date.now();
  for (const r of [...rooms.values()]) {
    if (humansOnline(r)) r.idleSince = null; else r.idleSince ??= now;
    if ((r.idleSince && now - r.idleSince > 120_000) || now - r.touched > 15 * 60_000) destroy(r);
  }
  for (const [ip, f] of ipFails) if (!f.some((t) => now - t < 60_000)) ipFails.delete(ip);
}, 15_000).unref();
process.on("uncaughtException", (e) => log("ERROR", "uncaught", { e: String(e) }));
process.on("unhandledRejection", (e) => log("ERROR", "unhandled", { e: String(e) }));
const stop = () => { log("INFO", "shutdown"); wss.clients.forEach((c) => c.close(1001)); http.close(); setTimeout(() => process.exit(0), 3000).unref(); };
process.on("SIGTERM", stop); process.on("SIGINT", stop);
http.listen(PORT, () => log("INFO", "listening", { port: PORT }));
