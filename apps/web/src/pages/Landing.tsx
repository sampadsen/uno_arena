import type { CSSProperties } from "react";
import { BRAND_NAME, GAME_MODES } from "@arena/shared";
import { Card, type CardProps } from "../components/Card";
import { ModeCard } from "../components/ModeCard";
import { t, type Key } from "../i18n";
import { Link } from "../router";

const HERO: CardProps[] = [{ color: "RED", value: 7 }, { color: "YELLOW", label: "+2" }, { action: "WILD" }, { color: "GREEN", action: "REVERSE" }, { color: "BLUE", value: 4 }];
const N = [1, 2, 3, 4, 5] as const;

export function Landing() {
  return (
    <>
      <section className="container hero">
        <div>
          <h1>{BRAND_NAME}</h1>
          <p className="tagline">{t("brand.tagline")}</p>
          <p className="sub">{t("landing.sub")}</p>
          <div className="choices">
            <Link to="/friends" className="choice choice-main"><b>{t("choose.friends")}</b><span>{t("choose.friends.sub")}</span></Link>
            <Link to="/bots" className="choice"><b>{t("choose.bots")}</b><span>{t("choose.bots.sub")}</span></Link>
            <Link to="/online" className="choice"><b>{t("choose.online")}</b><span>{t("choose.online.sub")}</span></Link>
          </div>
          <Link to="/cards" className="cards-cta" aria-label="View all UNO card types and rules">
            <span className="cards-cta-icon">🃏</span>
            <span className="cards-cta-text">
              <b>Card Guide</b>
              <small>All card types · Wild rules · Quick reference</small>
            </span>
            <span className="cards-cta-arrow">→</span>
          </Link>
        </div>
        <div className="fan" aria-hidden="true">
          {HERO.map((c, i) => <div className="fan-item" key={i} style={{ "--i": i - 2 } as CSSProperties}><Card {...c} /></div>)}
        </div>
      </section>
      <section className="container section" id="modes">
        <h2>{t("landing.modes")}</h2>
        <ul className="modes">{GAME_MODES.map((m) => <li key={m}><ModeCard mode={m} /></li>)}</ul>
      </section>
      <section className="container section" id="how">
        <h2>{t("landing.how")}</h2>
        <ol className="steps">{N.map((n) => <li key={n}><h3>{t(`how.${n}.title` as Key)}</h3><p>{t(`how.${n}.body` as Key)}</p></li>)}</ol>
      </section>
      <section className="container section">
        <h2>{t("landing.why")}</h2>
        <dl className="why">{N.map((n) => <div key={n}><dt>{t(`why.${n}.title` as Key)}</dt><dd>{t(`why.${n}.body` as Key)}</dd></div>)}</dl>
      </section>
    </>
  );
}
