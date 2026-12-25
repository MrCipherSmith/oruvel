// The S1 spike scene of M0 (`@rc/render-babylon/spike`), for the measuring page alone.

export {
  createSpikeView,
  type KitModelInfo,
  type SpikeBuildInfo,
  type SpikeStats,
  type SpikeView,
  type SpikeViewOptions,
} from "./spikeView.js";
export { loadKitModels, type LoadedKitModel } from "./kitLoader.js";
export { KIT_MODEL_SLOTS, type KitModelSlot } from "./kitShowcase.js";
export { runCameraPath, type MeasureOptions, type MeasureResult } from "./measure.js";
export type { ScrollMode } from "./cameraRig.js";
export { assertSpikeScene, type CameraPose, type SpikeSceneDescription } from "./sceneDescription.js";
export type { FrameSummary } from "./frameStats.js";
