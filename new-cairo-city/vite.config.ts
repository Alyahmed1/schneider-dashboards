import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev the street-lighting API is served by `npm run api` (python scripts/dev_api.py).
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, proxy: { "/api": "http://127.0.0.1:8787" } },
});
