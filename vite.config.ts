/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

// pdf.js needs font, CMap, ICC and decoder files at runtime. Ship them with the
// app (under pdfjs/) so PDFs render offline; the service worker precaches them.
function pdfjsAssets(): Plugin {
  const root = join(process.cwd(), "node_modules/pdfjs-dist");
  const dirs = ["cmaps", "standard_fonts", "iccs", "wasm"];
  return {
    name: "pdfjs-assets",
    apply: "build",
    generateBundle() {
      for (const dir of dirs) {
        for (const name of readdirSync(join(root, dir))) {
          if (name.startsWith("LICENSE") || name.includes("quickjs")) continue;
          this.emitFile({ type: "asset", fileName: `pdfjs/${dir}/${name}`, source: readFileSync(join(root, dir, name)) });
        }
      }
    },
  };
}

// On GitHub Pages the app lives under /<repository>/; CI sets VITE_BASE.
const base = process.env.VITE_BASE || "/";

export default defineConfig({
  base,
  plugins: [
    react(),
    pdfjsAssets(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Erwachsenenvertretung",
        short_name: "EV-Tracker",
        description: "Fahrten, Ausgaben und Kontakte erfassen, Berichte erstellen.",
        lang: "de-AT",
        start_url: base,
        scope: base,
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#1f4e79",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,webmanifest,bcmap,pfb,ttf,icc,wasm}", "pdfjs/**/*"],
        // The pdf.js worker is about 1.5 MB.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // S3 requests must never be cached by the service worker.
        runtimeCaching: [],
      },
    }),
  ],
  test: {
    environment: "node",
    setupFiles: ["./src/test/setup.ts"],
  },
});
