// Public entry point of the Babylon.js renderer package: the game view of M1 (`createGameView`,
// driven by a `SimView`). The S1 spike scene of M0 has an entry of its own,
// `@rc/render-babylon/spike`: what this file exports is part of a player's first download. The
// engine-free scene description of the spike lives at `@rc/render-babylon/spike-scene`.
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
  type WalkLine,
  type PersonHit,
  type SignOnScreen,
  type SignPort,
  type StagedCaravan,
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
export type { ScrollMode } from "./spike/cameraRig.js";
