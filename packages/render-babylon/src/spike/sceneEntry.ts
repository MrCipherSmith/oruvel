// Engine-free entry point (`@rc/render-babylon/spike-scene`): scene description types, the
// generator and the pure helpers. Tools import this instead of the package root so that no
// engine code is loaded in Node.
export * from "./sceneDescription.js";
export * from "./generateScene.js";
export { buildSoup, countTriangles, partTriangles, parseColor, type TriangleSoup } from "./primitives.js";
export { evaluateCameraPath, type MutableCameraPose } from "./cameraPath.js";
export { summarizeFrameTimes, percentile, type FrameSummary } from "./frameStats.js";
export { kitModelProblems, linearToSrgb, parseKitGlb, type KitModel } from "./kitGlb.js";
export {
  KIT_MODEL_SLOTS,
  checkRowStations,
  kitShowcase,
  type KitModelSlot,
  type KitShowcase,
  type ShowcasePlacement,
  type WalkerStation,
} from "./kitShowcase.js";
