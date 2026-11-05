import type { CSSProperties } from "react";
import type { GameMode } from "@arena/shared";
import { t, type Key } from "../i18n";
import { Link } from "../router";
import { Card, type CardProps } from "./Card";

const SAMPLES: Record<GameMode, CardProps[]> = {
  classic: [{ color: "RED", value: 7 }, { color: "BLUE", action: "REVERSE" }, { action: "WILD" }],
  "no-mercy": [{ color: "RED", label: "+4" }, { action: "WILD", label: "+10" }, { color: "YELLOW", label: "+2" }],
  "all-wild": [{ action: "WILD", label: "+2" }, { action: "SKIP" }, { action: "WILD", label: "+4" }],
  flip: [{ color: "BLUE", value: 3 }, { color: "TEAL", label: "+5" }, { color: "PURPLE", value: 8 }],
  flex: [{ color: "GREEN", value: 4 }, { color: "ORANGE", label: "F" }, { color: "BLUE", value: 9 }],
  dare: [{ color: "ORANGE", label: "?" }, { color: "YELLOW", value: 6 }, { color: "RED", action: "REVERSE" }],
  party: [{ color: "PINK", value: 1 }, { color: "YELLOW", label: "+2" }, { color: "TEAL", value: 7 }],
  teams: [{ color: "BLUE", value: 6 }, { color: "BLUE", action: "SKIP" }, { color: "RED", value: 6 }],
};

export function ModeCard({ mode }: { mode: GameMode }) {
  return (
    <Link to={`/create?mode=${mode}`} className="mode" data-mode={mode}>
      <div className="mode-art" aria-hidden="true">
        {SAMPLES[mode].map((c, i) => <div key={i} style={{ "--i": i - 1 } as CSSProperties}><Card {...c} /></div>)}
      </div>
      <div className="mode-body"><h3>{t(`mode.${mode}.name` as Key)}</h3><p>{t(`mode.${mode}.tagline` as Key)}</p></div>
    </Link>
  );
}
