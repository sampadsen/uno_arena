import { COLOR_SYMBOL, type CardColor } from "@arena/shared";
import { t } from "../i18n";

export function SizePicker({ options, value, onChange }: { options: number[]; value: number; onChange: (n: number) => void }) {
  return (
    <div role="radiogroup" aria-label={t("setup.players")} className="sizes">
      {options.map((n) => <button key={n} type="button" role="radio" aria-checked={n === value} onClick={() => onChange(n)}>{n}</button>)}
    </div>
  );
}
export function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="field"><label htmlFor="nm">{t("setup.name")}</label>
      <input id="nm" maxLength={20} autoComplete="nickname" value={value} placeholder="Guest" onChange={(e) => onChange(e.target.value)} /></div>
  );
}
const DARK_INK = new Set(["YELLOW", "GREEN"]);
export function Avatar({ name, color }: { name: string; color: string }) {
  const c = (color in COLOR_SYMBOL ? color : "RED") as CardColor;
  return <span className="av" aria-hidden="true" style={{ background: `var(--c-${c.toLowerCase()})`, color: DARK_INK.has(c) ? "#10141a" : "#fff" }}>{(name[0] ?? "?").toUpperCase()}</span>;
}
