import { useEffect, useRef, useState, type CSSProperties } from "react";
import { COLOR_SYMBOL, type CardColor, type PlayerView, type PublicPlayer } from "@arena/shared";
import { Card } from "../components/Card";
import { ActionOverlay } from "../components/ActionOverlay";
import { Avatar } from "../components/Fields";
import { propsOf } from "../cardProps";
import { t } from "../i18n";
import { navigate } from "../router";
import { useNet } from "../net/store";

const LIGHT_COLORS = ["RED", "YELLOW", "GREEN", "BLUE"] as const;
const DARK_COLORS  = ["PINK", "TEAL", "ORANGE", "PURPLE"] as const;
type OppPos = "top" | "left" | "right";

// ─── Route ───────────────────────────────────────────────────────────────────
export function Room() {
  const { room, view } = useNet();
  if (!room) return null;
  if (room.phase === "LOBBY") return <Lobby />;
  return view ? (room.phase === "RESULTS" ? <Results /> : <Table />) : null;
}

// ─── Lobby ───────────────────────────────────────────────────────────────────
function Lobby() {
  const { room, send, leave } = useNet(); const [copied, setCopied] = useState(false);
  if (!room) return null;
  const host = room.hostId === room.youId, link = `${location.origin}/join/${room.code}`;
  const copy = async (s: string) => { try { await navigator.clipboard.writeText(s); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* blocked */ } };
  return (
    <main className="container entry wide">
      <p className="dim">{t("friends.code")}</p>
      <p className="code" aria-label={room.code.split("").join(" ")}>{room.code}</p>
      <div className="row"><button className="btn btn-secondary" onClick={() => copy(room.code)}>{t("friends.copyCode")}</button>
        <button className="btn btn-secondary" onClick={() => copy(link)}>{t("friends.copyInvite")}</button>
        <span role="status">{copied ? t("friends.copied") : ""}</span></div>
      <h2>{room.players.length} / {room.maxPlayers}</h2>
      <ul className="plist">{room.players.map((p) => (
        <li key={p.id}><Avatar name={p.name} color={p.avatar} /><b>{p.name}</b>{p.isHost && <span className="tag">{t("friends.host")}</span>}
          <span className="dim">{p.connection}</span></li>))}</ul>
      {room.players.length < 2 && <p className="dim">{t("lobby.empty")}</p>}
      <div className="row">
        {host ? <button className="btn btn-primary" disabled={room.players.length < 2} onClick={() => send({ type: "lobby:start" })}>{t("friends.start")}</button>
          : <p className="dim">{t("friends.waitHost")}</p>}
        <button className="btn btn-secondary" onClick={() => { leave(); navigate("/"); }}>{t("game.leave")}</button>
      </div>
    </main>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function say(v: PlayerView): string {
  const nm = (id: string) => v.players.find((p) => p.id === id)?.name ?? "";
  return v.last.map((e) => e.type === "UNO" ? t("game.uno", { name: nm(e.actor) })
    : e.type === "PENALTY" ? t("game.penalty", { name: nm(e.actor), n: e.n ?? 0 })
    : e.type === "TIMEOUT" ? t("game.timeout", { name: nm(e.actor) })
    : e.type === "POWER_RESET" ? "⚡ All Power Cards reset!"
    : e.type === "POWER_FLIP" ? `⚡ ${nm(e.actor)} flipped power`
    : e.type === "FLIP" ? "🔄 Deck flipped!"
    : e.type === "CHALLENGE_WIN" ? `✅ ${nm(e.actor)} won the challenge`
    : e.type === "CHALLENGE_FAIL" ? `❌ ${nm(e.actor)} lost the challenge`
    : e.type === "DISCARD_COLOR" ? `🗑️ ${nm(e.actor)} discarded ${e.n ?? 0} cards`
    : e.type === "LEFT" ? t("game.left") : "").filter(Boolean).join(" · ");
}

/** Is this defId a wild/colorless card? */
function isWildDefId(defId: string, _side?: "LIGHT" | "DARK"): boolean {
  if (defId.startsWith("fx-wild-") || defId === "fx-wild-allflip") return true;
  if (defId === "fp-wild" || defId === "fp-wd2") return true;
  if (defId === "wild" || defId === "w4" || defId === "w10" || defId === "wsa" || defId === "wdc") return true;
  if (defId.startsWith("aw-")) return true;
  if (defId.startsWith("nm-w") || defId === "nm-roulette") return true;
  return false;
}

function positionOpps(players: PublicPlayer[], myId: string): { top: PublicPlayer[]; left?: PublicPlayer; right?: PublicPlayer } {
  const myIdx = players.findIndex((p) => p.id === myId);
  const n = players.length;
  const after = (k: number): PublicPlayer => players[(myIdx + k) % n]!;
  if (n <= 1) return { top: [] };
  if (n === 2) return { top: [after(1)] };
  if (n === 3) return { top: [], left: after(1), right: after(2) };
  // 4+ players: clockwise around table from You (bottom): left -> top... -> right
  const top: PublicPlayer[] = [];
  for (let k = 2; k <= n - 2; k++) top.push(after(k));
  return { left: after(1), top, right: after(n - 1) };
}

// ─── Card fan ─────────────────────────────────────────────────────────────────
function CardFan({ count, pos }: { count: number; pos: OppPos }) {
  const show = Math.min(Math.max(count, 0), 9);
  const mid = (show - 1) / 2;
  return (
    <div className={`card-fan card-fan--${pos}`}>
      {Array.from({ length: show }, (_, i) => (
        <div key={i} className="fan-back" style={{ "--fi": i - mid } as CSSProperties}>
          <Card faceDown />
        </div>
      ))}
      {count > 9 && <span className="fan-overflow">+{count - 9}</span>}
    </div>
  );
}

// ─── Opponent seat (boxless: floating nameplate + cards only) ────────────────
function OppPanel({ player, pos, isCurrent, powerState }: {
  player: PublicPlayer; pos: OppPos; isCurrent: boolean; powerState?: "GREEN" | "RED"
}) {
  return (
    <div className={`opp-panel opp-panel--${pos}`} data-turn={isCurrent || undefined}
         data-eliminated={player.eliminated || undefined}>
      <div className="opp-info">
        <Avatar name={player.name} color={player.avatar} />
        <div className="opp-meta">
          <b>{player.name}</b>
          <div className="opp-tags">
            <span className="opp-count" title={`${player.handCount} cards`}>{player.handCount}</span>
            {player.isBot && <span className="tag">{t("game.bot")}</span>}
            {!player.isBot && player.connection !== "ONLINE" && <span className="tag warn">{t("game.auto")}</span>}
            {player.eliminated && <span className="tag eliminated-tag">OUT</span>}
            {powerState && (
              <span className={`power-badge ${powerState === "GREEN" ? "power-green" : "power-red"}`}>
                {powerState === "GREEN" ? "⚡" : "🔴"}
              </span>
            )}
          </div>
        </div>
      </div>
      <CardFan count={player.handCount} pos={pos} />
    </div>
  );
}

// ─── Circular turn-order arrows between every player ──────────────────────────
function ellipticalArc(cx: number, cy: number, rx: number, ry: number, a1Deg: number, a2Deg: number) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const pt = (d: number) => [cx + rx * Math.sin(rad(d)), cy - ry * Math.cos(rad(d))] as const;
  const [x1, y1] = pt(a1Deg);
  const [x2, y2] = pt(a2Deg);
  const large = Math.abs(a2Deg - a1Deg) > 180 ? 1 : 0;
  const path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rx} ${ry} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  // Tangent along increasing angle at end point (x2, y2)
  const tx = rx * Math.cos(rad(a2Deg));
  const ty = ry * Math.sin(rad(a2Deg));
  const len = Math.hypot(tx, ty) || 1;
  const ux = tx / len, uy = ty / len;
  const nx = -uy, ny = ux;
  const headLen = 13, headHalf = 7.5;
  const tipX = x2 + ux * 2, tipY = y2 + uy * 2;
  const baseX = tipX - ux * headLen, baseY = tipY - uy * headLen;
  const head = `M ${(baseX + nx * headHalf).toFixed(1)} ${(baseY + ny * headHalf).toFixed(1)} L ${tipX.toFixed(1)} ${tipY.toFixed(1)} L ${(baseX - nx * headHalf).toFixed(1)} ${(baseY - ny * headHalf).toFixed(1)}`;
  return { path, head };
}

function TurnRing({ direction, playerCount }: { direction: string; playerCount: number }) {
  const cw = direction === "CLOCKWISE";
  // Angles (deg clockwise from 12 o'clock) sitting right in the gaps between players
  const angles: [number, number][] =
    playerCount <= 2
      ? [[42, 138], [222, 318]]
      : playerCount === 3
        ? [[-56, 56], [106, 164], [196, 254]]
        : [[18, 72], [108, 162], [198, 252], [288, 342]];

  const segs = angles.map(([a1, a2]) => ellipticalArc(150, 125, 132, 108, a1, a2));

  return (
    <div className="turn-ring" data-cw={cw} aria-label={direction} title={direction}>
      <svg className="turn-ring-svg" viewBox="0 0 300 250" preserveAspectRatio="none" fill="none">
        {/* Subtle full orbital track */}
        <ellipse cx="150" cy="125" rx="132" ry="108" className="turn-ring-track" />
        {/* Individual curved arrows between each pair of adjacent players */}
        {segs.map((s, i) => (
          <g key={i} className="turn-ring-seg">
            <path d={s.path} className="turn-ring-arc" />
            <path d={s.head} className="turn-ring-head" />
          </g>
        ))}
      </svg>
    </div>
  );
}

// ─── 3-D Draw Deck Stack (lower-left corner of the player) ────────────────────
function DrawStack({ count, disabled, mustDraw, onDraw }: { count: number; disabled: boolean; mustDraw: boolean; onDraw: () => void }) {
  const layers = count <= 0 ? 0 : Math.min(7, Math.max(1, Math.ceil(count / 12)));
  return (
    <div className="draw-deck-slot" data-urgent={mustDraw || undefined}>
      <button
        className="pile draw-stack-3d"
        disabled={disabled}
        onClick={onDraw}
        aria-label={`${t("game.draw")} (${count})`}
        title={mustDraw ? "No playable card — click to draw!" : disabled ? `${count} cards in deck` : `Draw card (${count} left)`}
      >
        {mustDraw && (
          <span className="draw-blink-sign" aria-hidden="true">
            DRAW <span className="draw-blink-arrow">↓</span>
          </span>
        )}
        <div className="stack-cube" style={{ "--layers": layers } as CSSProperties}>
          {Array.from({ length: layers }, (_, i) => (
            <div key={i} className="stack-slice" style={{ "--si": layers - i } as CSSProperties} aria-hidden="true" />
          ))}
          <div className="stack-top">
            <Card faceDown />
          </div>
        </div>
      </button>
      <span className="deck-count-pill">{count}</span>
    </div>
  );
}

// ─── Color picker ─────────────────────────────────────────────────────────────
function ColorPicker({ side, onPick, onCancel }: {
  side?: "LIGHT" | "DARK"; onPick: (c: string) => void; onCancel: () => void;
}) {
  const colors = side === "DARK" ? DARK_COLORS : LIGHT_COLORS;
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Choose color"
      onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <div className="panel">
        <h2>Choose a color</h2>
        <div className="colors">{colors.map((c) => (
          <button key={c} autoFocus={c === colors[0]} onClick={() => onPick(c)}
            style={{ background: `var(--c-${c.toLowerCase()})`, color: (c === "YELLOW" || c === "GREEN" || c === "TEAL" || c === "ORANGE") ? "#10141a" : "#fff" }}>
            <svg viewBox="0 0 24 24" width="22" height="22"><use href={`#sym-${COLOR_SYMBOL[c as CardColor]}`} /></svg>{c}
          </button>
        ))}</div>
      </div>
    </div>
  );
}

// ─── Game table ───────────────────────────────────────────────────────────────
function Table() {
  const { view, send, leave } = useNet();
  const [sel, setSel] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [ask, setAsk] = useState(false);
  const [useFlex, setUseFlex] = useState(false);
  const [, tick] = useState(0);
  const end = useRef(0);

  useEffect(() => {
    end.current = Date.now() + (view?.turnSecondsLeft ?? 0) * 1000;
    setSel(null); setUseFlex(false);
    const i = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(i);
  }, [view?.version]);

  if (!view) return null;
  const me = view.you.id, mine = view.currentPlayerId === me;
  const ok = new Set(view.you.playableCardIds);
  const flexOk = new Set(view.you.flexPlayableIds ?? []);
  const hand = view.you.hand;
  const ms = Math.max(0, end.current - Date.now());
  const col = view.currentColor as CardColor | null;
  const ov = hand.length <= 5 ? -0.08 : hand.length <= 9 ? 0.14 : hand.length <= 15 ? 0.26 : 0.34;
  const opps = positionOpps(view.players, me);
  const cur = view.players.find((p) => p.id === view.currentPlayerId);
  const flipSide = view.side; // "LIGHT" | "DARK" | undefined
  const myPower = view.powerCards?.[me];

  // Is currently selected card playable as flex?
  const selCanFlex = sel !== null && flexOk.has(sel) && myPower === "GREEN";
  // Is selected card a wild-needing card?
  const selDefId = sel ? hand.find(c => c.id === sel)?.defId : undefined;
  const selIsWild = selDefId ? isWildDefId(selDefId, flipSide) : false;

  const doPlay = (color?: string) => {
    if (!sel) return;
    if (useFlex) {
      send({ type: "game:flex", cardId: sel, ...(color ? { chosenColor: color } : {}) });
    } else {
      send({ type: "game:play", cardId: sel, ...(color ? { chosenColor: color } : {}) });
    }
    setSel(null); setPick(false); setUseFlex(false);
  };

  const onPlay = () => {
    if (!sel) return;
    if (selIsWild) { setPick(true); return; }
    doPlay();
  };

  // Challenge / accept modals
  const myTurn = mine;
  const nextPid = view.currentPlayerId; // server advances cur after pending
  const iAmChallenger = view.pendingChallenge?.challengerId === me;
  const iAmTargetActor = view.pendingTarget?.actorId === me;

  return (
    <main className="table-board" data-layout={view.players.length} aria-label="Game table"
          data-flip-side={flipSide}>

      {/* ── Top mode banners (Flip side / Flex power) ── */}
      {(flipSide || (view.mode === "flex" && view.powerCards)) && (
        <div className="board-banners">
          {flipSide && (
            <div className={`flip-side-banner flip-side-banner--${flipSide.toLowerCase()}`}>
              {flipSide === "LIGHT" ? "☀️ LIGHT SIDE" : "🌑 DARK SIDE"}
            </div>
          )}
          {view.mode === "flex" && view.powerCards && (
            <div className="power-row">
              {view.players.map(p => (
                <div key={p.id} className={`power-card-mini ${view.powerCards![p.id] === "GREEN" ? "power-green" : "power-red"}`}>
                  <span>{p.name.slice(0, 5)}</span>
                  <span>{view.powerCards![p.id] === "GREEN" ? "⚡" : "🔴"}</span>
                </div>
              ))}
            </div>
          )}
          {view.mode === "flex" && myPower && (
            <div className={`my-power-badge ${myPower === "GREEN" ? "power-green" : "power-red"}`}>
              {myPower === "GREEN" ? "⚡ Power Ready" : "🔴 Power Used"}
            </div>
          )}
        </div>
      )}

      {/* ── Opponent seats (desktop: around table; mobile: compact top strip in CW order) ── */}
      <div className="opps-strip" data-cw={view.direction === "CLOCKWISE"}>
        {opps.left  && <OppPanel player={opps.left}  pos="left"  isCurrent={opps.left.id  === view.currentPlayerId} {...(view.powerCards?.[opps.left.id]  ? { powerState: view.powerCards[opps.left.id] }  : {})} />}
        {opps.top.length > 0 && (
          <div className="opp-top-group">
            {opps.top.map(p => (
              <OppPanel key={p.id} player={p} pos="top" isCurrent={p.id === view.currentPlayerId} {...(view.powerCards?.[p.id] ? { powerState: view.powerCards[p.id] } : {})} />
            ))}
          </div>
        )}
        {opps.right && <OppPanel player={opps.right} pos="right" isCurrent={opps.right.id === view.currentPlayerId} {...(view.powerCards?.[opps.right.id] ? { powerState: view.powerCards[opps.right.id] } : {})} />}
      </div>

      {/* ── Center discard pile ringed by inter-player direction arrows ── */}
      <div className="board-center">
        <div className="arena-stage">
          <TurnRing direction={view.direction} playerCount={view.players.length} />
          <div className="pile-area">
            {view.topDiscard && <Card {...propsOf(view.topDiscard.defId, flipSide)} />}
          </div>
        </div>
        {col && (
          <div
            className="chip"
            aria-label={col}
            title={col}
            style={{
              "--chip-c": `var(--c-${col.toLowerCase()})`,
              color: (col === "YELLOW" || col === "GREEN" || col === "TEAL" || col === "ORANGE") ? "#10141a" : "#fff",
            } as CSSProperties}
          >
            <svg viewBox="0 0 24 24" width="18" height="18"><use href={`#sym-${COLOR_SYMBOL[col]}`} /></svg>
          </div>
        )}
      </div>

      {/* ── Status / timer ── */}
      <div className="status-bar" aria-live="polite">
        <b>{mine ? t("game.yourTurn") : t("game.theirTurn", { name: cur?.name ?? "" })}</b>{" "}
        <span className="dim">{view.direction === "CLOCKWISE" ? "↻" : "↺"} {Math.ceil(ms / 1000)}s</span>
        <div className="timer">
          <i style={{ width: `${Math.min(100, (ms / 20000) * 100)}%` }} data-low={ms < 6000 || undefined} />
        </div>
        <p className="dim">{say(view)}</p>
      </div>

      {/* ── 3-D Draw Stack (lower-left corner of player) ── */}
      <DrawStack
        count={view.drawCount}
        disabled={!mine || view.canPass}
        mustDraw={mine && !view.canPass && !iAmChallenger && !iAmTargetActor && ok.size === 0 && !(myPower === "GREEN" && flexOk.size > 0)}
        onDraw={() => send({ type: "game:draw" })}
      />

      {/* ── Human hand ── */}
      <div className="hand" style={{ "--ov": ov } as CSSProperties}>
        {hand.map((c) => (
          <button key={c.id} className="hc"
            aria-pressed={sel === c.id}
            data-sel={sel === c.id || undefined}
            data-playable={mine && (ok.has(c.id) || flexOk.has(c.id)) && sel !== c.id ? true : undefined}
            data-flex={mine && flexOk.has(c.id) && !ok.has(c.id) ? true : undefined}
            onClick={() => { setSel(sel === c.id ? null : c.id); setUseFlex(false); }}>
            <Card {...propsOf(c.defId, flipSide)} />
          </button>
        ))}
      </div>

      {/* ── Action buttons ── */}
      <div className="actions">
        {/* Flex toggle: show when selected card can use flex side */}
        {mine && sel && selCanFlex && (
          <button className={`btn ${useFlex ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setUseFlex(v => !v)}>
            {useFlex ? "⚡ Flex Side" : "Regular Side"}
          </button>
        )}
        <button className="btn btn-primary"
          disabled={!mine || !sel || (!ok.has(sel) && !(useFlex && flexOk.has(sel)))}
          onClick={onPlay}>{t("game.play")}</button>
        <button className="btn btn-secondary" disabled={!mine || !view.canPass}
          onClick={() => send({ type: "game:pass" })}>{t("game.pass")}</button>
        <button className="btn btn-secondary" disabled={!mine || view.canPass}
          onClick={() => send({ type: "game:draw" })}>{t("game.draw")}</button>
        <button className="btn btn-danger" onClick={() => setAsk(true)}>{t("game.leave")}</button>
      </div>

      {/* ── Wild color picker ── */}
      {pick && (
        <ColorPicker {...(flipSide ? { side: flipSide } : {})} onPick={(c) => doPlay(c)} onCancel={() => setPick(false)} />
      )}

      {/* ── Challenge / Accept modal (W4 or WD2/WDC) ── */}
      {iAmChallenger && view.pendingChallenge && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Challenge?">
          <div className="panel">
            <h2>{view.pendingChallenge.type === "w4" ? "Challenge Wild +4?" : "Challenge Wild Draw?"}</h2>
            <p className="dim">Did they have a playable card?</p>
            <div className="row">
              <button className="btn btn-danger" autoFocus onClick={() => send({ type: "game:challenge" })}>
                Challenge!
              </button>
              <button className="btn btn-secondary" onClick={() => send({ type: "game:accept" })}>
                Accept Penalty
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Target picker modal (Flex wild-tgt-d2 / wild-d4 flex) ── */}
      {iAmTargetActor && view.pendingTarget && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Choose target">
          <div className="panel">
            <h2>Choose a target player</h2>
            <div className="target-list">
              {view.players.filter(p => p.id !== me && !p.eliminated).map(p => (
                <button key={p.id} className="btn btn-secondary target-btn"
                  onClick={() => send({ type: "game:target", targetId: p.id })}>
                  <Avatar name={p.name} color={p.avatar} />
                  {p.name} ({p.handCount} cards)
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Leave confirm ── */}
      {ask && (
        <div className="modal" role="alertdialog" aria-modal="true" aria-label="Leave game?">
          <div className="panel">
            <h2>Leave game?</h2><p>You may not be able to rejoin.</p>
            <div className="row">
              <button className="btn btn-danger" onClick={() => { leave(); navigate("/"); }}>{t("game.leave")}</button>
              <button className="btn btn-secondary" autoFocus onClick={() => setAsk(false)}>{t("game.cancel")}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Action card overlay ── */}
      <ActionOverlay view={view} />

      {/* ── SVG sprite ── */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><defs>
        <symbol id="sym-diamond"  viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12Z" fill="currentColor"/></symbol>
        <symbol id="sym-triangle" viewBox="0 0 24 24"><path d="M12 3 22 21H2Z" fill="currentColor"/></symbol>
        <symbol id="sym-circle"   viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/></symbol>
        <symbol id="sym-square"   viewBox="0 0 24 24"><path d="M3 3h18v18H3Z" fill="currentColor"/></symbol>
        <symbol id="sym-cross"    viewBox="0 0 24 24"><path d="M4 4l16 16M20 4L4 20" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></symbol>
        <symbol id="sym-hexagon"  viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7z" fill="currentColor"/></symbol>
        <symbol id="sym-star"     viewBox="0 0 24 24"><path d="M12 2l3 7h7l-6 4 2 7-6-4-6 4 2-7-6-4h7z" fill="currentColor"/></symbol>
        <symbol id="sym-crescent" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 1 1-9-9z" fill="currentColor"/></symbol>
      </defs></svg>
    </main>
  );
}

// ─── Results ──────────────────────────────────────────────────────────────────
function Results() {
  const { view, room, send, leave } = useNet();
  if (!view || !room) return null;
  const win = view.players.find((p) => p.id === view.winnerId);
  const rank = [...view.players].sort((a, b) => a.id === view.winnerId ? -1 : b.id === view.winnerId ? 1 : a.handCount - b.handCount);
  return (
    <main className="container entry wide">
      <h1>{win?.id === view.you.id ? t("game.youWin") : t("game.winner", { name: win?.name ?? "" })}</h1>
      <ol className="plist">{rank.map((p) =>
        <li key={p.id}><Avatar name={p.name} color={p.avatar} /><b>{p.name}</b>
          {p.isBot && <span className="tag">{t("game.bot")}</span>}
          <span className="dim">{t("game.cardsLeft", { n: p.handCount })}</span></li>)}
      </ol>
      <div className="row">
        {room.hostId === room.youId
          ? <button className="btn btn-primary" onClick={() => send({ type: "lobby:start" })}>{t("game.again")}</button>
          : <p className="dim">{t("friends.waitHost")}</p>}
        <button className="btn btn-secondary" onClick={() => { leave(); navigate("/"); }}>{t("game.home")}</button>
      </div>
    </main>
  );
}
