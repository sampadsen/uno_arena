export const CLASSIC_COLORS = ["RED", "YELLOW", "GREEN", "BLUE"] as const;
export type ClassicColor = (typeof CLASSIC_COLORS)[number];
export type Face = { color: ClassicColor | null; kind: "num" | "skip" | "rev" | "d2" | "wild" | "w4"; n?: number };

/** Classic deck as data: 4 colours x (one 0, two each of 1-9, skip, reverse, draw two) = 100, plus 4 wild and 4 wild draw four = 108. */
export function classicDefs(): { defId: string; qty: number }[] {
  const out: { defId: string; qty: number }[] = [];
  for (const c of CLASSIC_COLORS) {
    const k = c.toLowerCase();
    out.push({ defId: `${k}-0`, qty: 1 });
    for (let n = 1; n <= 9; n++) out.push({ defId: `${k}-${n}`, qty: 2 });
    for (const a of ["skip", "rev", "d2"]) out.push({ defId: `${k}-${a}`, qty: 2 });
  }
  out.push({ defId: "wild", qty: 4 }, { defId: "w4", qty: 4 });
  return out;
}
export function faceOf(defId: string): Face {
  if (defId === "wild" || defId === "w4") return { color: null, kind: defId };
  const [c = "", v = ""] = defId.split("-");
  const color = c.toUpperCase() as ClassicColor;
  return /^\d$/.test(v) ? { color, kind: "num", n: Number(v) } : { color, kind: v as Face["kind"] };
}
