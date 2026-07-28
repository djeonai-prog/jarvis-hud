import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The HUD talks to the server on port 9120 (WS at /ws, REST under /api).
// In dev we proxy those so the Vite origin works seamlessly.
export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:9120",
      "/ws": {
        target: "ws://127.0.0.1:9120",
        ws: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    chunkSizeWarningLimit: 1500,
  },
});
