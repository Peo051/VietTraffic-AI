import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const devProxyTarget = env.VITE_DEV_PROXY_TARGET || "http://127.0.0.1:8780";

  return {
    plugins: [react()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target: devProxyTarget,
          changeOrigin: false,
        },
        "/health": {
          target: devProxyTarget,
          changeOrigin: false,
        },
      },
    },
    build: {
      outDir: "dist",
      emptyOutDir: true,
      manifest: true,
      sourcemap: false,
      cssCodeSplit: false,
      modulePreload: { polyfill: false },
      rollupOptions: {
        output: {
          // Deterministic 3-file output (/index.html, /app.js, /app.css) compatible with
          // Codex's existing strict _ASSETS whitelist and strict CSP without Backend edits.
          inlineDynamicImports: true,
          entryFileNames: "app.js",
          assetFileNames: (assetInfo) => {
            if (assetInfo.names?.some((n) => n.endsWith(".css")) || assetInfo.name?.endsWith(".css")) {
              return "app.css";
            }
            return "assets/[name]-[hash][extname]";
          },
        },
      },
    },
  };
});
