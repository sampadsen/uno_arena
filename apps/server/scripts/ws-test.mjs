/**
 * Comprehensive WebSocket integration test for Uno Arena.
 * Tests: connect → play:bots → PLAYING room:state → game:view → bots take turns → human plays → errors
 * 
 * Expected message order after fix:
 *   1. room:state  (phase=PLAYING, no token) — from startGame→sync
 *   2. game:view                              — from startGame→sync
 *   3. game:view                              — from turn→sync
 *   4. room:state  (phase=PLAYING, WITH token)— session token push
 */
import { WebSocket } from "ws";

const WS_URL = "ws://localhost:8787";

let passed = 0, failed = 0;

function check(label, condition, detail = "") {
  const icon = condition ? "✅" : "❌";
  if (condition) passed++; else failed++;
  console.log(`${icon} ${label}${detail ? ": " + detail : ""}`);
}

function makeQueue() {
  const pending = [];
  let waiter = null;
  return {
    push: (m) => { if (waiter) { const w = waiter; waiter = null; w(m); } else pending.push(m); },
    next: (ms = 8000) => new Promise((res, rej) => {
      if (pending.length) return res(pending.shift());
      waiter = res;
      setTimeout(() => { if (waiter === res) { waiter = null; rej(new Error(`Timeout after ${ms}ms`)); } }, ms);
    }),
    /** Drain all messages matching predicate for up to `ms` ms */
    drain: async (pred, ms = 30_000) => {
      const out = [];
      const deadline = Date.now() + ms;
      while (Date.now() < deadline) {
        let m;
        try { m = await new Promise((res, rej) => { if (pending.length) return res(pending.shift()); waiter = res; setTimeout(() => { if (waiter === res) { waiter = null; rej(new Error("drain timeout")); } }, Math.max(100, deadline - Date.now())); }); }
        catch { break; }
        if (pred(m)) out.push(m);
      }
      return out;
    }
  };
}

async function runTest() {
  console.log("\n═══════════════════════════════════════════════");
  console.log("  Uno Arena — Comprehensive Bot Game Test");
  console.log("═══════════════════════════════════════════════\n");

  // ── 1. CONNECT ─────────────────────────────────────────────────────────────
  console.log("🔌 Step 1: Connecting to", WS_URL);
  const q = makeQueue();
  const ws = new WebSocket(WS_URL, { origin: "" });
  ws.on("message", (data) => { try { q.push(JSON.parse(data.toString())); } catch {} });

  await new Promise((res, rej) => {
    ws.on("open", res);
    ws.on("error", rej);
    setTimeout(() => rej(new Error("Connection timeout")), 5000);
  }).catch(e => { check("WebSocket connects", false, e.message); process.exit(1); });
  check("WebSocket connects to ws://localhost:8787", ws.readyState === WebSocket.OPEN);

  const send = (obj) => ws.send(JSON.stringify(obj));

  // ── 2. PLAY:BOTS → expect PLAYING immediately ─────────────────────────────
  console.log("\n🎮 Step 2: play:bots (4 players, name=TestPlayer)");
  send({ type: "play:bots", playerCount: 4, name: "TestPlayer", avatar: "BLUE" });

  // ── 3. ROOM STATE: must be PLAYING right away (no LOBBY flash) ────────────
  console.log("\n🏠 Step 3: Room state (should be PLAYING immediately)");
  let roomState;
  try {
    // First message should be room:state from startGame→sync
    roomState = await q.next(5000);
    check("First message is room:state", roomState.type === "room:state", `type=${roomState.type}`);
    check("Phase is PLAYING immediately (no LOBBY flash)", roomState.room?.phase === "PLAYING", `phase=${roomState.room?.phase}`);
    check("Room kind is 'bots'", roomState.room?.kind === "bots", `kind=${roomState.room?.kind}`);
    check("4 players in room", roomState.room?.players?.length === 4, `count=${roomState.room?.players?.length}`);
    const bots = roomState.room?.players?.filter(p => p.isBot) ?? [];
    check("3 bots present", bots.length === 3, `bots=${bots.length}, names=${bots.map(b => b.name).join(",")}`);
    check("TestPlayer is in room", roomState.room?.players?.some(p => p.name === "TestPlayer" && !p.isBot), "found");
  } catch (e) {
    check("room:state received", false, e.message);
    ws.close(); process.exit(1);
  }

  // ── 4. GAME VIEW: board state ─────────────────────────────────────────────
  console.log("\n🃏 Step 4: Game view (board state)");
  let gameView = null, myId = null;
  try {
    // Second message: game:view from startGame→sync
    let msg = await q.next(5000);
    // Skip additional room:state if any (turn→sync can send room:state too)
    while (msg.type === "room:state") msg = await q.next(5000);
    gameView = msg;
    const v = gameView.view;
    myId = v?.you?.id;
    check("game:view received", gameView.type === "game:view", `type=${gameView.type}`);
    check("Player has 7 cards in hand", v?.you?.hand?.length === 7, `cards=${v?.you?.hand?.length}`);
    check("Draw pile has cards", (v?.drawCount ?? 0) > 0, `draw=${v?.drawCount}`);
    check("Discard pile has top card", v?.topDiscard !== null, `top=${v?.topDiscard?.defId}`);
    check("Current color is set", typeof v?.currentColor === "string", `color=${v?.currentColor}`);
    check("Current player is assigned", typeof v?.currentPlayerId === "string", `pid=${v?.currentPlayerId?.slice(0, 8)}`);
    check("Turn timer is running", (v?.turnSecondsLeft ?? 0) > 0, `secs=${v?.turnSecondsLeft}`);
    check("Playable card IDs list provided", Array.isArray(v?.you?.playableCardIds), `playable=${v?.you?.playableCardIds?.length}`);
    check("Direction set (CW or CCW)", v?.direction === "CLOCKWISE" || v?.direction === "COUNTERCLOCKWISE", `dir=${v?.direction}`);
    check("canPass is boolean", typeof v?.canPass === "boolean", `canPass=${v?.canPass}`);
    check("No winner yet", v?.winnerId === null, `winner=${v?.winnerId}`);
  } catch (e) {
    check("game:view received", false, e.message);
  }

  // ── 5. SESSION TOKEN: arrives after game starts ───────────────────────────
  console.log("\n🔑 Step 5: Session token delivery");
  let tokenReceived = false, myIdFromRoom = null;
  const tokenDeadline = Date.now() + 5000;
  while (Date.now() < tokenDeadline) {
    let m; try { m = await q.next(2000); } catch { break; }
    if (m.type === "room:state" && m.sessionToken) {
      tokenReceived = true;
      myIdFromRoom = m.room?.youId;
      check("Session token received", true, `token=${m.sessionToken.slice(0, 8)}...`);
      check("Room phase still PLAYING when token arrives", m.room?.phase === "PLAYING", `phase=${m.room?.phase}`);
      break;
    }
  }
  if (!tokenReceived) check("Session token received", false, "not seen in 5s");
  // Reconcile myId
  if (!myId && myIdFromRoom) myId = myIdFromRoom;

  // ── 6. BOTS TAKE TURNS ────────────────────────────────────────────────────
  console.log("\n🤖 Step 6: Bots take turns autonomously (watching 15 game:view updates)");
  let turnsObserved = 0, myTurnSeen = false, botTurnsSeen = 0, lastVer = gameView?.view?.version ?? 0;
  let winner = null;
  const botDeadline = Date.now() + 45_000;

  while (Date.now() < botDeadline && turnsObserved < 15) {
    let msg; try { msg = await q.next(8000); } catch { break; }
    if (msg.type !== "game:view") continue;
    const v = msg.view;
    if (v.version <= lastVer) continue;
    lastVer = v.version;
    turnsObserved++;
    const curPlayer = v.players.find(p => p.id === v.currentPlayerId);
    if (v.currentPlayerId === myId) myTurnSeen = true; else botTurnsSeen++;
    console.log(`  📋 Turn ${turnsObserved}: cur=${curPlayer?.name ?? "?"} (bot=${curPlayer?.isBot}), myHand=${v.you.hand.length}, draw=${v.drawCount}, lastEv=${v.last.map(e => e.type).join(",")}`);

    if (v.winnerId) { winner = v.players.find(p => p.id === v.winnerId); break; }

    // Human plays when it's our turn
    if (v.currentPlayerId === myId) {
      if (v.you.playableCardIds.length > 0) {
        const cardId = v.you.playableCardIds[0];
        const card = v.you.hand.find(c => c.id === cardId);
        const isWild = card?.defId === "wild" || card?.defId === "w4";
        console.log(`  🖱️  Human plays ${card?.defId}${isWild ? " (wild→RED)" : ""}`);
        send({ type: "game:play", cardId, ...(isWild ? { chosenColor: "RED" } : {}) });
      } else if (!v.canPass) {
        console.log(`  🖱️  Human draws (no playable cards)`);
        send({ type: "game:draw" });
      } else {
        console.log(`  🖱️  Human passes (just drew ${v.drawn})`);
        send({ type: "game:pass" });
      }
    }
  }

  check("Bots take turns autonomously (≥3 bot turns)", botTurnsSeen >= 3, `bot_turns=${botTurnsSeen}`);
  check("Human player's turn appears", myTurnSeen, `myId=${myId?.slice(0, 8)}, seen=${myTurnSeen}`);
  check("Received ≥5 game:view updates", turnsObserved >= 5, `updates=${turnsObserved}`);
  if (winner) { check("Game can reach a winner", true, `winner=${winner.name} (bot=${winner.isBot})`); }

  // ── 7. CARD PLAY VALIDATION ───────────────────────────────────────────────
  console.log("\n🖱️  Step 7: Card play validation");
  // Wait for our turn to test a proper play
  let tested = false;
  const playDeadline = Date.now() + 15_000;
  while (Date.now() < playDeadline && !tested) {
    let m; try { m = await q.next(5000); } catch { break; }
    if (m.type !== "game:view") continue;
    const v = m.view;
    if (v.winnerId || v.currentPlayerId !== myId) continue;
    if (v.you.playableCardIds.length > 0) {
      const cardId = v.you.playableCardIds[0];
      const card = v.you.hand.find(c => c.id === cardId);
      const isWild = card?.defId === "wild" || card?.defId === "w4";
      send({ type: "game:play", cardId, ...(isWild ? { chosenColor: "GREEN" } : {}) });
      let ack; try { ack = await q.next(5000); while (ack.type === "room:state") ack = await q.next(3000); } catch {}
      check("game:play accepted (responds with game:view)", ack?.type === "game:view", `response=${ack?.type}`);
      tested = true;
    } else if (!v.canPass) {
      send({ type: "game:draw" });
      let ack; try { ack = await q.next(5000); while (ack.type === "room:state") ack = await q.next(3000); } catch {}
      check("game:draw accepted (responds with game:view)", ack?.type === "game:view", `response=${ack?.type}`);
      tested = true;
    }
  }
  if (!tested) console.log("  ⏭️  Skipped card play test — didn't reach our turn in time");

  // ── 8. ERROR HANDLING ─────────────────────────────────────────────────────
  console.log("\n🔒 Step 8: Error handling");
  // a) Bad card ID
  send({ type: "game:play", cardId: "definitely-not-a-card" });
  try {
    let e = await q.next(3000); while (e.type !== "error") e = await q.next(3000);
    check("Illegal card ID → error response", e.type === "error", `code=${e.code}`);
    check("Error code is ILLEGAL_MOVE or NOT_YOUR_TURN", e.code === "ILLEGAL_MOVE" || e.code === "NOT_YOUR_TURN", `code=${e.code}`);
  } catch { check("Illegal card ID → error response", false, "timeout"); }

  // b) Bad JSON
  ws.send("not-valid-json");
  try {
    let e = await q.next(3000); while (e.type !== "error") e = await q.next(3000);
    check("Malformed JSON → error response", e.type === "error", `code=${e.code}`);
    check("Error code is BAD_REQUEST", e.code === "BAD_REQUEST", `code=${e.code}`);
  } catch { check("Malformed JSON → error response", false, "timeout"); }

  // c) Unknown intent type
  send({ type: "game:challengeUno", targetId: "fake-id" });  // valid protocol shape but may be rejected
  await new Promise(r => setTimeout(r, 200));  // just ensure no crash

  // ── RESULTS ───────────────────────────────────────────────────────────────
  ws.close();
  await new Promise(r => setTimeout(r, 300));
  console.log("\n═══════════════════════════════════════════════");
  console.log(`  ✅ Passed: ${passed}   ❌ Failed: ${failed}`);
  console.log("═══════════════════════════════════════════════\n");
  process.exit(failed > 0 ? 1 : 0);
}

runTest().catch(e => { console.error("\n💥 Test crashed:", e.message); process.exit(1); });
