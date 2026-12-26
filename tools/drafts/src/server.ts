// The development server of the game with a draft in it.
import { resolve } from "node:path";
import { createServer } from "vite";
import { REPO_ROOT, STAND_IN } from "./draft";
import { draftPlugin } from "./vitePlugin";

export interface DraftServer { readonly address: string; close(): Promise<void> }

export async function serveDraft(draftId: string, port?: number): Promise<DraftServer> {
  const root = resolve(REPO_ROOT, "apps/game");
  const server = await createServer({
    root, configFile: resolve(root, "vite.config.ts"), plugins: [draftPlugin(draftId)], logLevel: "warn", cacheDir: resolve(REPO_ROOT, "node_modules/.vite-draft", draftId),
    server: { host: "127.0.0.1", ...(port === undefined ? {} : { port }) },
  });
  await server.listen();
  const address = server.resolvedUrls?.local[0];
  if (address === undefined) throw new Error("the development server gave no address");
  return { address, close: () => server.close() };
}

/** A new town of the draft. `debug=1` puts read-only facts on `window.__game`. */
export const newTownAddress = (address: string, language = "ru"): string => `${address}?debug=1&new=1&mission=${STAND_IN}&lang=${language}&sw=0`;
