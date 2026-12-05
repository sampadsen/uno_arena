import { useState } from "react";
import { type GameMode } from "@arena/shared";
import { NameField, SizePicker } from "../components/Fields";
import { t, type Key } from "../i18n";
import { useNet } from "../net/store";
import { Link } from "../router";
import { profile, saveName } from "../profile";

/** Modes the server currently supports */
const SUPPORTED_MODES: GameMode[] = ["classic", "no-mercy", "all-wild", "flip", "flex"];

export function Friends({ code: pre, mode: m0 }: { code?: string | undefined; mode?: string | undefined }) {
  const { send, status } = useNet();
  const [name, setName] = useState(profile().name), [size, setSize] = useState(4), [code, setCode] = useState(pre ?? "");
  const [mode, setMode] = useState<GameMode>(
    (SUPPORTED_MODES.includes(m0 as GameMode) ? m0 : "classic") as GameMode
  ), [msg, setMsg] = useState("");
  const who = () => { const n = name.trim() || "Guest"; saveName(n); return { name: n, avatar: profile().avatar }; };
  const busy = status === "connecting";
  return (
    <main className="container entry wide">
      <h1>{t("choose.friends")}</h1>
      <NameField value={name} onChange={setName} />
      <div className="grid2">
        <form className="panel" onSubmit={(e) => { e.preventDefault(); send({ type: "room:create", playerCount: size, mode, ...who() }); }}>
          <h2>{t("friends.create")}</h2>
          <div className="field"><span>{t("setup.players")}</span><SizePicker options={[2, 3, 4, 5, 6]} value={size} onChange={setSize} /></div>
          <div className="field"><label htmlFor="md">{t("friends.mode")}</label>
            <select id="md" value={mode} onChange={(e) => setMode(e.target.value as GameMode)}>
              {SUPPORTED_MODES.map((g) => <option key={g} value={g}>{t(`mode.${g}.name` as Key)}</option>)}
            </select></div>
          <button className="btn btn-primary" disabled={busy}>{t("friends.create")}</button>
        </form>
        <form className="panel" onSubmit={(e) => { e.preventDefault(); if (!/^\d{6}$/.test(code)) return setMsg(t("room.invalidCode")); setMsg(""); send({ type: "room:join", code, ...who() }); }}>
          <h2>{t("friends.join")}</h2>
          <div className="field"><label htmlFor="rc">{t("friends.code")}</label>
            <input id="rc" inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} /></div>
          <button className="btn btn-secondary" disabled={busy}>{t("landing.joinRoom")}</button>
          <p className="status" role="status" data-error={msg || undefined}>{msg}</p>
        </form>
      </div>
      <Link to="/" className="back">{t("nav.home")}</Link>
    </main>
  );
}
