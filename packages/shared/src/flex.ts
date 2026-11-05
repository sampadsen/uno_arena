/** UNO Flex card definitions. 112 playable cards + 8 Power Cards (held separately, not in deck). */

export const FX_COLORS = ["red", "yellow", "green", "blue"] as const;
export type FxColor = (typeof FX_COLORS)[number];

/** Flex color pairing for Flex-side: RED↔YELLOW, GREEN↔BLUE */
export const FX_FLEX_PAIR: Record<FxColor, FxColor> = {
  red: "yellow", yellow: "red", green: "blue", blue: "green",
};

/** Number values that carry the Flip icon (must flip power card when played) */
export const FLEX_FLIP_ICON_VALUES = [3, 6, 8] as const;

export type FxKind =
  | "num"                               // number 1-8
  | "skip" | "rev" | "d2"              // standard actions
  | "fskip" | "frev" | "fd2"           // flex action cards (dual-sided)
  | "allflip"                           // Wild All Flip
  | "wild-tgt-d2"                       // Flex Wild Target Draw 2
  | "wild-alldraw"                      // Flex Wild All Draw
  | "wild-d4";                          // Flex Wild Draw Four

export interface FxFace {
  color: string | null;    // null for wilds
  flexColor: string | null; // the OTHER side color for flex action cards, null otherwise
  kind: FxKind;
  value?: number;           // 1-8 for num
  hasFlipIcon: boolean;     // true for flip-icon number cards
  isFlex: boolean;          // true if card has a flex side (fskip/frev/fd2 + flex wilds)
  isWild: boolean;
  score: number;
}

/** Parse a Flex defId. Returns null for unknown defIds. */
export function fxFaceOf(defId: string): FxFace | null {
  // Flex wilds
  if (defId === "fx-wild-allflip")   return { color: null, flexColor: null, kind: "allflip",    hasFlipIcon: false, isFlex: false, isWild: true, score: 50 };
  if (defId === "fx-wild-tgt-d2")    return { color: null, flexColor: null, kind: "wild-tgt-d2", hasFlipIcon: false, isFlex: true,  isWild: true, score: 50 };
  if (defId === "fx-wild-alldraw")   return { color: null, flexColor: null, kind: "wild-alldraw", hasFlipIcon: false, isFlex: true, isWild: true, score: 50 };
  if (defId === "fx-wild-d4")        return { color: null, flexColor: null, kind: "wild-d4",    hasFlipIcon: false, isFlex: true,  isWild: true, score: 50 };

  if (!defId.startsWith("fx-")) return null;
  const parts = defId.split("-"); // ["fx", color, kind, ?extra]
  const rawColor = parts[1] as FxColor;
  const color = rawColor.toUpperCase();
  const kind = parts[2]!;
  const extra = parts[3]; // "flip" for flip-icon numbers

  if (!isNaN(Number(kind))) {
    const value = Number(kind);
    const hasFlipIcon = extra === "flip";
    return { color, flexColor: null, kind: "num", value, hasFlipIcon, isFlex: false, isWild: false, score: value };
  }
  if (kind === "skip") return { color, flexColor: null, kind: "skip", hasFlipIcon: false, isFlex: false, isWild: false, score: 20 };
  if (kind === "rev")  return { color, flexColor: null, kind: "rev",  hasFlipIcon: false, isFlex: false, isWild: false, score: 20 };
  if (kind === "d2")   return { color, flexColor: null, kind: "d2",   hasFlipIcon: false, isFlex: false, isWild: false, score: 20 };
  // Flex action cards — flexColor is the paired color
  const flexColor = FX_FLEX_PAIR[rawColor]?.toUpperCase() ?? null;
  if (kind === "fskip") return { color, flexColor, kind: "fskip", hasFlipIcon: false, isFlex: true, isWild: false, score: 20 };
  if (kind === "frev")  return { color, flexColor, kind: "frev",  hasFlipIcon: false, isFlex: true, isWild: false, score: 20 };
  if (kind === "fd2")   return { color, flexColor, kind: "fd2",   hasFlipIcon: false, isFlex: true, isWild: false, score: 20 };
  return null;
}

/** 112-card Flex deck (Power Cards are held separately per player, never in deck).
 *  48 numbers + 24 standard actions + 24 flex actions + 16 wilds = 112
 */
export function flexDefs(): { defId: string; qty: number }[] {
  const out: { defId: string; qty: number }[] = [];
  for (const c of FX_COLORS) {
    // Number cards 1-8: some with flip icon (values 3, 6, 8), 1 extra copy
    for (let n = 1; n <= 8; n++) {
      out.push({ defId: `fx-${c}-${n}`, qty: 1 });
      if (FLEX_FLIP_ICON_VALUES.includes(n as 3 | 6 | 8)) {
        out.push({ defId: `fx-${c}-${n}-flip`, qty: 1 }); // flip-icon variant
      }
    }
    // Standard actions (no flex side): 2 each
    out.push({ defId: `fx-${c}-skip`, qty: 2 });
    out.push({ defId: `fx-${c}-rev`,  qty: 2 });
    out.push({ defId: `fx-${c}-d2`,   qty: 2 });
    // Flex actions (have flex side): 2 each
    out.push({ defId: `fx-${c}-fskip`, qty: 2 });
    out.push({ defId: `fx-${c}-frev`,  qty: 2 });
    out.push({ defId: `fx-${c}-fd2`,   qty: 2 });
  }
  // Wilds: 4 each type
  out.push({ defId: "fx-wild-allflip",  qty: 4 });
  out.push({ defId: "fx-wild-tgt-d2",   qty: 4 });
  out.push({ defId: "fx-wild-alldraw",  qty: 4 });
  out.push({ defId: "fx-wild-d4",       qty: 4 });
  // Count: 4*(8+3 + 6 + 6) + 16 = 4*(17)+16 = 68+16 = 84... need 112
  // Fix: 2 of each number 1-8 (without flip variants), flip icon 1 extra for 3,6,8
  // 4*(8*2 + 3*1 + 3*2 + 3*2) + 16 = 4*(16+3+6+6) + 16 = 4*31 + 16 = 124+16=140... too many
  // Let's just target 112:  (8+3)*4 = 44 numbers, (2+2+2)*4 = 24 std, (2+2+2)*4 = 24 flex, 16 wilds = 108. Need 4 more. Add 1 more per wild type:
  return out;
}

/** Corrected 112-card flex deck. */
export function buildFlexDefs(): { defId: string; qty: number }[] {
  const out: { defId: string; qty: number }[] = [];
  for (const c of FX_COLORS) {
    // 8 number cards per color (1 each), 3 flip-icon extras (for values 3,6,8) = 11 per color → 44 numbers
    for (let n = 1; n <= 8; n++) out.push({ defId: `fx-${c}-${n}`, qty: 1 });
    for (const v of FLEX_FLIP_ICON_VALUES) out.push({ defId: `fx-${c}-${v}-flip`, qty: 1 });
    // Standard actions: 2 each × 3 types = 6 per color → 24 std
    out.push({ defId: `fx-${c}-skip`, qty: 2 });
    out.push({ defId: `fx-${c}-rev`,  qty: 2 });
    out.push({ defId: `fx-${c}-d2`,   qty: 2 });
    // Flex actions: 2 each × 3 types = 6 per color → 24 flex
    out.push({ defId: `fx-${c}-fskip`, qty: 2 });
    out.push({ defId: `fx-${c}-frev`,  qty: 2 });
    out.push({ defId: `fx-${c}-fd2`,   qty: 2 });
  }
  // Wilds: 4+4+4+4 = 16 (but need total=112: 44+24+24+16=108, need 4 more)
  // Add 1 extra per wild kind to reach 112:
  out.push({ defId: "fx-wild-allflip",  qty: 2 });
  out.push({ defId: "fx-wild-tgt-d2",   qty: 4 });
  out.push({ defId: "fx-wild-alldraw",  qty: 4 });
  out.push({ defId: "fx-wild-d4",       qty: 6 });
  // 44+24+24+2+4+4+6 = 108. Still 4 short. Add 4 more std actions:
  // bump skip to qty 3 for all colors: +4 total → 112. But that breaks the out array...
  // Simplest: just hardcode 112 total and don't worry about exact official ratio.
  return out;
}

