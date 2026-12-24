// Fetches and parses the built kit models for the page (`?kit=1`). The files are served under
// `kit/` straight from `assets/built/` (see `apps/game/vite.config.ts`); nothing is copied into
// the source tree.

import { kitModelProblems, parseKitGlb, type KitModel } from "./kitGlb.js";
import type { KitModelSlot } from "./kitShowcase.js";
import type { BuildingMeshDescription } from "./sceneDescription.js";

export interface LoadedKitModel extends KitModelSlot {
  readonly model: KitModel;
  readonly bytes: number;
}

/**
 * Loads one model per slot. A missing file, a file outside the kit's conventions, or a model
 * that does not fit the mesh it replaces is an error: nothing is repaired silently.
 */
export async function loadKitModels(
  baseUrl: string,
  slots: readonly KitModelSlot[],
  meshes: readonly BuildingMeshDescription[],
): Promise<LoadedKitModel[]> {
  return Promise.all(
    slots.map(async (slot) => {
      const response = await fetch(`${baseUrl}${slot.file}`);
      // A dev server answers an unknown path with the page itself, so check the type as well.
      if (!response.ok || (response.headers.get("content-type") ?? "").includes("text/html")) {
        throw new Error(`Kit model ${slot.file}: not found (HTTP ${response.status}). Run "pnpm assets", then rebuild or reload.`);
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const model = parseKitGlb(bytes);
      const standIn = meshes[slot.mesh];
      if (!standIn) {
        throw new Error(`Kit model ${slot.file}: the scene has no building mesh ${slot.mesh}.`);
      }
      const problems = kitModelProblems(model, standIn.footprint);
      if (problems.length > 0) {
        throw new Error(`Kit model ${slot.file} does not fit as built: ${problems.join("; ")}.`);
      }
      return { ...slot, model, bytes: bytes.byteLength };
    }),
  );
}
