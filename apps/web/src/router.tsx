import { useSyncExternalStore, type AnchorHTMLAttributes } from "react";

const subscribe = (cb: () => void) => { addEventListener("popstate", cb); return () => removeEventListener("popstate", cb); };
export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname + location.search);
export function navigate(to: string) { history.pushState(null, "", to); dispatchEvent(new PopStateEvent("popstate")); scrollTo(0, 0); }

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return <a href={to} {...rest} onClick={(e) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); navigate(to);
  }} />;
}
