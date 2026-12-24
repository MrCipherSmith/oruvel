// Loads the built kit models the game view draws (`assets/built/`, served under `kit/`). The
// reader is the spike's `parseKitGlb`: it merges a file into one mesh in the view's frame
// (x east, y up, z north, front to the south) with sRGB vertex colours.
//
// A file that is missing or outside the kit's conventions is not an error here: it is listed
// in `missing` or `problems`, and the view draws a fallback box in its place.

import { parseKitGlb, type KitModel } from "../spike/kitGlb.js";
import { allModelFiles } from "./modelTable.js";

export interface GameKit {
  /** Parsed models by table name, for example "buildings/well". */
  readonly models: ReadonlyMap<string, KitModel>;
  readonly missing: readonly string[];
  readonly problems: readonly string[];
  readonly bytes: number;
}

export const EMPTY_KIT: GameKit = { models: new Map(), missing: [], problems: [], bytes: 0 };

export async function loadGameKit(baseUrl: string, files: readonly string[] = allModelFiles()): Promise<GameKit> {
  const models = new Map<string, KitModel>();
  const missing: string[] = [];
  const problems: string[] = [];
  let bytes = 0;
  await Promise.all(
    files.map(async (file) => {
      try {
        const response = await fetch(`${baseUrl}${file}.glb`);
        // A dev server answers an unknown path with the page itself, so check the type as well.
        if (!response.ok || (response.headers.get("content-type") ?? "").includes("text/html")) {
          missing.push(file);
          return;
        }
        const data = new Uint8Array(await response.arrayBuffer());
        bytes += data.byteLength;
        models.set(file, parseKitGlb(data));
      } catch (error) {
        problems.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }),
  );
  missing.sort();
  problems.sort();
  return { models, missing, problems, bytes };
}
