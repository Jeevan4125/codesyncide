import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      globals: {
        process: true,
        Buffer: true,
        global: true,
      },
    }),
  ],
  resolve: {
    alias: [
      {
        find: "monaco-editor/esm/vs/editor/editor.api.js",
        replacement: fileURLToPath(
          new URL("./node_modules/monaco-editor/esm/vs/editor/editor.api.js", import.meta.url),
        ),
      },
    ],
  },
  base: "./",
  worker: {
    format: "es",
  },
  server: {
    port: 5173,
  },
  envDir: "src/renderer",
});