import { useEffect, useRef, useState } from "react";
import type { PlayerView } from "@arena/shared";
import { Card } from "./Card";
import { propsOf } from "../cardProps";

/* ── Types ────────────────────────────────────────────────────────────────── */

interface ActionBanner {
  key: number;          // unique id for React transition
  emoji: string;        // big emoji
  title: string;        // e.g. "+4", "SKIP!", "REVERSE!"
  sub: string;          // e.g. "Player draws 4!"
  color: string;        // accent CSS color
  defId?: string | undefined;       // card defId to render
  side?: "LIGHT" | "DARK" | undefined;
  kind: string;         // action kind (for CSS class)
}

/* ── Helper: derive a banner from the last-events array ──────────────────── */

function deriveBanner(
  last: PlayerView["last"],
  players: PlayerView["players"],
  side?: "LIGHT" | "DARK",
): ActionBanner | null {
  const nm = (id: string) => players.find(p => p.id === id)?.name ?? "Player";

  // Look for the PLAY event first to get the defId
  const playEv = last.find(e => e.type === "PLAY");
  const defId = playEv?.defId;
  const actor = playEv ? nm(playEv.actor) : "";

  // Skip event  — someone got skipped
  const skipEv = last.find(e => e.type === "SKIP");
  if (skipEv) {
    return {
      key: Date.now(),
      emoji: "🚫",
      title: "SKIP!",
      sub: `${nm(skipEv.actor)} got blocked!`,
      color: "#ef4444",
      defId,
      kind: "skip",
    };
  }

  // Penalty event  — someone draws cards (+2, +4, +6, etc.)
  const penEv = last.find(e => e.type === "PENALTY");
  if (penEv && penEv.n && penEv.n >= 2) {
    return {
      key: Date.now(),
      emoji: penEv.n >= 6 ? "💀" : penEv.n >= 4 ? "🔥" : "⚡",
      title: `+${penEv.n}`,
      sub: `${nm(penEv.actor)} draws ${penEv.n}!`,
      color: penEv.n >= 4 ? "#ef4444" : "#f59e0b",
      defId,
      kind: "draw",
    };
  }

  // Reverse direction
  if (defId) {
    const props = propsOf(defId, side);
    if (props.action === "REVERSE") {
      return {
        key: Date.now(),
        emoji: "🔄",
        title: "REVERSE!",
        sub: `${actor} reversed the direction!`,
        color: "#3b82f6",
        defId,
        kind: "reverse",
      };
    }
  }

  // Flip event (UNO Flip)
  const flipEv = last.find(e => e.type === "FLIP");
  if (flipEv) {
    return {
      key: Date.now(),
      emoji: "🌗",
      title: "FLIP!",
      sub: "The whole deck flipped!",
      color: "#a855f7",
      defId,
      kind: "flip",
    };
  }

  // Challenge win / fail
  const chalWin = last.find(e => e.type === "CHALLENGE_WIN");
  if (chalWin) {
    return {
      key: Date.now(),
      emoji: "✅",
      title: "CAUGHT!",
      sub: `${nm(chalWin.actor)} won the challenge!`,
      color: "#22c55e",
      defId,
      kind: "challenge",
    };
  }
  const chalFail = last.find(e => e.type === "CHALLENGE_FAIL");
  if (chalFail) {
    return {
      key: Date.now(),
      emoji: "❌",
      title: "FAILED!",
      sub: `${nm(chalFail.actor)} lost the challenge!`,
      color: "#ef4444",
      defId,
      kind: "challenge",
    };
  }

  // UNO callout
  const unoEv = last.find(e => e.type === "UNO");
  if (unoEv) {
    return {
      key: Date.now(),
      emoji: "🎯",
      title: "UNO!",
      sub: `${nm(unoEv.actor)} has one card left!`,
      color: "#f59e0b",
      defId,
      kind: "uno",
    };
  }

  return null;
}

/* ── Component ────────────────────────────────────────────────────────────── */

const DISPLAY_MS = 2200;

export function ActionOverlay({ view }: { view: PlayerView }) {
  const [banner, setBanner] = useState<ActionBanner | null>(null);
  const prevVersion = useRef(view.version);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    // Only trigger on version change (new turn)
    if (view.version === prevVersion.current) return;
    prevVersion.current = view.version;

    const b = deriveBanner(view.last, view.players, view.side);
    if (!b) return;
    b.side = view.side;

    // Show it
    setBanner(b);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setBanner(null), DISPLAY_MS);

    return () => clearTimeout(timer.current);
  }, [view.version, view.last, view.players]);

  if (!banner) return null;

  return (
    <div className={`action-overlay action-overlay--${banner.kind}`} key={banner.key}
      style={{ "--ao-accent": banner.color } as React.CSSProperties}>

      {/* Background burst particles */}
      <div className="ao-burst" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className="ao-particle" style={{ "--pi": i } as React.CSSProperties} />
        ))}
      </div>

      {/* Shockwave ring */}
      <div className="ao-ring" aria-hidden="true" />

      {/* Card + text cluster */}
      <div className="ao-content">
        {banner.defId && (
          <div className="ao-card">
            <Card {...propsOf(banner.defId, banner.side)} />
          </div>
        )}
        <div className="ao-text">
          <span className="ao-emoji">{banner.emoji}</span>
          <h2 className="ao-title">{banner.title}</h2>
          <p className="ao-sub">{banner.sub}</p>
        </div>
      </div>
    </div>
  );
}
