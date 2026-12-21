import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/analyze": "http://localhost:8000",
      "/examples": "http://localhost:8000",
      "/auth": "http://localhost:8000",
      "/chats": "http://localhost:8000",
      "/health": "http://localhost:8000",
    },
  },
});
