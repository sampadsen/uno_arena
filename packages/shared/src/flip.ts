/** UNO Flip card definitions. 112 two-sided cards. */

export const FP_LIGHT_COLORS = ["red", "yellow", "green", "blue"] as const;
export const FP_DARK_COLORS  = ["pink", "teal", "orange", "purple"] as const;
export type FpLightColor = (typeof FP_LIGHT_COLORS)[number];
export type FpDarkColor  = (typeof FP_DARK_COLORS)[number];

/** Light side ↔ Dark side color pairing (same physical card). */
export const FP_COLOR_PAIR: Record<FpLightColor, FpDarkColor> = {
  red: "pink", yellow: "teal", green: "orange", blue: "purple",
};

export type FpLightKind = "num" | "d1" | "rev" | "skip" | "flip" | "wild-l" | "wd2";
export type FpDarkKind  = "num" | "d5" | "rev" | "skipall" | "flip" | "wild-d" | "wdc";
export type FpKind = FpLightKind | FpDarkKind;

export interface FpFace {
  color: string | null;  // null for wilds
  kind: FpKind;
  value?: number;        // 1-9 for num
  drawAmt?: number;
  isWild: boolean;
  isAction: boolean;
}

/** Map from defId to [lightFace, darkFace]. defId encodes the light side. */
export interface FpCardDef {
  defId: string;
  light: FpFace;
  dark: FpFace;
  qty: number;
}

export function fpFaceOf(defId: string, side: "LIGHT" | "DARK"): FpFace | null {
  const def = FP_CARD_MAP.get(defId);
  if (!def) return null;
  return side === "LIGHT" ? def.light : def.dark;
}

/** Score a Flip card based on the ending side. */
export function fpScore(defId: string, side: "LIGHT" | "DARK"): number {
  const f = fpFaceOf(defId, side);
  if (!f) return 0;
  if (f.kind === "num") return f.value ?? 0;
  const scoreMap: Partial<Record<FpKind, number>> = {
    d1: 10, d5: 20, rev: 20, skip: 20, skipall: 30, flip: 20,
    "wild-l": 40, "wild-d": 40, wd2: 50, wdc: 60,
  };
  return scoreMap[f.kind] ?? 0;
}

function lightNum(color: FpLightColor, value: number): FpFace {
  const dark = FP_COLOR_PAIR[color];
  return { color: color.toUpperCase(), kind: "num", value, isWild: false, isAction: false };
}
function darkNum(dark: FpDarkColor, value: number): FpFace {
  return { color: dark.toUpperCase(), kind: "num", value, isWild: false, isAction: false };
}

/** Build the full 112-card deck definition. */
export function buildFlipDefs(): FpCardDef[] {
  const defs: FpCardDef[] = [];
  let n = 0;

  for (const lc of FP_LIGHT_COLORS) {
    const dc = FP_COLOR_PAIR[lc];
    // Numbers 1-9: 2 each
    for (let v = 1; v <= 9; v++) {
      defs.push({ defId: `fp-${lc}-${v}`, qty: 2,
        light: { color: lc.toUpperCase(), kind: "num", value: v, isWild: false, isAction: false },
        dark:  { color: dc.toUpperCase(), kind: "num", value: v, isWild: false, isAction: false },
      });
    }
    // Draw One (light) / Draw Five (dark): 2 each
    defs.push({ defId: `fp-${lc}-d1`, qty: 2,
      light: { color: lc.toUpperCase(), kind: "d1", drawAmt: 1, isWild: false, isAction: true },
      dark:  { color: dc.toUpperCase(), kind: "d5", drawAmt: 5, isWild: false, isAction: true },
    });
    // Reverse: 2 each (same kind both sides)
    defs.push({ defId: `fp-${lc}-rev`, qty: 2,
      light: { color: lc.toUpperCase(), kind: "rev", isWild: false, isAction: true },
      dark:  { color: dc.toUpperCase(), kind: "rev", isWild: false, isAction: true },
    });
    // Skip (light) / Skip Everyone (dark): 2 each
    defs.push({ defId: `fp-${lc}-skip`, qty: 2,
      light: { color: lc.toUpperCase(), kind: "skip",    isWild: false, isAction: true },
      dark:  { color: dc.toUpperCase(), kind: "skipall", isWild: false, isAction: true },
    });
    // Flip: 2 each
    defs.push({ defId: `fp-${lc}-flip`, qty: 2,
      light: { color: lc.toUpperCase(), kind: "flip", isWild: false, isAction: true },
      dark:  { color: dc.toUpperCase(), kind: "flip", isWild: false, isAction: true },
    });
  }
  // Wild (light) / Wild (dark): 4 total — same colorless behavior both sides
  defs.push({ defId: "fp-wild", qty: 4,
    light: { color: null, kind: "wild-l", isWild: true, isAction: false },
    dark:  { color: null, kind: "wild-d", isWild: true, isAction: false },
  });
  // Wild Draw Two (light) / Wild Draw Color (dark): 4 total
  defs.push({ defId: "fp-wd2", qty: 4,
    light: { color: null, kind: "wd2", drawAmt: 2, isWild: true, isAction: true },
    dark:  { color: null, kind: "wdc", isWild: true, isAction: true },
  });
  // Total: 4*(9*2 + 2 + 2 + 2 + 2) + 4 + 4 = 4*22 + 8 = 88 + 8 = 96 → need 112
  // Bump numbers: add 1-9 × 2 more per color? That would be +72. Too many.
  // Actually light side per color: 9*2 + 2+2+2+2 = 18 + 8 = 26 per color × 4 = 104 + 8 wilds = 112 ✓
  // But above I already did 2 of each action. Let me verify: each color has: 18 nums + 2 d1 + 2 rev + 2 skip + 2 flip = 26. ✓
  // 26 × 4 = 104, + 4 wild + 4 wd2 = 112. ✓

  return defs;
}

/** Build a lookup map defId → FpCardDef for fast access. */
const _FLIP_DEFS = buildFlipDefs();
export const FP_CARD_MAP = new Map<string, FpCardDef>(_FLIP_DEFS.map(d => [d.defId, d]));

export function flipDefs(): FpCardDef[] { return _FLIP_DEFS; }

