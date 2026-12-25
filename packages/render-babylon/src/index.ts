// Public entry point of the Babylon.js renderer package: the game view of M1 (`createGameView`,
// driven by a `SimView`) and the S1 spike scene of M0. The engine-free scene description of
// the spike lives at `@rc/render-babylon/spike-scene`.
export {
  createGameView,
  type ContextNews,
  type DemolishThing,
  type FigureStage,
  HEIGHT_STEP_UNITS,
  ZOOM_STEPS_PIXELS_PER_UNIT,
  type GameCameraPose,
  type GameView,
  type GameViewEvent,
  type GameViewInfo,
  type GameViewOptions,
  type GameViewQuality,
  type GameViewStats,
  type AreaRect,
  type GhostRequest,
  type LayerPlate,
  type LayerRequest,
  type PersonHit,
  type SignOnScreen,
  type SignPort,
  type StagedPerson,
} from "./game/gameView.js";
export { CAMERA_TILT_DEG } from "./game/camera.js";
export { loadGameKit, type GameKit } from "./game/kit.js";
export { modelFilesFor } from "./game/modelTable.js";
export { STREET_DOINGS, type StreetDoing } from "./game/streetLife.js";
export { walkerThing, type WalkerThing } from "./game/figure/figures.js";
export { FIGURE_STILL_KINDS, figureStill, type FigureStill } from "./game/figure/stills.js";
export type { SourceGeometry } from "./game/instanceSet.js";
export type { DecorLayer } from "./game/propLayer.js";
export {
  createSpikeView,
  type KitModelInfo,
  type SpikeBuildInfo,
  type SpikeStats,
  type SpikeView,
  type SpikeViewOptions,
} from "./spike/spikeView.js";
export { loadKitModels, type LoadedKitModel } from "./spike/kitLoader.js";
export { KIT_MODEL_SLOTS, type KitModelSlot } from "./spike/kitShowcase.js";
export { runCameraPath, type MeasureOptions, type MeasureResult } from "./spike/measure.js";
export type { ScrollMode } from "./spike/cameraRig.js";
export { assertSpikeScene, type CameraPose, type SpikeSceneDescription } from "./spike/sceneDescription.js";
export type { FrameSummary } from "./spike/frameStats.js";
