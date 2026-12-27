import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import react from "@vitejs/plugin-react";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

// Match scripts/dev.js when Vite is started directly from the client directory.
const serverEnv = new URL("../server/.env", import.meta.url);
function apiTarget() {
  const port =
    process.env.PORT ||
    (existsSync(serverEnv) && parseEnv(readFileSync(serverEnv, "utf8")).PORT) ||
    5080;
  return `http://127.0.0.1:${port}`;
}

export default defineConfig(({ command }) => {
  const target = command === "serve" ? apiTarget() : undefined;
  return {
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        manifest: false,
        injectRegister: "auto",
        workbox: {
          globIgnores: [
            "fonts/space-mono-*.woff2",
            "fonts/fonts.css",
            "registerSW.js",
            "sw-nav.js",
          ],
          globPatterns: [
            "**/*.{js,css,html,woff2,svg,webmanifest}",
            "posters/*.jpg",
          ],
          importScripts: ["sw-nav.js"],
          navigateFallback: null,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
        },
      }),
    ],
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target,
          changeOrigin: true,
        },
        "/uploads": {
          target,
          changeOrigin: true,
        },
      },
    },
  };
});
