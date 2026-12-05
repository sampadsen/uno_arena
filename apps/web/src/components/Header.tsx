import { BRAND_NAME } from "@arena/shared";
import { t } from "../i18n";
import { Link } from "../router";
import { useSettings, type Motion } from "../settings";
import { Logo } from "./Logo";

export function Header() {
  const { motion, setMotion } = useSettings();
  return (
    <header className="site-header">
      <div className="container bar">
        <Link to="/" className="brand"><Logo /><span>{BRAND_NAME}</span></Link>
        <nav aria-label="Primary">
          <a href="/#modes" className="nav-desk">{t("nav.modes")}</a>
          <a href="/#how" className="nav-desk">{t("nav.how")}</a>
          <Link to="/cards" className="nav-cards">🃏 <span>Cards</span></Link>
        </nav>
        <select aria-label={t("motion.label")} value={motion} onChange={(e) => setMotion(e.target.value as Motion)}>
          {(["full", "reduced", "off"] as const).map((m) => <option key={m} value={m}>{t(`motion.${m}`)}</option>)}
        </select>
      </div>
    </header>
  );
}
