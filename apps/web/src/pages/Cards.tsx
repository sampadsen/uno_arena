import { useState } from "react";
import { Card } from "../components/Card";
import { Link } from "../router";
import type { CardProps } from "../components/Card";

// ─── Types ────────────────────────────────────────────────────────────────────
type CardEntry = {
  id: string;
  name: string;
  emoji: string;
  qty: string;         // how many in the deck
  card: CardProps;
  badge: string;
  badgeClass: string;
  rule: string;
  tip?: string;
};

// ─── Real card data — from classicDefs() in @arena/shared ────────────────────
// The deck has: 4 colors × {one 0, two each 1-9, 2 Skip, 2 Rev, 2 Draw-Two} + 4 Wild + 4 Wild-Draw-Four = 108 cards

const NUMBER_CARDS: CardEntry[] = [
  {
    id: "zero",
    name: "Zero",
    emoji: "0️⃣",
    qty: "4 (one per color)",
    card: { color: "RED", value: 0 },
    badge: "Number",
    badgeClass: "badge-num",
    rule: "Play on any card of the same color, or on another 0 in any color.",
    tip: "Zero is the only number that appears once per color — all others have 2 copies. It's rarer than you think.",
  },
  {
    id: "one",
    name: "One",
    emoji: "1️⃣",
    qty: "8 (two per color)",
    card: { color: "BLUE", value: 1 },
    badge: "Number",
    badgeClass: "badge-num",
    rule: "Play on any card of the same color, or on another 1 in any color.",
  },
  {
    id: "two",
    name: "Two",
    emoji: "2️⃣",
    qty: "8 (two per color)",
    card: { color: "YELLOW", value: 2 },
    badge: "Number",
    badgeClass: "badge-num",
    rule: "Play on any card of the same color, or on another 2 in any color.",
  },
  {
    id: "three-nine",
    name: "Three through Nine",
    emoji: "🔢",
    qty: "56 (2 × 7 values × 4 colors)",
    card: { color: "GREEN", value: 7 },
    badge: "Number",
    badgeClass: "badge-num",
    rule: "Play on any card of the same color, or on the same number in any color. No special effect — these are your bread-and-butter cards.",
    tip: "Higher numbers score more points when your opponent wins, so try to play them early.",
  },
];

const ACTION_CARDS: CardEntry[] = [
  {
    id: "skip",
    name: "Skip",
    emoji: "⛔",
    qty: "8 (two per color)",
    card: { color: "RED", action: "SKIP" },
    badge: "Action",
    badgeClass: "badge-action",
    rule: "The next player in turn order completely loses their turn — they neither draw nor play.",
    tip: "In a 2-player game this is extremely powerful: you get to go again immediately. Always save at least one Skip for the endgame.",
  },
  {
    id: "reverse",
    name: "Reverse",
    emoji: "🔄",
    qty: "8 (two per color)",
    card: { color: "GREEN", action: "REVERSE" },
    badge: "Action",
    badgeClass: "badge-action",
    rule: "Flips the direction of play. If it was going clockwise it now goes counter-clockwise, and vice versa. Play on matching color or on another Reverse.",
    tip: "In a 2-player game, Reverse acts exactly like Skip — the same player gets another turn. In 3+ players it changes who benefits from your next action card.",
  },
  {
    id: "draw-two",
    name: "Draw Two (+2)",
    emoji: "✌️",
    qty: "8 (two per color)",
    card: { color: "YELLOW", label: "+2" },
    badge: "Action",
    badgeClass: "badge-action",
    rule: "The next player must draw 2 cards AND lose their turn. They cannot play anything. Play on matching color or on another Draw Two.",
    tip: "In this game +2 cards do NOT stack by default (stacking is a No Mercy mode feature). The penalty always lands on the immediate next player.",
  },
];

const WILD_CARDS: CardEntry[] = [
  {
    id: "wild",
    name: "Wild",
    emoji: "🌈",
    qty: "4",
    card: { action: "WILD" },
    badge: "Wild",
    badgeClass: "badge-wild",
    rule: "Can be played at ANY time on your turn, regardless of the current color or number. After playing, you choose which color continues play. No penalty for the next player.",
    tip: "The Wild is purely strategic — no punishment, just a color change. Best used when you are stuck and every other card in your hand is unplayable.",
  },
  {
    id: "w4",
    name: "Wild Draw Four (+4)",
    emoji: "💥",
    qty: "4",
    card: { action: "WILD", label: "+4" },
    badge: "Wild",
    badgeClass: "badge-wild",
    rule: "You choose a new color AND the next player must draw 4 cards and lose their turn. You may only play this if you have NO card in your hand matching the current color.",
    tip: "This is technically a 'bluffing' card — the game server enforces the color restriction. If you play it illegally the server will reject the move (ILLEGAL_MOVE). Always try to exhaust your color matches first.",
  },
];

// ─── Sections definition ──────────────────────────────────────────────────────
type Section = { id: string; title: string; subtitle: string; count: string; entries: CardEntry[] };

const SECTIONS: Section[] = [
  {
    id: "numbers",
    title: "Number Cards",
    subtitle: "The bulk of the deck — 76 cards across 4 colors.",
    count: "76",
    entries: NUMBER_CARDS,
  },
  {
    id: "action",
    title: "Action Cards",
    subtitle: "Colored cards with a special effect — 24 cards across 4 colors.",
    count: "24",
    entries: ACTION_CARDS,
  },
  {
    id: "wild",
    title: "Wild Cards",
    subtitle: "Colorless powerhouses — always playable, always game-changing. 8 total.",
    count: "8",
    entries: WILD_CARDS,
  },
];

// Color strip for the top of each card tile
const STRIP_COLOR: Record<string, string> = {
  "badge-wild":   "linear-gradient(90deg, #7c3aed, #a855f7, #ec4899)",
  "badge-action": "linear-gradient(90deg, #d7353f, #f59e0b, #16a34a, #2563eb)",
  "badge-num":    "linear-gradient(90deg, #374151, #6b7280)",
};

// ─── Component ────────────────────────────────────────────────────────────────
export function Cards() {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => setOpen(open === id ? null : id);

  return (
    <main className="cards-page">

      {/* ── Hero ── */}
      <div className="cards-hero container">
        <Link to="/" className="back">← Back to Home</Link>
        <h1 className="cards-title"><span className="cards-title-icon">🃏</span>UNO Arena — Card Guide</h1>
        <p className="cards-subtitle">
          Every card that appears in your UNO Arena deck, with its exact rule as enforced by the game server.
          The deck is the <strong>Classic 108-card deck</strong> used across all game modes.
        </p>
        {/* Deck composition pill row */}
        <div className="deck-pills">
          <span className="deck-pill deck-pill--num">🔢 Number Cards — 76</span>
          <span className="deck-pill deck-pill--action">⚡ Action Cards — 24</span>
          <span className="deck-pill deck-pill--wild">🌈 Wild Cards — 8</span>
          <span className="deck-pill deck-pill--total">🃏 Total — 108</span>
        </div>
        {/* Section jump links */}
        <div className="cards-nav">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="cards-pill">{s.title}</a>
          ))}
          <a href="#quickref" className="cards-pill">Quick Reference</a>
        </div>
      </div>

      {/* ── Card sections ── */}
      {SECTIONS.map((section) => (
        <section key={section.id} id={section.id} className="cards-section container">
          <div className="cards-section-head">
            <div className="cards-section-title-row">
              <h2>{section.title}</h2>
              <span className="cards-count-badge">{section.count} cards</span>
            </div>
            <p>{section.subtitle}</p>
          </div>

          <div className="cards-grid">
            {section.entries.map((entry) => (
              <div
                key={entry.id}
                className={`card-tile ${open === entry.id ? "card-tile--open" : ""}`}
                role="button"
                tabIndex={0}
                aria-expanded={open === entry.id}
                onClick={() => toggle(entry.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle(entry.id)}
              >
                {/* Color accent strip */}
                <div className="card-tile-strip" style={{ background: STRIP_COLOR[entry.badgeClass] }} />

                {/* Card artwork */}
                <div className="card-tile-art">
                  <div style={{ "--card-w": "84px" } as React.CSSProperties}>
                    <Card {...entry.card} />
                  </div>
                  {entry.badgeClass === "badge-wild" && <div className="card-tile-glow" />}
                </div>

                {/* Text */}
                <div className="card-tile-body">
                  <div className="card-tile-header">
                    <span className="card-tile-emoji" aria-hidden="true">{entry.emoji}</span>
                    <h3 className="card-tile-name">{entry.name}</h3>
                    <span className={`card-tile-badge ${entry.badgeClass}`}>{entry.badge}</span>
                  </div>

                  <div className="card-tile-qty">
                    <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
                      <path d="M2 3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3zm1 0v10h10V3H3z"/>
                      <path d="M4 5h8v1H4V5zm0 3h8v1H4V8zm0 3h5v1H4v-1z"/>
                    </svg>
                    <span>{entry.qty} in deck</span>
                  </div>

                  <p className="card-tile-rule">{entry.rule}</p>

                  {entry.tip && (
                    <div className="card-tile-tip">
                      <span className="tip-icon" aria-hidden="true">💡</span>
                      <span>{entry.tip}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* ── Quick Reference Table ── */}
      <section className="cards-section container" id="quickref">
        <div className="cards-section-head">
          <div className="cards-section-title-row">
            <h2>Quick Reference</h2>
            <span className="cards-count-badge">108 total</span>
          </div>
          <p>Complete card manifest — counts, colors, and effects as enforced by the game server.</p>
        </div>

        <div className="qref-wrap">
          <table className="qref-table">
            <thead>
              <tr>
                <th>Card</th>
                <th>Count</th>
                <th>Colors</th>
                <th>Playable on</th>
                <th>Effect on next player</th>
              </tr>
            </thead>
            <tbody>
              {/* Numbers */}
              <tr className="qref-group-head"><td colSpan={5}>🔢 Number Cards (76)</td></tr>
              <tr>
                <td><span className="qref-card-dot" style={{ background: "var(--c-red)" }} />0</td>
                <td>4</td><td>All 4</td>
                <td>Same color or another 0</td>
                <td className="qref-dim">—</td>
              </tr>
              <tr>
                <td><span className="qref-card-dot" style={{ background: "var(--c-blue)" }} />1–9</td>
                <td>8 each</td><td>All 4</td>
                <td>Same color or same number</td>
                <td className="qref-dim">—</td>
              </tr>
              {/* Action */}
              <tr className="qref-group-head"><td colSpan={5}>⚡ Action Cards (24)</td></tr>
              <tr>
                <td><span className="qref-card-dot" style={{ background: "var(--c-red)" }} />Skip ⛔</td>
                <td>8</td><td>All 4</td>
                <td>Same color or another Skip</td>
                <td className="qref-bad">Loses turn</td>
              </tr>
              <tr>
                <td><span className="qref-card-dot" style={{ background: "var(--c-green)" }} />Reverse 🔄</td>
                <td>8</td><td>All 4</td>
                <td>Same color or another Reverse</td>
                <td className="qref-warn">Play order reverses<br /><small>(2P: acts like Skip)</small></td>
              </tr>
              <tr>
                <td><span className="qref-card-dot" style={{ background: "var(--c-yellow)" }} />Draw Two ✌️</td>
                <td>8</td><td>All 4</td>
                <td>Same color or another Draw Two</td>
                <td className="qref-bad">Draws 2, loses turn</td>
              </tr>
              {/* Wild */}
              <tr className="qref-group-head"><td colSpan={5}>🌈 Wild Cards (8)</td></tr>
              <tr className="qref-wild">
                <td>🌈 Wild</td>
                <td>4</td><td>Colorless</td>
                <td>Anytime on your turn</td>
                <td className="qref-dim">— (you pick new color)</td>
              </tr>
              <tr className="qref-wild">
                <td>💥 Wild Draw Four</td>
                <td>4</td><td>Colorless</td>
                <td>Only if you have no card matching current color</td>
                <td className="qref-bad">Draws 4, loses turn<br /><small>(you pick new color)</small></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="cards-deck-total">
          <strong>Total deck: 108 cards</strong> — the complete standard UNO Classic deck, shared across all 8 UNO Arena game modes.
        </div>
      </section>

      {/* ── How matching works ── */}
      <section className="cards-section container" id="matching">
        <div className="cards-section-head">
          <h2>How Card Matching Works</h2>
          <p>The game server checks playability with these exact rules on every turn.</p>
        </div>
        <div className="matching-grid">
          {[
            { icon: "🎨", title: "Color match", body: "A card is playable if its color matches the current active color — regardless of the card value or action." },
            { icon: "🔢", title: "Number match", body: "A number card (1–9) is also playable on the same number in any color. A 7 on any 7, a 3 on any 3, etc." },
            { icon: "⚡", title: "Action match", body: "Action cards (Skip, Reverse, Draw Two) can be played on the same type from any color, e.g. a Blue Skip on a Red Skip." },
            { icon: "🌈", title: "Wild — always playable", body: "Wild cards can be played at any time on your turn with no restriction. You then announce the new color." },
            { icon: "💥", title: "Wild +4 — color restriction", body: "Wild Draw Four can only legally be played if you have NO card in your hand matching the current active color. The server enforces this automatically." },
            { icon: "🃏", title: "After drawing", body: "If you draw a card and it is immediately playable, you may play it in the same turn — or pass to end your turn." },
          ].map((item) => (
            <div key={item.title} className="matching-card">
              <span className="matching-icon">{item.icon}</span>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
