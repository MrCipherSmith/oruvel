// Serves the game's own page with a draft in the place of mission 2: the page's imports of mission
// 2's documents get the draft's instead. For the development server alone; the game's code, its
// data and its build know nothing of it.
import { readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { resolve } from "node:path";
import { REPO_ROOT, STAND_IN, overlayOf, readDraft } from "./draft";

const LAYERS_PATH = "/draft/layers.bin";
const CONTENT = `${resolve(REPO_ROOT, "packages/content").split("\\").join("/")}/`;
const MODEL_TABLE = "packages/render-babylon/src/game/modelTable.ts";
const MODELS_START = "export const BUILDING_MODELS: Readonly<Record<string, BuildingModelSpec>> = {";

/** The part of a Vite plugin that is used here. */
export interface DraftPlugin {
  readonly name: string;
  readonly enforce: "pre";
  configureServer(server: { middlewares: { use(path: string, handler: (request: IncomingMessage, response: ServerResponse) => void): void } }): void;
  load(id: string): string | null;
  transform(code: string, id: string): string | null;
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
      // Read anew each time: a page that is loaded again shows what was changed meanwhile.
      const document = overlayOf(readDraft(draftId))[name];
      return document === undefined ? null : JSON.stringify(document);
    },
    transform(code, id) {
      if (!id.split("?")[0]?.endsWith(MODEL_TABLE)) return null;
      const models = Object.entries(readDraft(draftId).own.models ?? {});
      if (!code.includes(MODELS_START)) throw new Error(`${MODEL_TABLE} no longer has the table tools/drafts adds to`);
      return code.replace(MODELS_START, `${MODELS_START}\n${models.map(([kind, stages]) => `  ${JSON.stringify(kind)}: { stages: ${JSON.stringify(stages)}, perTile: false },`).join("\n")}`);
    },
  };
}
