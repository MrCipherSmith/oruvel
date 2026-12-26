// The two lists of models a build ships (apps/game/build/shippedModels.json), worked out from the
// contents of the campaign's missions in their order.
import type { BuildingModelsDef, ContentDb } from "../packages/content/src/index.js";
import { modelFilesFor } from "../packages/render-babylon/src/game/modelTable.js";
import { KIT_MODEL_SLOTS } from "../packages/render-babylon/src/spike/kitShowcase.js";

/** `first` is what mission 1, the title and the measuring page show; `later` is what only the missions after it show. */
export function shippedModels([first, ...later]: readonly ContentDb[], models?: BuildingModelsDef): { first: string[]; later: string[] } {
  if (first === undefined) throw new Error("no missions");
  const always = new Set([...modelFilesFor(first, models), ...KIT_MODEL_SLOTS.map((slot) => slot.file.replace(/\.glb$/, ""))]);
  return { first: [...always].sort(), later: [...new Set(later.flatMap((content) => modelFilesFor(content, models)))].filter((file) => !always.has(file)).sort() };
}
