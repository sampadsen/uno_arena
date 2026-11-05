/** UNO All Wild card definitions. Every card is wild — always playable, no color/number restriction. */

export const AW_DEFIDS = ["aw-wild", "aw-rev", "aw-skip", "aw-skip2", "aw-d2", "aw-d4", "aw-tgt-d2", "aw-swap"] as const;
export type AwDefId = (typeof AW_DEFIDS)[number];

export type AwKind = "wild" | "rev" | "skip" | "skip2" | "d2" | "d4" | "tgt-d2" | "swap";

export interface AwFace {
  kind: AwKind;
  isAction: boolean; /** true for everything except plain wild */
  drawAmt?: number;  /** 2 for d2, 4 for d4/tgt-d2 */
  score: number;     /** 20 for plain wild, 50 for action wilds */
}

const AW_FACES: Record<AwDefId, AwFace> = {
  "aw-wild":   { kind: "wild",   isAction: false, score: 20 },
  "aw-rev":    { kind: "rev",    isAction: true,  score: 50 },
  "aw-skip":   { kind: "skip",   isAction: true,  score: 50 },
  "aw-skip2":  { kind: "skip2",  isAction: true,  score: 50 },
  "aw-d2":     { kind: "d2",     isAction: true,  drawAmt: 2, score: 50 },
  "aw-d4":     { kind: "d4",     isAction: true,  drawAmt: 4, score: 50 },
  "aw-tgt-d2": { kind: "tgt-d2", isAction: true,  drawAmt: 2, score: 50 },
  "aw-swap":   { kind: "swap",   isAction: true,  score: 50 },
};

export function awFaceOf(defId: string): AwFace | null {
  return AW_FACES[defId as AwDefId] ?? null;
}

/** 112-card All Wild deck. Quantities modelled after the game spec. */
export function allWildDefs(): { defId: string; qty: number }[] {
  return [
    { defId: "aw-wild",   qty: 4  },
    { defId: "aw-rev",    qty: 8  },
    { defId: "aw-skip",   qty: 8  },
    { defId: "aw-skip2",  qty: 8  },
    { defId: "aw-d2",     qty: 24 },
    { defId: "aw-d4",     qty: 12 },
    { defId: "aw-tgt-d2", qty: 24 },
    { defId: "aw-swap",   qty: 24 },
  ]; // total: 4+8+8+8+24+12+24+24 = 112 ✓
}

