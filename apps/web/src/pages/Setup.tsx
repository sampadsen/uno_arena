import { useState, type FormEvent } from "react";
import { NameField, SizePicker } from "../components/Fields";
import { t } from "../i18n";
import { useNet } from "../net/store";
import { Link } from "../router";
import { profile, saveName } from "../profile";

type BotMode = "classic" | "no-mercy" | "all-wild" | "flip" | "flex";

const MODES: { id: BotMode; label: string; desc: string; emoji: string }[] = [
  { id: "classic",  label: "Classic",   desc: "Standard 108-card UNO",           emoji: "🃏" },
  { id: "no-mercy", label: "No Mercy",  desc: "+2/+4 stack · Wild+10 · Skip All", emoji: "💀" },
  { id: "all-wild", label: "All Wild",  desc: "Every card always playable",       emoji: "🌈" },
  { id: "flip",     label: "Flip",      desc: "Two-sided Light/Dark deck",        emoji: "🔄" },
  { id: "flex",     label: "Flex",      desc: "Power Cards · Flex abilities",     emoji: "⚡" },
];

/** Bots and Online share one screen: pick 2, 3 or 4 players, then press play. */
export function Setup({ kind }: { kind: "bots" | "online" }) {
  const { send, queue, status } = useNet();
  const [size, setSize] = useState(4), [name, setName] = useState(profile().name);
  const [mode, setMode] = useState<BotMode>("classic");
  const busy = status === "connecting";
  function go(e: FormEvent) {
    e.preventDefault(); const n = name.trim() || "Guest"; saveName(n);
    if (kind === "bots") send({ type: "play:bots", playerCount: size, name: n, avatar: profile().avatar, mode });
    else send({ type: "play:online", playerCount: size, name: n, avatar: profile().avatar });
  }
  if (queue) return (
    <main className="container entry" aria-live="polite">
      <h1>{t("online.searching")}</h1>
      <div className="search" aria-hidden="true">{Array.from({ length: queue.needed }, (_, i) => <i key={i} data-on={i < queue.found || undefined} />)}</div>
      <p>{t("online.found", { found: queue.found, needed: queue.needed })}</p>
      <p className="status">{t("online.seconds", { s: queue.secondsLeft })}</p>
      <button className="btn btn-secondary" onClick={() => send({ type: "online:cancel" })}>{t("online.cancel")}</button>
    </main>
  );
  return (
    <main className="container entry">
      <h1>{t(kind === "bots" ? "choose.bots" : "choose.online")}</h1>
      <form onSubmit={go}>
        <NameField value={name} onChange={setName} />
        <div className="field"><span id="pl">{t("setup.players")}</span><SizePicker options={[2, 3, 4]} value={size} onChange={setSize} /></div>

        {kind === "bots" && (
          <div className="field mode-picker-field">
            <span className="mode-picker-label">Game Mode</span>
            <div className="mode-picker" role="radiogroup" aria-label="Game mode">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  className={`mode-btn${mode === m.id ? " mode-btn--active" : ""}`}
                  onClick={() => setMode(m.id)}
                >
                  <span className="mode-btn-emoji">{m.emoji}</span>
                  <span className="mode-btn-name">{m.label}</span>
                  <span className="mode-btn-desc">{m.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <button className="btn btn-primary" type="submit" disabled={busy}>{t(kind === "bots" ? "setup.play" : "setup.findMatch")}</button>
      </form>
      <Link to="/" className="back">{t("nav.home")}</Link>
    </main>
  );
}
