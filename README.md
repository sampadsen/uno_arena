# UNO ARENA (working name, see `packages/shared/src/brand.ts`)

## Layers (dependencies point down only)
```
apps/web (UI) -> client store -> network client
                                    | WebSocket, ClientIntent in / ServerMessage out
apps/server (rooms, sessions, rate limits, timers) -> packages/engine (pure, no I/O)
                                                         -> mode rules (one per mode) + /game-data/<mode>/*.json
packages/shared: card schemas, GameModeRules interface, wire protocol (zod), brand
```
## Decisions
- **Server is the truth.** Clients send intents (IDs only). They receive a per-player `PlayerView`; opponents appear as counts.
- **No rules on the client.** The server sends `playableCardIds`, so UI highlighting never duplicates engine logic.
- **Engine is pure.** Mode methods take state + injected `Rng`, return `Outcome`. Deterministic tests, replayable event log.
- **Hidden state has one exit:** `toPlayerView()`. `BaseGameState` is never serialised, logged in production, or persisted with hands.
- **Data-driven decks.** Cards are zod-validated JSON; a Flip card is one definition with two faces; REFERENCE/TABLE_COMPONENT are filtered out of every deal.
- **Colour is never the only signal:** `COLOR_SYMBOL` assigns each colour a shape.

## Run
```
npm install
npm run dev -w apps/server      # WebSocket server on :8787 (/health for status)
npm run dev -w apps/web         # client on :5173
npm test -w apps/server         # engine + deck tests;  npm run smoke -w apps/server  (live server check)
```
Production: set `CLIENT_URL` (allowed origin) and `PORT` on the server, `VITE_WS_URL=wss://your-server` on the client build.

## Play modes
Friends (private room, 2-6), vs Bots (2-4), Online (2-4: waits up to 15s, then fills empty seats with labelled bots). Every turn has a 12s server timer.
Leaving removes you from the game. A dropped connection hands your seat to a bot until you reconnect.

## Server robustness
Zod-validated 4KB messages, token-bucket rate limit, per-IP connection cap, failed-code lockout, slow-consumer cutoff, heartbeat,
per-handler try/catch that destroys only the failing room, process-level error handlers, idle-room GC, graceful shutdown.
Rooms live in one process's memory. Scaling past one instance needs sticky routing plus shared room state (not built).

## Status
Done: architecture, landing, play-mode selection, server, matchmaking, bots, timers, reconnect, Classic mode end to end.
Not built yet: No Mercy, All Wild, Flip, Flex, Dare, Party, Teams rules; UNO call/challenge (UNO is auto-announced); Wild Draw Four challenge;
PostgreSQL persistence, sounds, PWA, card library, Playwright tests.
IP note: "UNO" and several variant names are third-party trademarks. Rename before public launch (one constant).
