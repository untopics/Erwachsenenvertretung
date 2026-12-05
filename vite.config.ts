/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// On GitHub Pages the app lives under /<repository>/; CI sets VITE_BASE.
const base = process.env.VITE_BASE || "/";

export default defineConfig({
  base,
  plugins: [
    react(),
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
        globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}"],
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
