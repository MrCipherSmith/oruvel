// Loads the built kit models the game view draws (`assets/built/`, served under `kit/`). The
// reader is the spike's `parseKitGlb`: it merges a file into one mesh in the view's frame
// (x east, y up, z north, front to the south) with sRGB vertex colours.
//
// A file that is missing or outside the kit's conventions is not an error here: it is listed
// in `missing` or `problems`, and the view draws a fallback box in its place. On a phone a
// file can be lost on the way (D_models_try_again): it is asked for a second and a third time before
// the town opens, and `fetchLacking` asks again while the town is played.

import { parseKitGlb, type KitModel } from "../spike/kitGlb.js";
import { allModelFiles } from "./modelTable.js";

export interface GameKit {
  /** Parsed models by table name, for example "buildings/well". `fetchLacking` adds to it. */
  readonly models: ReadonlyMap<string, KitModel>;
  /** Files the site answered without a model, and files that did not arrive or cannot be read (with the reason). */
  readonly missing: readonly string[];
  readonly problems: readonly string[];
  readonly bytes: number;
  /** Asks once more for every file that is not here. True when at least one came: the view then has to draw anew. */
  fetchLacking(): Promise<boolean>;
}

export const EMPTY_KIT: GameKit = { models: new Map(), missing: [], problems: [], bytes: 0, fetchLacking: () => Promise.resolve(false) };

/** Milliseconds before a file that got lost is asked for again, while the town waits for it. */
const AGAIN_AFTER_MS = [300, 1200] as const;

const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

export async function loadGameKit(baseUrl: string, files: readonly string[] = allModelFiles(), wait: (ms: number) => Promise<void> = pause): Promise<GameKit> {
  const models = new Map<string, KitModel>();
  /** Why a file is not here: null for one the site does not have. */
  const lacking = new Map<string, string | null>();
  let bytes = 0;
  const one = async (file: string): Promise<void> => {
    try {
      const response = await fetch(`${baseUrl}${file}.glb`);
      // A dev server answers an unknown path with the page itself, so check the type as well.
      if (!response.ok || (response.headers.get("content-type") ?? "").includes("text/html")) {
        lacking.set(file, null);
        return;
      }
      const data = new Uint8Array(await response.arrayBuffer());
      models.set(file, parseKitGlb(data));
      bytes += data.byteLength;
      lacking.delete(file);
    } catch (error) {
      lacking.set(file, error instanceof Error ? error.message : String(error));
    }
  };
  await Promise.all(files.map(one));
  for (const ms of AGAIN_AFTER_MS) {
    // What the site does not have will not be there a second later either: the town does not wait for that.
    const lost = [...lacking.keys()].filter((file) => lacking.get(file) !== null);
    if (lost.length === 0) break;
    await wait(ms);
    await Promise.all(lost.map(one));
  }
  return {
    models,
    get missing() { return [...lacking].flatMap(([file, why]) => (why === null ? [file] : [])).sort(); },
    get problems() { return [...lacking].flatMap(([file, why]) => (why === null ? [] : [`${file}: ${why}`])).sort(); },
    get bytes() { return bytes; },
    async fetchLacking() {
      const had = models.size;
      await Promise.all([...lacking.keys()].map(one));
      return models.size > had;
    },
  };
}
