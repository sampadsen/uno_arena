const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
const AV = ["RED", "YELLOW", "GREEN", "BLUE"];
export function profile() {
  let avatar = get("arena.avatar");
  if (!avatar) { avatar = AV[Math.floor(Math.random() * 4)]!; set("arena.avatar", avatar); }
  return { name: get("arena.name") ?? "", avatar };
}
export const saveName = (n: string) => set("arena.name", n);
