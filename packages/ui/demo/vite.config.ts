import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig, type Plugin } from "vite";

/** The game's models for the title's picture, read from `assets/built/` (`pnpm assets`) as the game's own dev server does. */
const kit: Plugin = {
  name: "demo-kit",
  configureServer(server) {
    server.middlewares.use("/kit/", (request, response, next) => {
      const name = /^\/([a-z]+\/[a-z0-9_]+\.(?:glb|bin))$/.exec((request.url ?? "").split("?")[0] ?? "")?.[1];
      const file = name === undefined ? null : fileURLToPath(new URL(`../../../assets/built/${name}`, import.meta.url));
      if (file === null || !existsSync(file)) next();
      else response.end(readFileSync(file));
    });
  },
};

// The demo page of the interface shell. Built into `packages/ui/dist/demo` (git-ignored).
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "./",
  plugins: [kit],
  build: {
    outDir: fileURLToPath(new URL("../dist/demo", import.meta.url)),
    emptyOutDir: true,
    target: "es2022",
  },
  server: { port: 5183, strictPort: false },
});
