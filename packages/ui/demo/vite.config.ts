import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";

// The demo page of the interface shell. Built into `packages/ui/dist/demo` (git-ignored).
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  build: {
    outDir: fileURLToPath(new URL("../dist/demo", import.meta.url)),
    emptyOutDir: true,
    target: "es2022",
  },
  server: { port: 5183, strictPort: false },
});
