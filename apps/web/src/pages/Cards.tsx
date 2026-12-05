import { useState } from "react";
import { Card } from "../components/Card";
import { Link } from "../router";
import type { CardProps } from "../components/Card";

// ─── Types ────────────────────────────────────────────────────────────────────
type CardEntry = {
  id: string;
  name: string;
  emoji: string;
  qty: string;
  card: CardProps;
  badge: string;
  badgeClass: string;
  rule: string;
  tip?: string;
};

type ModeSection = {
  id: string;
  title: string;
  subtitle: string;
  count: string;
  entries: CardEntry[];
};

type GameMode = {
  id: string;
  label: string;
  emoji: string;
  deckSize: string;
  description: string;
  accentColor: string;
  sections: ModeSection[];
};

// ─── Strip colors ─────────────────────────────────────────────────────────────
const STRIP: Record<string, string> = {
  "badge-num":        "linear-gradient(90deg,#374151,#6b7280)",
  "badge-action":     "linear-gradient(90deg,#d7353f,#f59e0b,#16a34a,#2563eb)",
  "badge-wild":       "linear-gradient(90deg,#7c3aed,#a855f7,#ec4899)",
  "badge-nm":         "linear-gradient(90deg,#dc2626,#991b1b)",
  "badge-aw":         "linear-gradient(90deg,#0ea5e9,#6366f1,#ec4899)",
  "badge-flip-light": "linear-gradient(90deg,#f59e0b,#eab308)",
  "badge-flip-dark":  "linear-gradient(90deg,#7c3aed,#ec4899,#6366f1)",
  "badge-flip-wild":  "linear-gradient(90deg,#1d4ed8,#7c3aed)",
  "badge-flex":       "linear-gradient(90deg,#0891b2,#06b6d4)",
  "badge-flex-wild":  "linear-gradient(90deg,#f59e0b,#f97316,#ec4899)",
  "badge-power":      "linear-gradient(90deg,#16a34a,#15803d)",
};

// ═══════════════════════════════════════════════════════════════════════════════
// CLASSIC
// ═══════════════════════════════════════════════════════════════════════════════
const CLASSIC_SECTIONS: ModeSection[] = [
  {
    id: "cl-num", title: "Number Cards", count: "76",
    subtitle: "4 colors × (one 0 + two each of 1–9) = 76 cards.",
    entries: [
      { id: "cl-0",   name: "Zero",          emoji: "0️⃣", qty: "4 (one per color)",          card: { color: "RED",    value: 0 }, badge: "Number", badgeClass: "badge-num", rule: "Play on the same color or on another 0 in any color." , tip:"The only number that appears only once per color — treat it like a mild action." },
      { id: "cl-1",   name: "One",           emoji: "1️⃣", qty: "8 (two per color)",          card: { color: "BLUE",   value: 1 }, badge: "Number", badgeClass: "badge-num", rule: "Play on the same color or on another 1 in any color." },
      { id: "cl-2",   name: "Two",           emoji: "2️⃣", qty: "8 (two per color)",          card: { color: "YELLOW", value: 2 }, badge: "Number", badgeClass: "badge-num", rule: "Play on the same color or on another 2 in any color." },
      { id: "cl-3-9", name: "Three – Nine",  emoji: "🔢", qty: "56 (2 × 7 values × 4 colors)", card: { color: "GREEN",  value: 7 }, badge: "Number", badgeClass: "badge-num", rule: "Play on the same color or on the same number in any color. No special effect.", tip: "Higher numbers score more against you if you lose — ditch them early." },
    ],
  },
  {
    id: "cl-act", title: "Action Cards", count: "24",
    subtitle: "3 action types × 2 copies × 4 colors = 24 cards.",
    entries: [
      { id: "cl-skip", name: "Skip",       emoji: "⛔", qty: "8 (2 per color)", card: { color: "RED",    action: "SKIP"    }, badge: "Action", badgeClass: "badge-action", rule: "The next player loses their entire turn — they draw nothing and play nothing.", tip: "In a 2-player game you get another turn immediately. A game-ending weapon." },
      { id: "cl-rev",  name: "Reverse",    emoji: "🔄", qty: "8 (2 per color)", card: { color: "GREEN",  action: "REVERSE" }, badge: "Action", badgeClass: "badge-action", rule: "Flips play direction (clockwise ↔ counter-clockwise). Play on matching color or another Reverse.", tip: "In 2-player it acts exactly like Skip — same player goes again." },
      { id: "cl-d2",   name: "Draw Two",   emoji: "✌️", qty: "8 (2 per color)", card: { color: "YELLOW", label: "+2"      }, badge: "Action", badgeClass: "badge-action", rule: "Next player draws 2 cards AND loses their turn. Play on matching color or another Draw Two.", tip: "Draw Two does NOT stack in Classic — the penalty always lands on the immediate next player." },
    ],
  },
  {
    id: "cl-wild", title: "Wild Cards", count: "8",
    subtitle: "4 Wild + 4 Wild Draw Four = 8 colorless powerhouses.",
    entries: [
      { id: "cl-wild", name: "Wild",           emoji: "🌈", qty: "4", card: { action: "WILD"        }, badge: "Wild", badgeClass: "badge-wild", rule: "Always playable. Declare any color to continue. No penalty for the next player.", tip: "Best used when every card in your hand is unplayable — save wilds for desperation." },
      { id: "cl-w4",   name: "Wild Draw Four", emoji: "💥", qty: "4", card: { action: "WILD", label: "+4" }, badge: "Wild", badgeClass: "badge-wild", rule: "Always declare a color. Next player draws 4 and loses their turn. RESTRICTED: you may only play this if you have no card matching the current color.", tip: "The server enforces the color restriction — playing it illegally returns ILLEGAL_MOVE." },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// NO MERCY (168 cards = Classic 108 + 60 extras)
// ═══════════════════════════════════════════════════════════════════════════════
const NM_SECTIONS: ModeSection[] = [
  {
    id: "nm-classic", title: "Classic Cards (carried over)", count: "108",
    subtitle: "Full Classic deck is included. All Classic rules apply.",
    entries: [
      { id: "nm-num",  name: "Number Cards (0–9)", emoji: "🔢", qty: "76", card: { color: "RED",    value: 5 }, badge: "Number", badgeClass: "badge-num",    rule: "Same as Classic: play on matching color or same number." },
      { id: "nm-skip", name: "Skip",               emoji: "⛔", qty: "8",  card: { color: "BLUE",   action: "SKIP"    }, badge: "Action", badgeClass: "badge-action", rule: "Next player loses their turn." },
      { id: "nm-rev",  name: "Reverse",            emoji: "🔄", qty: "8",  card: { color: "GREEN",  action: "REVERSE" }, badge: "Action", badgeClass: "badge-action", rule: "Flips play direction." },
      { id: "nm-d2",   name: "Draw Two",           emoji: "✌️", qty: "8",  card: { color: "YELLOW", label: "+2"       }, badge: "Action", badgeClass: "badge-action", rule: "Next player draws 2 AND loses turn. STACKABLE in No Mercy — victim can play another +2 to pass the growing pile onward.", tip: "In No Mercy +2 cards STACK. Chain them to build a massive penalty before anyone has to take it." },
      { id: "nm-wld",  name: "Wild",               emoji: "🌈", qty: "4",  card: { action: "WILD"             }, badge: "Wild",   badgeClass: "badge-wild",   rule: "Always playable. Declare any color." },
      { id: "nm-w4",   name: "Wild Draw Four",     emoji: "💥", qty: "4",  card: { action: "WILD", label: "+4" }, badge: "Wild",   badgeClass: "badge-wild",   rule: "Declare color, next player draws 4 and loses turn. STACKABLE with other +4 / +10 cards." },
    ],
  },
  {
    id: "nm-extra", title: "No Mercy Exclusive Cards", count: "60",
    subtitle: "Brutal new cards that make No Mercy the most punishing mode.",
    entries: [
      { id: "nm-d4c",  name: "Draw Four (Colored)", emoji: "🔥", qty: "16 (4 per color)",  card: { color: "RED",  label: "+4" }, badge: "No Mercy", badgeClass: "badge-nm", rule: "Colored Draw Four — play on matching color. Next player draws 4 and loses turn. STACKABLE: victim can play another +4 or Wild Draw 4 / Wild Draw 10 to chain the penalty.", tip: "Unlike Wild Draw Four, this has no color restriction — always legal when the color matches." },
      { id: "nm-sa",   name: "Skip All",             emoji: "🚫", qty: "12 (3 per color)",  card: { color: "BLUE", action: "SKIP"    }, badge: "No Mercy", badgeClass: "badge-nm", rule: "EVERYONE except you is skipped — you play twice in a row. Play on matching color." },
      { id: "nm-da",   name: "Discard All",          emoji: "🗑️", qty: "12 (3 per color)",  card: { color: "GREEN", label: "DA"     }, badge: "No Mercy", badgeClass: "badge-nm", rule: "Choose a color. The next player must discard ALL cards of that color from their hand into the discard pile — no drawing. They lose their turn.", tip: "Best used when your opponent is close to winning. Strips their hand of one color instantly." },
      { id: "nm-wd10", name: "Wild Draw Ten",        emoji: "☠️", qty: "5",                  card: { action: "WILD", label: "+10"   }, badge: "No Mercy", badgeClass: "badge-nm", rule: "Always playable. Declare a color. Next player draws 10 cards and loses their turn. STACKABLE with +4 cards.", tip: "The deadliest single card in the game. If stacked after several +4s, a player can receive 20+ cards." },
      { id: "nm-wrd4", name: "Wild Reverse Draw Four",emoji: "↩️",qty: "5",                  card: { action: "WILD", label: "R+4"  }, badge: "No Mercy", badgeClass: "badge-nm", rule: "Always playable. Reverses play direction AND the new next player draws 4 and loses turn. Declare a color." },
      { id: "nm-wdc",  name: "Wild Discard Color",   emoji: "🌪️", qty: "5",                  card: { action: "WILD", label: "DC"   }, badge: "No Mercy", badgeClass: "badge-nm", rule: "Always playable. Declare a color. The next player discards ALL cards of that chosen color from their hand." },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// ALL WILD (112 cards — every card is always playable)
// ═══════════════════════════════════════════════════════════════════════════════
const AW_SECTIONS: ModeSection[] = [
  {
    id: "aw-cards", title: "All Wild Cards", count: "112",
    subtitle: "Every single card in this deck is always playable on any turn, regardless of color.",
    entries: [
      { id: "aw-wild",   name: "Wild",                emoji: "🌈", qty: "4",  card: { action: "WILD"             }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. Declare any of the 4 classic colors to continue." },
      { id: "aw-rev",    name: "Wild Reverse",         emoji: "🔄", qty: "8",  card: { action: "WILD", label: "REV" }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. Reverses play direction. Declare any color.", tip: "In 2-player reverses act like Skip — you go again." },
      { id: "aw-skip",   name: "Wild Skip",            emoji: "⛔", qty: "8",  card: { action: "WILD", label: "SKP" }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. Next player loses their turn. Declare any color." },
      { id: "aw-skip2",  name: "Wild Skip Two",        emoji: "⏭️", qty: "8",  card: { action: "WILD", label: "S2" }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. The next TWO players each lose their turn. Declare any color.", tip: "In a 3-player game this essentially gives you two consecutive turns." },
      { id: "aw-d2",     name: "Wild Draw Two",        emoji: "✌️", qty: "24", card: { action: "WILD", label: "+2" }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. Next player draws 2 and loses their turn. Declare any color." },
      { id: "aw-d4",     name: "Wild Draw Four",       emoji: "💥", qty: "12", card: { action: "WILD", label: "+4" }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. Next player draws 4 and loses their turn. Declare any color." },
      { id: "aw-tgtd2",  name: "Wild Target Draw Two", emoji: "🎯", qty: "24", card: { action: "WILD", label: "T+2" }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. YOU choose any opponent to draw 2 cards and lose their turn. Declare any color.", tip: "Unlike regular Draw Two, you pick the victim — target whoever is closest to winning." },
      { id: "aw-swap",   name: "Wild Swap Hands",      emoji: "🔀", qty: "24", card: { action: "WILD", label: "SW" }, badge: "All Wild", badgeClass: "badge-aw", rule: "Always playable. YOU swap your entire hand with any chosen opponent. Declare any color.", tip: "If you're stuck with many cards, swap with the player who has the fewest. High risk, high reward." },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// FLIP (112 two-sided cards — Light side & Dark side)
// ═══════════════════════════════════════════════════════════════════════════════
const FLIP_SECTIONS: ModeSection[] = [
  {
    id: "fp-light", title: "Light Side Cards", count: "96",
    subtitle: "Red · Yellow · Green · Blue — the gentler side of the deck.",
    entries: [
      { id: "fp-lnum",  name: "Numbers 1–9 (Light)",   emoji: "🔢", qty: "72 (2 × 9 × 4 colors)",  card: { color: "RED",    value: 5    }, badge: "Light", badgeClass: "badge-flip-light", rule: "Play on matching color or same number. Normal UNO matching rules." },
      { id: "fp-d1",    name: "Draw One",               emoji: "1️⃣", qty: "8 (2 per color)",         card: { color: "YELLOW", label: "+1" }, badge: "Light", badgeClass: "badge-flip-light", rule: "Next player draws 1 card and loses their turn. Play on matching color or another Draw One." },
      { id: "fp-lrev",  name: "Reverse (Light)",        emoji: "🔄", qty: "8 (2 per color)",         card: { color: "GREEN",  action: "REVERSE" }, badge: "Light", badgeClass: "badge-flip-light", rule: "Flips play direction. Play on matching color or another Reverse." },
      { id: "fp-lskip", name: "Skip (Light)",           emoji: "⛔", qty: "8 (2 per color)",         card: { color: "BLUE",   action: "SKIP"    }, badge: "Light", badgeClass: "badge-flip-light", rule: "Next player loses their turn. Play on matching color or another Skip." },
      { id: "fp-flip",  name: "Flip",                   emoji: "🔃", qty: "8 (2 per color)",         card: { color: "RED",    label: "FLIP"     }, badge: "Light", badgeClass: "badge-flip-light", rule: "Flips the ENTIRE deck to the dark side! All cards now show their dark face. The color transitions to its dark-side pair. Play on matching color or another Flip.", tip: "The most impactful card in the game — suddenly everyone's hand transforms. Time it to devastate opponents who have been building up dark-side cards." },
    ],
  },
  {
    id: "fp-dark", title: "Dark Side Cards", count: "96",
    subtitle: "Pink · Teal · Orange · Purple — brutal penalties, brutal plays.",
    entries: [
      { id: "fp-dnum",  name: "Numbers 1–9 (Dark)",    emoji: "🔢", qty: "72 (2 × 9 × 4 dark colors)", card: { color: "PINK",   value: 5     }, badge: "Dark", badgeClass: "badge-flip-dark", rule: "Play on matching dark color or same number. Dark colors: Pink, Teal, Orange, Purple." },
      { id: "fp-d5",    name: "Draw Five",              emoji: "5️⃣", qty: "8 (2 per dark color)",       card: { color: "TEAL",   label: "+5"  }, badge: "Dark", badgeClass: "badge-flip-dark", rule: "Next player draws 5 cards and loses their turn. Play on matching dark color or another Draw Five.", tip: "The dark-side counterpart of Draw One — five times as painful." },
      { id: "fp-drev",  name: "Reverse (Dark)",        emoji: "🔄", qty: "8 (2 per dark color)",       card: { color: "ORANGE", action: "REVERSE" }, badge: "Dark", badgeClass: "badge-flip-dark", rule: "Flips play direction on the dark side. Same rules as Light Reverse." },
      { id: "fp-skipall", name: "Skip Everyone",       emoji: "🚫", qty: "8 (2 per dark color)",       card: { color: "PURPLE", label: "SKIP ALL" }, badge: "Dark", badgeClass: "badge-flip-dark", rule: "ALL other players are skipped — you take another turn immediately. Play on matching dark color or another Skip Everyone.", tip: "In a 4-player game you skip 3 people in one go. The deadliest colored action card in the deck." },
      { id: "fp-dflip", name: "Flip (Dark)",           emoji: "🔃", qty: "8 (2 per dark color)",       card: { color: "PINK",   label: "FLIP"    }, badge: "Dark", badgeClass: "badge-flip-dark", rule: "Flips the deck BACK to the light side. Same rules as Light Flip." },
    ],
  },
  {
    id: "fp-wild", title: "Wild Cards (Both Sides)", count: "16",
    subtitle: "8 Wild cards, each showing a different face per side.",
    entries: [
      { id: "fp-wl",  name: "Wild (Light side)",         emoji: "🌈", qty: "4",  card: { action: "WILD"             }, badge: "Wild", badgeClass: "badge-flip-wild", rule: "Always playable on the light side. Declare any LIGHT color (Red, Yellow, Green, Blue) to continue." },
      { id: "fp-wd",  name: "Wild (Dark side)",          emoji: "🌑", qty: "4",  card: { action: "WILD", label: "W"  }, badge: "Wild", badgeClass: "badge-flip-wild", rule: "Always playable on the dark side. Declare any DARK color (Pink, Teal, Orange, Purple)." },
      { id: "fp-wd2l", name: "Wild Draw Two (Light)",   emoji: "💥", qty: "4",  card: { action: "WILD", label: "+2" }, badge: "Wild", badgeClass: "badge-flip-wild", rule: "Always playable on the light side. Declare a light color. Next player draws 2 and loses turn. RESTRICTED: only legal if you have NO card matching the current color.", tip: "Challengeable! If you play it illegally, the victim can challenge and YOU draw instead." },
      { id: "fp-wdcl", name: "Wild Draw Color (Dark)",  emoji: "🎨", qty: "4",  card: { action: "WILD", label: "DC" }, badge: "Wild", badgeClass: "badge-flip-wild", rule: "Always playable on the dark side. Declare a dark color — the victim draws cards until they draw one of that color (then they stop). RESTRICTED to when you have no matching color. Challengeable.", tip: "Wild Draw Color can force 1 or 15+ cards depending on luck. Extremely punishing." },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// FLEX (112 cards + 8 Power Cards held outside the deck)
// ═══════════════════════════════════════════════════════════════════════════════
const FLEX_SECTIONS: ModeSection[] = [
  {
    id: "fx-num", title: "Number Cards", count: "44",
    subtitle: "Values 1–8 in 4 colors (no 9s or 0s). Some carry a Flip icon.",
    entries: [
      { id: "fx-n18",   name: "Numbers 1–8",        emoji: "🔢", qty: "32 (1 per value per color)",   card: { color: "RED",    value: 5 }, badge: "Flex Num", badgeClass: "badge-flex", rule: "Standard matching: same color or same number. No special effect." },
      { id: "fx-nflip", name: "Flip-Icon Numbers",  emoji: "🔃", qty: "12 (3,6,8 × 4 colors)",        card: { color: "BLUE",   value: 3 }, badge: "Flex Num", badgeClass: "badge-flex", rule: "Same as a normal number card, but when you play one you must immediately FLIP one of your Power Cards (green → red or red → green). Numbers 3, 6, and 8 carry the flip icon.", tip: "Track your power card states carefully — a flipped power card can open or close flex opportunities." },
    ],
  },
  {
    id: "fx-act", title: "Standard Action Cards", count: "24",
    subtitle: "Classic-style actions — no flex side. 3 types × 2 copies × 4 colors.",
    entries: [
      { id: "fx-skip", name: "Skip",       emoji: "⛔", qty: "8 (2 per color)", card: { color: "RED",    action: "SKIP"    }, badge: "Flex Action", badgeClass: "badge-flex", rule: "Next player loses their turn. Play on matching color or another Skip." },
      { id: "fx-rev",  name: "Reverse",    emoji: "🔄", qty: "8 (2 per color)", card: { color: "GREEN",  action: "REVERSE" }, badge: "Flex Action", badgeClass: "badge-flex", rule: "Flips play direction. Play on matching color or another Reverse." },
      { id: "fx-d2",   name: "Draw Two",   emoji: "✌️", qty: "8 (2 per color)", card: { color: "YELLOW", label: "+2"       }, badge: "Flex Action", badgeClass: "badge-flex", rule: "Next player draws 2 and loses their turn. Play on matching color or another Draw Two." },
    ],
  },
  {
    id: "fx-flex", title: "Flex Action Cards", count: "24",
    subtitle: "Dual-sided actions: play normal OR flip to use the FLEX side. 3 types × 2 × 4 colors.",
    entries: [
      { id: "fx-fskip", name: "Flex Skip",    emoji: "⛔🔀", qty: "8 (2 per color)", card: { color: "RED",    action: "SKIP"    }, badge: "Flex", badgeClass: "badge-flex", rule: "Normal side: next player skips.\nFlex side: YOU skip — your own turn is skipped, but you get to skip one OTHER player of your choice as a bonus.", tip: "Use the flex side to skip a dangerous player while sacrificing your own turn strategically." },
      { id: "fx-frev",  name: "Flex Reverse", emoji: "🔄🔀", qty: "8 (2 per color)", card: { color: "GREEN",  action: "REVERSE" }, badge: "Flex", badgeClass: "badge-flex", rule: "Normal side: reverse direction.\nFlex side: reverse direction AND each player who was going to gain from the reverse must discard one card of your chosen color." },
      { id: "fx-fd2",   name: "Flex Draw Two",emoji: "✌️🔀", qty: "8 (2 per color)", card: { color: "YELLOW", label: "+2"       }, badge: "Flex", badgeClass: "badge-flex", rule: "Normal side: next player draws 2 and skips.\nFlex side: ALL players (including you) each draw 2 cards instead of just the next player." },
    ],
  },
  {
    id: "fx-wild", title: "Wild Cards", count: "16",
    subtitle: "4 powerful wild types — 4 copies each.",
    entries: [
      { id: "fx-allflip", name: "Wild All Flip",        emoji: "🔃", qty: "4",  card: { action: "WILD", label: "AF"  }, badge: "Flex Wild", badgeClass: "badge-flex-wild", rule: "Always playable. ALL players must immediately flip ALL of their Power Cards (green→red, red→green). Declare a color." },
      { id: "fx-tgtd2",   name: "Flex Wild Target +2",  emoji: "🎯", qty: "4",  card: { action: "WILD", label: "T+2" }, badge: "Flex Wild", badgeClass: "badge-flex-wild", rule: "Always playable. FLEX side available. Normal: choose a target — they draw 2 and skip. Flex: choose two targets — each draws 2 and skips. Declare a color.", tip: "Flex it in a 4-player game to knock out two opponents simultaneously." },
      { id: "fx-alldraw", name: "Flex Wild All Draw",   emoji: "😱", qty: "4",  card: { action: "WILD", label: "AD"  }, badge: "Flex Wild", badgeClass: "badge-flex-wild", rule: "Always playable. FLEX side available. Normal: all opponents each draw 2 cards. Flex: ALL players (including you) each draw 3 cards. Declare a color." },
      { id: "fx-d4",      name: "Flex Wild Draw Four",  emoji: "💥", qty: "6",  card: { action: "WILD", label: "+4"  }, badge: "Flex Wild", badgeClass: "badge-flex-wild", rule: "Always playable. FLEX side available. Normal: next player draws 4 and skips. Flex: next player draws 6 and skips, but you also draw 2 yourself. Declare a color. RESTRICTED unless you have no matching color card." },
    ],
  },
  {
    id: "fx-power", title: "Power Cards (held outside deck)", count: "2 per player",
    subtitle: "Each player starts with one green Power Card and one red Power Card — they are never in the draw pile.",
    entries: [
      { id: "fx-green-pwr", name: "Power Card (Green / Active)",  emoji: "⚡", qty: "1 per player (held)", card: { color: "GREEN", label: "PWR" }, badge: "Power", badgeClass: "badge-power", rule: "When face-up GREEN, this Power Card is ACTIVE. Some Flex cards require an active Power Card to trigger their flex side. Flip-icon number cards (3, 6, 8) automatically flip it.", tip: "Keep track of all players' power card states — a green power card signals flex ability readiness." },
      { id: "fx-red-pwr",   name: "Power Card (Red / Inactive)", emoji: "🔴", qty: "1 per player (held)", card: { color: "RED",   label: "PWR" }, badge: "Power", badgeClass: "badge-power", rule: "When face-up RED, this Power Card is INACTIVE. Flex abilities requiring this power card are unavailable. Played flip-icon cards or Wild All Flip will re-activate it (turn it green)." },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════════
// Master game-mode registry
// ═══════════════════════════════════════════════════════════════════════════════
const GAME_MODES: GameMode[] = [
  {
    id: "classic", label: "Classic", emoji: "🃏", deckSize: "108",
    description: "The original UNO deck. 76 number cards, 24 action cards, 8 wilds.",
    accentColor: "#2563eb",
    sections: CLASSIC_SECTIONS,
  },
  {
    id: "no-mercy", label: "No Mercy", emoji: "💀", deckSize: "168",
    description: "Classic + brutal extras. Draw cards stack. Wild Draw Ten and Skip All added.",
    accentColor: "#dc2626",
    sections: NM_SECTIONS,
  },
  {
    id: "all-wild", label: "All Wild", emoji: "🌈", deckSize: "112",
    description: "Every single card is always playable. No color or number restriction, ever.",
    accentColor: "#7c3aed",
    sections: AW_SECTIONS,
  },
  {
    id: "flip", label: "Flip", emoji: "🔄", deckSize: "112",
    description: "Two-sided deck — Light and Dark. Playing a Flip card flips the whole game.",
    accentColor: "#d97706",
    sections: FLIP_SECTIONS,
  },
  {
    id: "flex", label: "Flex", emoji: "⚡", deckSize: "112 + Power Cards",
    description: "Dual-use action cards with a Flex side. Power Cards unlock bonus abilities.",
    accentColor: "#0891b2",
    sections: FLEX_SECTIONS,
  },
];

// ─── Component ────────────────────────────────────────────────────────────────
export function Cards() {
  const [mode, setMode] = useState("classic");
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => setOpen(open === id ? null : id);
  const gm = GAME_MODES.find(m => m.id === mode)!;

  return (
    <main className="cards-page">

      {/* ── Hero ── */}
      <div className="cards-hero container">
        <Link to="/" className="back">← Back to Home</Link>
        <h1 className="cards-title"><span className="cards-title-icon">🃏</span>UNO Arena — Card Guide</h1>
        <p className="cards-subtitle">
          Every card in every game mode — exact rules as enforced by the game server.
          Pick a mode below to explore its deck.
        </p>
      </div>

      {/* ── Mode tab bar ── */}
      <div className="cards-mode-bar container">
        {GAME_MODES.map(gm => (
          <button
            key={gm.id}
            className={`cards-mode-btn${mode === gm.id ? " cards-mode-btn--active" : ""}`}
            style={{ "--mode-accent": gm.accentColor } as React.CSSProperties}
            onClick={() => { setMode(gm.id); setOpen(null); }}
          >
            <span className="cards-mode-emoji">{gm.emoji}</span>
            <span className="cards-mode-label">{gm.label}</span>
          </button>
        ))}
      </div>

      {/* ── Mode header ── */}
      <div className="cards-mode-header container" style={{ borderColor: gm.accentColor }}>
        <div className="cards-mode-meta">
          <span className="cards-mode-title-emoji">{gm.emoji}</span>
          <div>
            <h2 className="cards-mode-title">{gm.label} Mode</h2>
            <p className="cards-mode-desc">{gm.description}</p>
          </div>
        </div>
        <span className="cards-mode-deck-size" style={{ background: gm.accentColor }}>
          {gm.deckSize} cards
        </span>
      </div>

      {/* ── Jump links ── */}
      <div className="cards-nav container">
        {gm.sections.map(s => (
          <a key={s.id} href={`#${s.id}`} className="cards-pill">{s.title}</a>
        ))}
      </div>

      {/* ── Card sections ── */}
      {gm.sections.map(section => (
        <section key={section.id} id={section.id} className="cards-section container">
          <div className="cards-section-head">
            <div className="cards-section-title-row">
              <h2>{section.title}</h2>
              <span className="cards-count-badge">{section.count} cards</span>
            </div>
            <p>{section.subtitle}</p>
          </div>

          <div className="cards-grid">
            {section.entries.map(entry => (
              <div
                key={entry.id}
                className={`card-tile ${open === entry.id ? "card-tile--open" : ""}`}
                role="button"
                tabIndex={0}
                aria-expanded={open === entry.id}
                onClick={() => toggle(entry.id)}
                onKeyDown={e => (e.key === "Enter" || e.key === " ") && toggle(entry.id)}
              >
                {/* Color accent strip */}
                <div className="card-tile-strip" style={{ background: STRIP[entry.badgeClass] ?? STRIP["badge-num"] }} />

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

                  <p className="card-tile-rule" style={{ whiteSpace: "pre-line" }}>{entry.rule}</p>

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

      {/* ── Quick matching rules ── */}
      <section className="cards-section container" id="matching">
        <div className="cards-section-head">
          <h2>Universal Matching Rules</h2>
          <p>These rules apply across all modes (with mode-specific extensions).</p>
        </div>
        <div className="matching-grid">
          {[
            { icon: "🎨", title: "Color match",             body: "A card is playable if its color matches the current active color — regardless of value or action." },
            { icon: "🔢", title: "Number match",             body: "A number card (1–9) is playable on the same number in any color. A 7 on any 7, a 3 on any 3." },
            { icon: "⚡", title: "Action match",             body: "Skip, Reverse, Draw Two can be played on the same type in any color — e.g. Blue Skip on Red Skip." },
            { icon: "🌈", title: "Wild — always playable",   body: "Wild cards have no color restriction. Play anytime, then declare the new color." },
            { icon: "💥", title: "Wild +4 restriction",      body: "Wild Draw Four (and similar) is only legal when you have NO card matching the current color." },
            { icon: "🃏", title: "After drawing",            body: "If the card you just drew is playable, you may play it immediately — or pass to end your turn." },
          ].map(item => (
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
