import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";
import { BRAND_NAME } from "../../packages/shared/src/brand";

// Injects the single brand constant into index.html (title, meta tags).
const brand = { name: "brand-name", transformIndexHtml: (html: string) => html.replaceAll("%BRAND_NAME%", BRAND_NAME) };
export default defineConfig({
  plugins: [react(), brand],
  resolve: {
    alias: {
      "@arena/shared": resolve(__dirname, "../../packages/shared/src/index.ts"),
    },
  },
});
