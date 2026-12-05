import { faceOf, fpFaceOf, type CardColor } from "@arena/shared";
import type { CardProps } from "./components/Card";

export function propsOf(defId: string, side?: "LIGHT" | "DARK"): CardProps {
  // ── Flex cards ──────────────────────────────────────────────────────────────
  if (defId.startsWith("fx-")) {
    if (defId === "fx-wild-allflip")  return { action: "WILD", label: "FLIP" };
    if (defId === "fx-wild-tgt-d2")   return { action: "WILD", label: "TGT+2" };
    if (defId === "fx-wild-alldraw")  return { action: "WILD", label: "ALL+2" };
    if (defId === "fx-wild-d4")       return { action: "WILD", label: "+4" };
    const parts = defId.split("-"); // ["fx", color, kind, ?extra]
    const color = (parts[1] ?? "").toUpperCase() as CardColor;
    const kind  = parts[2] ?? "";
    if (!isNaN(Number(kind))) return { color, value: Number(kind) };
    if (kind === "skip"  || kind === "fskip") return { color, action: "SKIP" };
    if (kind === "rev"   || kind === "frev")  return { color, action: "REVERSE" };
    if (kind === "d2"    || kind === "fd2")   return { color, label: "+2" };
    return { color };
  }

  // ── Flip cards ──────────────────────────────────────────────────────────────
  if (defId.startsWith("fp-")) {
    if (side) {
      const ff = fpFaceOf(defId, side);
      if (ff) {
        if (ff.kind === "wild-l" || ff.kind === "wild-d") return { action: "WILD" };
        if (ff.kind === "wd2")     return { action: "WILD", label: "+2" };
        if (ff.kind === "wdc")     return { action: "WILD", label: "+COL" };
        const color = ff.color as CardColor;
        if (ff.kind === "num")     return { color, value: ff.value };
        if (ff.kind === "d1")      return { color, label: "+1" };
        if (ff.kind === "d5")      return { color, label: "+5" };
        if (ff.kind === "rev")     return { color, action: "REVERSE" };
        if (ff.kind === "skip")    return { color, action: "SKIP" };
        if (ff.kind === "skipall") return { color, action: "SKIP" };
        if (ff.kind === "flip")    return { color, label: "FLIP" };
      }
    }
    if (defId === "fp-wild")  return { action: "WILD" };
    if (defId === "fp-wd2")   return { action: "WILD", label: "+2" };
    const parts = defId.split("-"); // ["fp", color, kind]
    const color = (parts[1] ?? "").toUpperCase() as CardColor;
    const kind  = parts[2] ?? "";
    if (!isNaN(Number(kind))) return { color, value: Number(kind) };
    if (kind === "d1")    return { color, label: "+1" };
    if (kind === "d5")    return { color, label: "+5" };
    if (kind === "rev")   return { color, action: "REVERSE" };
    if (kind === "skip")  return { color, action: "SKIP" };
    if (kind === "flip")  return { color, label: "FLIP" };
    return { color };
  }

  // ── All Wild cards ──────────────────────────────────────────────────────────
  if (defId.startsWith("aw-")) {
    if (defId === "aw-wild")    return { action: "WILD" };
    if (defId === "aw-rev")     return { action: "WILD", label: "REV" };
    if (defId === "aw-skip")    return { action: "WILD", label: "SKIP" };
    if (defId === "aw-skip2")   return { action: "WILD", label: "SKIP2" };
    if (defId === "aw-d2")      return { action: "WILD", label: "+2" };
    if (defId === "aw-d4")      return { action: "WILD", label: "+4" };
    if (defId === "aw-tgt-d2")  return { action: "WILD", label: "TGT+2" };
    if (defId === "aw-swap")    return { action: "WILD", label: "SWAP" };
    return { action: "WILD" };
  }

  // ── No Mercy extra cards ────────────────────────────────────────────────────
  if (defId === "w10") return { action: "WILD", label: "+10" };
  if (defId === "wsa") return { action: "WILD", label: "SKP*" };
  if (defId === "wdc") return { action: "WILD", label: "DISC" };
  if (defId.startsWith("nm-")) {
    if (defId === "nm-wrd4")     return { action: "WILD", label: "REV+4" };
    if (defId === "nm-wd6")      return { action: "WILD", label: "+6" };
    if (defId === "nm-wd10")     return { action: "WILD", label: "+10" };
    if (defId === "nm-roulette") return { action: "WILD", label: "ROUL" };
    const parts = defId.split("-");
    const color = (parts[1] ?? "").toUpperCase() as CardColor;
    const kind  = parts[2] ?? "";
    if (kind === "d4")        return { color, label: "+4" };
    if (kind === "skipall")   return { color, action: "SKIP" };
    if (kind === "discardall") return { color, label: "DISC" };
    return { color };
  }

  // ── Classic cards ───────────────────────────────────────────────────────────
  const f = faceOf(defId);
  if (f.kind === "wild") return { action: "WILD" };
  if (f.kind === "w4")   return { action: "WILD", label: "+4" };
  const color = f.color as CardColor;
  return f.kind === "num"  ? { color, value: f.n }
       : f.kind === "skip" ? { color, action: "SKIP" }
       : f.kind === "rev"  ? { color, action: "REVERSE" }
       : { color, label: "+2" };
}
