// Serves the game's own page with a draft in the place of mission 2: the page's imports of mission
// 2's documents get the draft's instead, and a draft with Keepers or trade routes gets what belongs to them laid on. For the development server alone; the game's code, its
// data and its build know nothing of it.
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { REPO_ROOT, STAND_IN, hasKeepers, hasRoutes, hasWorks, overlayOf, readDraft, withMoreInSource } from "./draft";

const LAYERS_PATH = "/draft/layers.bin";
const CONTENT = `${resolve(REPO_ROOT, "packages/content").split("\\").join("/")}/`;

/** The part of a Vite plugin that is used here. */
export interface DraftPlugin {
  readonly name: string;
  readonly enforce: "pre";
  configureServer(server: { middlewares: { use(path: string, handler: (request: IncomingMessage, response: ServerResponse) => void): void } }): void;
  load(id: string): string | null;
}

export function draftPlugin(draftId: string): DraftPlugin {
  const folder = readDraft(draftId).folder;
  return {
    name: "rc-draft-mission",
    enforce: "pre",
    configureServer(server) {
      server.middlewares.use(LAYERS_PATH, (_request, response) => {
        response.setHeader("content-type", "application/octet-stream");
        response.end(readFileSync(resolve(folder, "layers.bin")));
      });
    },
    load(id) {
      const [path = "", query = ""] = id.split("?");
      if (!path.startsWith(CONTENT)) return null;
      const name = path.slice(CONTENT.length);
      const mission = `data/missions/${STAND_IN}`;
      if (name === `${mission}/layers.bin`) return `export default ${JSON.stringify(LAYERS_PATH)};`;
      if (name === `${mission}/map.json` && /(^|&)raw\b/.test(query)) return `export default ${JSON.stringify(readFileSync(resolve(folder, "map.json"), "utf8"))};`;
      if (query !== "" && !/^(t|v)=/.test(query)) return null;
      if (name === "src/mission2.ts") {
        const draft = readDraft(draftId);
        return withMoreInSource(readFileSync(path, "utf8"), { keepers: hasKeepers(draft), works: hasWorks(draft), routes: hasRoutes(draft) });
      }
      // Read anew each time: a page that is loaded again shows what was changed meanwhile.
      const document = overlayOf(readDraft(draftId))[name];
      return document === undefined ? null : JSON.stringify(document);
    },
  };
}
