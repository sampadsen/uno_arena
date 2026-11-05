// Live smoke test: node scripts/smoke.mjs  (server must be running on :8787)
import WebSocket from "ws";
const URL = process.env.WS ?? "ws://localhost:8787";
const open = () => new Promise((res) => { const ws = new WebSocket(URL); ws.msgs = []; ws.on("message", (d) => ws.msgs.push(JSON.parse(String(d)))); ws.on("open", () => res(ws)); });
const send = (ws, m) => ws.send(JSON.stringify(m));
const until = async (ws, f, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { const m = ws.msgs.findLast(f); if (m) return m; await new Promise((r) => setTimeout(r, 50)); } throw new Error("timeout"); };
const ok = (c, msg) => { console.log(c ? "PASS" : "FAIL", msg); if (!c) process.exitCode = 1; };
const who = { name: "T", avatar: "RED" };

const a = await open(); send(a, { type: "play:bots", playerCount: 3, ...who });
const v = await until(a, (m) => m.type === "game:view");
ok(v.view.you.hand.length === 7 && v.view.players.length === 3, "bots game: 7 cards, 3 players");
ok(v.view.players.filter((p) => p.isBot).length === 2, "two seats are labelled bots");
ok(!JSON.stringify(v).includes('"hand":[{"id":"c') || v.view.players.every((p) => !("hand" in p)), "opponents expose no hands");

const h = await open(); send(h, { type: "room:create", playerCount: 6, mode: "classic", name: "Host", avatar: "BLUE" });
const code = (await until(h, (m) => m.type === "room:state")).room.code;
ok(/^\d{6}$/.test(code), "six-digit code " + code);
const g = await open(); send(g, { type: "room:join", code, name: "Guest", avatar: "GREEN" });
await until(h, (m) => m.type === "room:state" && m.room.players.length === 2);
send(h, { type: "lobby:start" }); await until(g, (m) => m.type === "game:view");
ok(true, "friends game started for both");
const gid = (await until(g, (m) => m.type === "room:state")).room.youId;
g.terminate();
await until(h, (m) => m.type === "game:view" && m.view.players.find((p) => p.id === gid)?.connection === "RECONNECTING");
ok(true, "dropped player shown RECONNECTING (bot plays their seat)");

const cheat = await open(); send(cheat, { type: "game:play", cardId: "c1", chosenColor: "RED" });
ok((await until(cheat, (m) => m.type === "error")).code === "ILLEGAL_MOVE", "play outside a game rejected");
const t0 = Date.now(), o = await open(); send(o, { type: "play:online", playerCount: 4, ...who });
const q = await until(o, (m) => m.type === "queue:status"); ok(q.found === 1 && q.needed === 4, "queued 1/4");
await until(o, (m) => m.type === "game:view", 20000);
const dt = (Date.now() - t0) / 1000; ok(dt > 14 && dt < 17, `online match filled with bots after ${dt.toFixed(1)}s`);
process.exit(process.exitCode ?? 0);
