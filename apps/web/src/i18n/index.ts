import { BRAND_NAME } from "@arena/shared";
import en from "./en.json";

export type Key = keyof typeof en;
export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return en[key].replace(/\{(\w+)\}/g, (_, k: string) => (k === "brand" ? BRAND_NAME : String(vars[k] ?? "")));
}
