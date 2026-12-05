import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// The built app is served by PocketBase from ../pb_public.
// In development, API calls are proxied to a local `pocketbase serve`.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Erwachsenenvertretung",
        short_name: "EV-Tracker",
        description: "Fahrten, Ausgaben und Kontakte erfassen, Berichte erstellen.",
        lang: "de-AT",
        start_url: "/",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#1f4e79",
        icons: [
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
        ],
      },
      workbox: {
        // Never cache API responses or receipts: they hold health data.
        navigateFallbackDenylist: [/^\/api\//, /^\/_\//],
        runtimeCaching: [],
      },
    }),
  ],
  build: {
    outDir: "../pb_public",
    emptyOutDir: true,
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8090",
    },
  },
});
