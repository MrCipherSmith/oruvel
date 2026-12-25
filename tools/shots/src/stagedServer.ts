// A development server of the app in which some source files are replaced as they are read, for
// pictures of what the game cannot start yet (mission2.ts, mission2Panels.ts). Nothing on the
// disk changes, and no build of the game has any of it.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { REPO_ROOT } from "./paths.js";

const APP_DIR = resolve(REPO_ROOT, "apps/game");

/** The source with each text of a list replaced by the one beside it; a text that is not there stops the walk. */
export function replaced(source: string, changes: readonly (readonly [string, string])[]): string {
  let text = source;
  for (const [old, next] of changes) {
    if (!text.includes(old)) throw new Error(`a source file has changed: "${old}" is not there`);
    text = text.replace(old, () => next);
  }
  return text;
}

export interface DevServer {
  listen(): Promise<unknown>;
  readonly resolvedUrls: { readonly local: readonly string[] } | null;
  close(): Promise<void>;
}

/** What stands in for a source file of the app while it is served, by the end of the file's path. */
export type StandIns = Readonly<Record<string, (source: string) => string>>;

/** A development server of the app with some of its files replaced as they are read. Nothing on the disk changes. */
export async function serveStaged(cacheDir: string, standIns: StandIns): Promise<DevServer> {
  const entry = createRequire(resolve(APP_DIR, "package.json")).resolve("vite");
  const { createServer } = (await import(pathToFileURL(entry).href)) as { createServer(config: object): Promise<DevServer> };
  const server = await createServer({
    root: APP_DIR,
    configFile: resolve(APP_DIR, "vite.config.ts"),
    cacheDir,
    logLevel: "warn",
    server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
    plugins: [{
      name: "rc-staged-mission-2",
      enforce: "pre",
      load(id: string): string | null {
        const file = id.split("?")[0] ?? "";
        const found = Object.entries(standIns).find(([path]) => file.endsWith(path));
        return found === undefined ? null : found[1](readFileSync(file, "utf8"));
      },
    }],
  });
  await server.listen();
  return server;
}
