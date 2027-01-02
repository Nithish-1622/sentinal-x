import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api/workspace": { target: "http://localhost:8081", changeOrigin: true, rewrite: (p) => p.replace("/api/workspace", "/api/v1") },
      "/api/reasoning": { target: "http://localhost:8082", changeOrigin: true, rewrite: (p) => p.replace("/api/reasoning", "/api/v1") },
      "/api/artifact": { target: "http://localhost:8083", changeOrigin: true, rewrite: (p) => p.replace("/api/artifact", "/api/v1") },
      "/api/ai": {
        target: "http://localhost:8085",
        changeOrigin: true,
        rewrite: (p) => p === "/api/ai/capabilities"
          ? "/api/v1/ai/capabilities"
          : p.replace("/api/ai", "/api/v1"),
      },
      "/api/validation": { target: "http://localhost:8084", changeOrigin: true, rewrite: (p) => p.replace("/api/validation", "/api/v1") }
    }
  }
});
