import { create } from "zustand";

export type Motion = "full" | "reduced" | "off";
const KEY = "arena.motion";
function initial(): Motion {
  try { const v = localStorage.getItem(KEY); if (v === "full" || v === "reduced" || v === "off") return v; } catch { /* storage unavailable */ }
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced" : "full";
}
export const useSettings = create<{ motion: Motion; setMotion: (m: Motion) => void }>((set) => ({
  motion: initial(),
  setMotion: (m) => { try { localStorage.setItem(KEY, m); } catch { /* ignore */ } document.documentElement.dataset.motion = m; set({ motion: m }); },
}));
document.documentElement.dataset.motion = useSettings.getState().motion;
