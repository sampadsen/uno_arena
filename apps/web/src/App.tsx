import { useEffect } from "react";
import { BRAND_NAME } from "@arena/shared";
import { Header } from "./components/Header";
import { t, type Key } from "./i18n";
import { useNet } from "./net/store";
import { Cards } from "./pages/Cards";
import { Friends } from "./pages/Friends";
import { Landing } from "./pages/Landing";
import { Room } from "./pages/Room";
import { Setup } from "./pages/Setup";
import { navigate, usePath } from "./router";

export default function App() {
  const [path = "/", query = ""] = usePath().split("?");
  const { room, error, status, clearError, boot } = useNet();
  const mode = new URLSearchParams(query).get("mode") ?? undefined, join = path.match(/^\/join\/(\d{6})$/);
  useEffect(boot, [boot]);
  useEffect(() => { if (room) navigate("/room"); }, [room?.code]);
  useEffect(() => { if (!room && location.pathname === "/room") navigate("/"); }, [room]);
  useEffect(() => { if (!error) return; const id = setTimeout(clearError, 4000); return () => clearTimeout(id); }, [error, clearError]);
  const page = path === "/room" ? <Room /> : path === "/bots" ? <Setup kind="bots" /> : path === "/online" ? <Setup kind="online" />
    : path === "/friends" || path === "/create" || join ? <Friends code={join?.[1]} mode={mode} /> : path === "/cards" ? <Cards /> : <Landing />;
  return (<>
    <Header />
    {room && status === "reconnecting" && <div className="banner" role="status">{t("status.reconnecting")}</div>}
    {error && <div className="toast" role="alert">{t(`errors.${error}` as Key)}</div>}
    {page}
    {path !== "/room" && <footer className="container footer"><p>{t("footer.disclaimer")}</p><small>{BRAND_NAME}</small></footer>}
  </>);
}
