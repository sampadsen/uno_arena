import { create } from "zustand";
import type { ClientIntent, ErrorCode, PlayerView, ServerMessage } from "@arena/shared";

export type RoomMsg = Extract<ServerMessage, { type: "room:state" }>["room"];
type Queue = { found: number; needed: number; secondsLeft: number };
interface Net {
  status: "idle" | "connecting" | "open" | "reconnecting";
  room: RoomMsg | null; view: PlayerView | null; queue: Queue | null; error: ErrorCode | null;
  send: (i: ClientIntent) => void; leave: () => void; clearError: () => void; boot: () => void;
}
const KEY = "arena.token";
const store = (v?: string | null) => { try { if (v === undefined) return localStorage.getItem(KEY); if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ } return null; };
const URL_ = (import.meta.env.VITE_WS_URL as string | undefined) ?? `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:8787`;
const FRESH = new Set(["room:create", "room:join", "play:bots", "play:online"]);

let ws: WebSocket | null = null, retry = 0, want = false, pending: ClientIntent[] = [];

export const useNet = create<Net>((set, get) => {
  const raw = (i: ClientIntent) => ws?.send(JSON.stringify(i));
  const reset = () => set({ room: null, view: null, queue: null });
  function connect() {
    if (ws && ws.readyState <= 1) return;
    set({ status: retry ? "reconnecting" : "connecting" });
    const sock = (ws = new WebSocket(URL_));
    sock.onopen = () => { retry = 0; set({ status: "open" }); const tok = store(); if (tok) raw({ type: "room:resume", sessionToken: tok }); pending.splice(0).forEach(raw); };
    sock.onmessage = (e) => { try { onMsg(JSON.parse(e.data as string) as ServerMessage); } catch { /* ignore malformed */ } };
    sock.onerror = () => sock.close();
    sock.onclose = () => { if (ws !== sock) return; ws = null; if (!want) return; set({ status: "reconnecting" }); setTimeout(connect, Math.min(8000, 1000 * 2 ** retry++)); };
  }
  function onMsg(m: ServerMessage) {
    if (m.type === "room:state") { if (m.sessionToken) store(m.sessionToken); set({ room: m.room, queue: null }); }
    else if (m.type === "game:view") set({ view: m.view });
    else if (m.type === "queue:status") set({ queue: { found: m.found, needed: m.needed, secondsLeft: m.secondsLeft } });
    else if (m.type === "error") {
      if (m.code === "SESSION_INVALID" || m.code === "ROOM_EXPIRED") { store(null); reset(); }
      set({ error: m.code });
    }
  }
  return {
    status: "idle", room: null, view: null, queue: null, error: null,
    send: (i) => { want = true; if (FRESH.has(i.type)) { store(null); set({ view: null, room: null }); } if (ws?.readyState === 1) raw(i); else { pending.push(i); connect(); } },
    leave: () => { if (ws?.readyState === 1) raw({ type: "room:leave" }); store(null); reset(); },
    clearError: () => set({ error: null }),
    boot: () => { if (store()) { want = true; connect(); } },
  };
});
