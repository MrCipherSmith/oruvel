// The game view (M1-27, M1-28): a Babylon.js scene driven by a `SimView`.
//
// Boundary (API-M3, API-X1, API-X3): the view reads the simulation only through the read-only
// `SimView` and the events a step returned, and nothing that leaves this module is an engine
// type: tiles, pixels and reason codes are plain numbers and strings. It never writes to
// simulation state; with `stateHash` set (dev builds) every `sync` and every frame is
// checked by comparing the hash before and after.
//
// What is read when (REN-M9)
// - `sync(events)` after every `step()` or `applyCommands()`: the mirrors of roads, buildings
//   and props change for what the events name; the flood channel of the ground-state texture
//   is refreshed on "floodChanged" and the fertility channel once per game day (the core has
//   no fertility event), each by the rectangle that changed; the water level of the new tick
//   is noted.
// - `render(alpha)` every frame: the water level between the last two ticks and the walker
//   arrays. Nothing else of the state is touched per frame.
//
// The townspeople (`streetLife.ts`) are worked out from the tick and the state in every frame and
// never written anywhere: they are picture only.
//
// Shared materials (REN-M11): terrain, palette-lit, water, walker, contact, ghost, demolish, flame, stain, smoke.

import { loadFun, loadOverview, loadStreetLife, loadTroubleLook, loadViewSigns, type ContentDb, type FiguresDef, type StreetLifeDef, type TroubleLookDef, type ViewSignsDef } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { Engine } from "@babylonjs/core/Engines/engine.js";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";

import { CameraInput, type ScrollMode } from "../spike/cameraRig.js";
import { thinInstanceSetBufferCalls } from "../spike/thinInstancer.js";
import { BoatLayer } from "./boatLayer.js";
import { BuildingLayer } from "./buildingLayer.js";
import { CAMERA_TILT_DEG, GameCamera, ZOOM_STEPS_PIXELS_PER_UNIT, type PointerRay } from "./camera.js";
import { createDecks } from "./decks.js";
import { DemolishOverlay, type DemolishThing } from "./demolishOverlay.js";
import { SaplingLayer } from "./saplingLayer.js";
import { CordLayer } from "./cordLayer.js";
import { BuildingSigns, signPort, type SignPort } from "./buildingSigns.js";
import { AreaPreview, Ghost, RampGhost, roadTilesOf, type AreaPiece, type AreaRect } from "./ghost.js";
import { emptyPerson, STREET_DOINGS } from "./streetLife.js";
import { HippoPen } from "./hippoPen.js";
import { pickTile, worldX, worldZ, type GroundField, type TileHit } from "./groundMath.js";
import { EntryMarker } from "./entryMarker.js"; // entry marker
import { CHANNEL_FERTILITY, CHANNEL_FLOOD, FLOOD_DEPTH_MAX, GroundState } from "./groundState.js";
import { EMPTY_KIT, type GameKit } from "./kit.js";
import { GAME_LOOK, type GameLook } from "./look.js";
import { FALLBACK_ROAD } from "./modelTable.js";
import { PlaceMark } from "./placeMark.js";
import { LayerSheet, type LayerRequest } from "./layerSheet.js";
import { WalkLines, type WalkLine } from "./walkLines.js";
import { WorkSigns } from "./workSigns.js";
import { modelSide } from "./facing.js";
import type { StagedCaravan } from "./packAnimals.js";
import { PeopleLayer, type FigureStage, type PersonHit, type Projector } from "./peopleLayer.js";
import { PropLayer, type DecorLayer } from "./propLayer.js";
import { RoadLayer, rampGeometry } from "./roadLayer.js";
import { plannedRamps } from "./roadShape.js";
import { createGroundCurve } from "./groundCurve.js";
import { createTerrain } from "./terrain.js";
import { TroubleLayer } from "./troubleLayer.js";
import { createWater } from "./water.js";

/** World units per height step: four steps of flood are one tile of water. */
export const HEIGHT_STEP_UNITS = 0.25;
/** One fixed-point unit of the simulation's water level, in height steps. */
const LEVEL_FP_ONE = 1024;
/** How fast held pan keys move the view, in CSS pixels a second: a window's width in about two seconds. */
const PAN_KEYS_PIXELS_PER_SECOND = 700;

/** How fast the ripples run in the calm picture, as a share of their usual pace: the river still flows, and nothing glitters. */
const CALM_WATER = 0.25;

/** An event as the view takes it: any object with a kind. Kinds it does not know are skipped. */
export interface GameViewEvent {
  readonly kind: string;
}

export interface GameViewOptions {
  /** The simulation's read-only view. The game view never writes through it. */
  readonly view: SimView;
  readonly content: ContentDb;
  /** Built kit models from `loadGameKit`; without it everything is drawn as fallback boxes. */
  readonly kit?: GameKit;
  /** How people are drawn and what the townspeople do; default: the shipped tunables. */
  readonly streetLife?: StreetLifeDef;
  /** How the signs at buildings behave; default: the shipped tunables. */
  readonly viewSigns?: ViewSignsDef;
  /** How fires and homes in want look; default: the shipped tunables. */
  readonly troubleLook?: TroubleLookDef;
  /** Fewer flames and less smoke, for a phone. Default false. */
  readonly lightFires?: boolean;
  /** Less movement (`GameView.setCalm`). Default false. */
  readonly calm?: boolean;
  /** False: no townspeople, only the walkers of the rules (to measure what they cost). */
  readonly townspeople?: boolean;
  /** How people are built, dressed and moved; default: the shipped table. */
  readonly figures?: FiguresDef;
  /** The map's decor layer (static, renderer only), or nothing. */
  readonly decor?: DecorLayer | null;
  /** Render pixels per CSS pixel; the app passes min(devicePixelRatio, cap) (REN-M12). */
  readonly pixelRatio?: number;
  readonly scrollMode?: ScrollMode;
  /** False: no pointer, wheel or key handling (the caller drives the camera). Default true. */
  readonly input?: boolean;
  /**
   * Dev builds: the simulation's state hash. When given, it is taken before and after every
   * `sync` and every frame, and a difference throws (API-X1). Leave it out in release builds.
   */
  readonly stateHash?: (() => number) | null;
  /**
   * The placement check behind the ghost; default `view.canPlaceBuilding`. Returns null when
   * the building may stand there, else the simulation's reason code. The view only shows it.
   */
  readonly canPlace?: (building: string, x: number, y: number, turn?: number) => string | null;
  /**
   * The warning behind an allowed ghost; default `view.placementWarning`. Returns the
   * simulation's warning code when the building may stand there but will not work as it
   * stands (no road beside it), else null. The view only shows it.
   */
  readonly placeWarning?: (building: string, x: number, y: number, turn?: number) => string | null;
}

/** How much work a frame is (`GameView.setQuality`). */
export interface GameViewQuality {
  /** Render pixels per CSS pixel. */
  readonly pixelRatio: number;
  /** Fewer flames and less smoke. */
  readonly lightFires: boolean;
  /** People have their simple bodies below this many pixels a tile; 0 leaves it to the table of figures. */
  readonly simplePeopleBelow: number;
}

/** What became of the graphics context: the browser took it away, or gave it back and the picture is drawn anew. */
export type ContextNews = "lost" | "restored";

/** A camera pose in tile terms. Missing fields keep their value. */
export interface GameCameraPose {
  /** Tile coordinates of the point the camera looks at (fractions allowed). */
  readonly x?: number;
  readonly y?: number;
  /** 0 (far) to 3 (near). */
  readonly zoomStep?: number;
  /** 45, 135, 225 or 315; 315 shows building fronts. */
  readonly headingDeg?: number;
}

export interface GhostRequest {
  /** Building kind id. */
  readonly building: string;
  /** North-west corner of the footprint. */
  readonly x: number;
  readonly y: number;
  /** The heading the player chose, 0 to 3 quarter turns; left out, it looks at the road. An odd one swaps the footprint's sides. */
  readonly turn?: number;
  /** Tiles highlighted beside the ghost: the path the building brings along. */
  readonly path?: readonly AreaPiece[];
}

export type { StagedCaravan } from "./packAnimals.js";
export type { FigureStage, PersonHit, StagedPerson } from "./peopleLayer.js";
export type { SignOnScreen, SignPort } from "./buildingSigns.js";

/** One rectangle of a drag's preview; `allowed` is the simulation's verdict, never the view's. */
export type { AreaPiece, AreaRect } from "./ghost.js";
export type { DemolishThing } from "./demolishOverlay.js";
export type { LayerPlate, LayerRequest } from "./layerSheet.js";
export type { WalkLine } from "./walkLines.js";

/** Live numbers for the dev overlay and the harness. One object, updated in place. */
export interface GameViewStats {
  frame: number;
  drawCalls: number;
  activeMeshes: number;
  triangles: number;
  buildings: number;
  buildingInstances: number;
  buildingSourceMeshes: number;
  roadInstances: number;
  /** How many road instances are ramps, and how many ramps the preview of a road shows. */
  roadRamps: number;
  previewRamps: number;
  roadSourceMeshes: number;
  propInstances: number;
  propSourceMeshes: number;
  /** Walkers of the simulation; the townspeople beside them; all figures drawn, families one by one. */
  walkerInstances: number;
  townspeople: number;
  figures: number;
  /** Height of a standing adult without headwear on the screen, in CSS pixels. */
  figurePixels: number;
  /** Time spent on placing everybody in the last frame. */
  peopleMs: number;
  /** Walkers on a ramp in the last frame; the move of one of them, as tile indices, or -1. */
  walkersOnRamps: number;
  rampWalkerFrom: number;
  rampWalkerTo: number;
  /** Buildings drawn as burning, and buildings under a fire-risk sign. */
  burningBuildings: number;
  /** Flames, sparks and puffs of the last frame, overlays of soot, dust and firelight, and the time placing them took. */
  firePieces: number;
  stainCalls: number;
  troubleMs: number;
  /** Houses with a lit hearth, a cold one, dry jars at the gate, a barred gate. */
  hearthsLit: number;
  hearthsCold: number;
  jarsDry: number;
  housesBarred: number;
  fireSigns: number;
  /** Signs of worn walls and of sick houses, and beds under a cloth beside those. */
  wornSigns: number;
  sickSigns: number;
  sickbeds: number;
  /** Tiles washed by the map's layer that is shown, and plates it hangs over buildings. */
  layerTiles: number;
  layerPlates: number;
  /** Walks of a service building drawn on the roads. */
  /** Lengths of the town's cord at the hall, 0 for none. */
  cordShown: number;
  walkLines: number;
  thinInstanceSetBufferCalls: number;
  /** Sub-rectangle uploads of the ground-state texture, and texels sent, since creation. */
  textureUploads: number;
  texelsUploaded: number;
  /** The water level drawn in the last frame, in height steps. */
  waterLevelSteps: number;
  /** State-hash comparisons made (dev check) and how many failed. */
  hashChecks: number;
  hashFailures: number;
  renderTime: number;
  cpuFrameMs: number;
  renderWidth: number;
  renderHeight: number;
  cameraX: number;
  cameraY: number;
  zoomStep: number;
  pixelsPerUnit: number;
  headingDeg: number;
  /** Whether a placement ghost is shown, and its reason code ("" when it may be placed). */
  ghostShown: boolean;
  ghostReason: string;
  /** The warning code behind an allowed ghost, or "". */
  ghostWarning: string;
  /** Rectangles that carry the reach wash. */
  reachRects: number;
  /** Tiles that carry a placement mark (where the tool in hand may stand). */
  markedTiles: number;
  /** Things highlighted as "this would be cleared". */
  demolishShown: number;
  /** Buildings with a sign of work, and with a sign of why they stand idle. */
  workingSigns: number;
  idleSigns: number;
  /** Signs over buildings drawn in full now; the others are small. */
  fullSigns: number;
  /** Whether a place is ringed now, and whether the terraces are outlined. */
  markShown: boolean;
  levelLines: boolean;
}

export interface GameViewInfo {
  readonly engineVersion: string;
  readonly renderer: string;
  readonly webglVersion: number;
  readonly sceneBuildMs: number;
  readonly mapWidth: number;
  readonly mapHeight: number;
  readonly terrainChunks: number;
  readonly terrainTriangles: number;
  /** Triangles of a body near and far, the largest of all garments. */
  readonly walkerTriangles: number;
  readonly walkerTrianglesFar: number;
  readonly materials: number;
  readonly kitModels: number;
  readonly kitBytes: number;
  /** Table files that were not found or could not be read. */
  readonly missingModels: readonly string[];
  /** Content ids drawn with a fallback (filled as they appear). */
  readonly fallbackBuildings: ReadonlySet<string>;
  readonly fallbackRoads: ReadonlySet<string>;
  readonly fallbackProps: ReadonlySet<string>;
}

export interface GameView {
  readonly info: GameViewInfo;
  readonly stats: GameViewStats;
  /** Resolves when every shader is compiled and one frame has been drawn. */
  readonly ready: Promise<void>;
  /** Call after every `step()` and `applyCommands()` with the events it returned. */
  sync(events: readonly GameViewEvent[]): void;
  /** Rebuilds every mirror from the view: after a load, or when events were lost. */
  resync(): void;
  /** Draws ground, roads and buildings anew after models arrived late (`GameKit.fetchLacking`). */
  modelsArrived(): void;
  /** Draws one frame; `alpha` is how far the frame lies between the last two ticks, 0 to 1. */
  render(alpha: number): void;
  setCamera(pose: GameCameraPose): void;
  /**
   * One zoom step in (-1) or out (1), eased. With a client (viewport) point the ground under
   * it stays under it; without one, the middle of the view stays.
   */
  stepZoom(direction: number, clientX?: number, clientY?: number): void;
  /** Moves the view by CSS pixels: `dx` to the right, `dy` down the screen. */
  panByPixels(dx: number, dy: number): void;
  /** Keeps moving the view (held keys, the edge of the window): each part -1, 0 or 1; `up` 1 moves it up the screen. `pace` multiplies the speed. */
  setPanVelocity(right: number, up: number, pace?: number): void;
  /** The pose now, in the terms `setCamera` takes. */
  cameraPose(): Required<GameCameraPose>;
  /** A quarter turn, eased. */
  stepHeading(direction: number): void;
  /** The tile under a pointer position in client (viewport) pixels, or null off the map. */
  pickTile(clientX: number, clientY: number): { x: number; y: number } | null;
  /** The signs over buildings: what stands under a pointer, and which one is shown before the others. */
  readonly signs: SignPort;
  /** The person drawn under a pointer position in the last frame: a walker before a townsperson. */
  personAt(clientX: number, clientY: number): PersonHit | null;
  /**
   * Where a townsperson (a house's building id and the person's number, as `personAt` gives them)
   * is at `alpha`, in tile coordinates, into `out`: "seen", or "indoors" for a while, or
   * "gone" when the house shows no such person any more. For a camera that follows them.
   */
  residentPlace(house: number, index: number, alpha: number, out: { x: number; y: number }): "seen" | "indoors" | "gone";
  /** The townspeople who are on a plot at the current tick, each with what they do and the model of their tile. For checks of the picture. */
  peopleOnPlots(): readonly { readonly x: number; readonly y: number; readonly doing: string; readonly model: string }[];
  /**
   * Rings a footprint for some seconds: the place a message points at. Null takes the ring
   * away, and a new one replaces the one before.
   */
  markPlace(place: AreaRect | null): void;
  /** Draws the edges of the terraces strongly, while something that needs level ground is in hand. */
  setLevelLines(on: boolean): void;
  /**
   * Marks where the tool in hand may stand: one value per tile (0 none; 1 good, 2 fair,
   * 3 poor; plus 4 when a road must come near first), or null to take the marks away. The
   * values are worked out by the caller from the simulation's own placement check; the view
   * only draws them (in the terrain shader: no geometry, no cost per frame).
   */
  setMarks(marks: ArrayLike<number> | null): void;
  /** The pen of the dancing hippos (D_hippo_pen): picture only, the shell says where it stands. */
  readonly hippos: {
    /** Stands the pen with its north-west corner on a tile, or takes it away with null. */
    put(place: { readonly x: number; readonly y: number } | null): void;
    /** Whether one of the animals is drawn under a pointer position. */
    under(clientX: number, clientY: number): boolean;
    /** They were clicked. */
    cheer(): void;
    readonly doing: "none" | "dozing" | "dancing" | "resting";
  };
  /** Dev page: draws a row of every role and errand at a tile in place of everybody; null ends it. */
  setLineUp(tile: { readonly x: number; readonly y: number } | null): void;
  /** Dev page: people of the caller's choice in place of everybody, or a crowd; null ends it. */
  setFigureStage(stage: FigureStage | null): void;
  /** Dev page: a caravan of the caller's choice beside everybody; null ends it. */
  setCaravan(caravan: StagedCaravan | null): void;
  /** Client (viewport) pixel of the centre of a tile's top. */
  tileToClient(x: number, y: number): { x: number; y: number };
  /**
   * Shows the placement ghost, or hides it with null. Returns the simulation's reason code
   * when the building may not stand there, else null. Re-checked after every `sync`.
   */
  setGhost(ghost: GhostRequest | null): string | null;
  /**
   * Highlights the tiles of a drag (a road, a plot, lots, an area to clear), or takes the
   * highlight away with null. It replaces the ghost and the ghost replaces it. `clearing`
   * names what a demolish would remove: each thing is tinted and outlined as a whole. Every
   * call replaces the things of the call before, and one that is gone is no longer drawn.
   */
  setArea(pieces: readonly AreaPiece[] | null, clearing?: readonly DemolishThing[]): void;
  /**
   * Washes the ground a water source serves (tile rectangles, as the simulation gives them),
   * or takes the wash away with null. It lies under the ghost and the highlights and stays
   * until the next call.
   */
  setReach(rects: readonly AreaRect[] | null): void;
  /**
   * Shows a layer of the map: a wash over tiles and a plate over each building named, or none
   * with null. It stays as it was given until the next call: the caller sends it anew when the
   * town has changed.
   */
  setLayer(layer: LayerRequest | null): void;
  /** Draws the walks of a service building on the roads, newest first, or none with an empty list. They stay until the next call. */
  setWalks(walks: readonly WalkLine[]): void;
  /** A number freezes animation time (ripples, walk cycles) at that value; null follows the clock. */
  setFixedTime(seconds: number | null): void;
  resize(): void;
  /**
   * Draws at this many device pixels for one CSS pixel from now on (the option `pixelRatio`,
   * changed while the view runs). The browser checks draw coarsely while they only wait.
   */
  setPixelRatio(ratio: number): void;
  /** How much work a frame is, from the next frame on. */
  setQuality(quality: GameViewQuality): void;
  /** Less movement: the view jumps to a zoom step or a heading, the water is quiet, fires and smoke change once a day. */
  setCalm(calm: boolean): void;
  /** True while something on the picture moves by itself, also with the town standing: the view, a ring round a place. */
  readonly moving: boolean;
  /** True from the loss of the graphics context until the picture is there again; `render` draws nothing then. */
  readonly contextLost: boolean;
  /** Hears of a lost and a restored graphics context (NFR-REL-02). Returns "stop". */
  onContext(listener: (news: ContextNews) => void): () => void;
  dispose(): void;
}

/** The simulation's word for a footprint that lies on two levels. */
const UNEVEN_REASON = "reject.building.uneven";

function mostCommonHeight(field: GroundField): number {
  const counts = new Uint32Array(256);
  let best = 0;
  for (let t = 0; t < field.width * field.height; t++) {
    const steps = Math.min(255, Math.max(0, field.steps[t] ?? 0));
    counts[steps] = (counts[steps] ?? 0) + 1;
    if ((counts[steps] ?? 0) > (counts[best] ?? 0)) {
      best = steps;
    }
  }
  return best * field.heightStep;
}

export function createGameView(canvas: HTMLCanvasElement, options: GameViewOptions): GameView {
  const { view: sim, content } = options;
  const look: GameLook = GAME_LOOK;
  const kit = options.kit ?? EMPTY_KIT;
  const stateHash = options.stateHash ?? null;
  const canPlace = options.canPlace ?? ((building: string, x: number, y: number, turn?: number): string | null => sim.canPlaceBuilding(building, x, y, turn));
  const placeWarning = options.placeWarning ?? ((building: string, x: number, y: number, turn?: number): string | null => sim.placementWarning(building, x, y, turn));
  const buildStart = performance.now();

  // WebGL2 is the baseline (REN-M2). No stencil, no post-processing (REN-X3).
  const engine = new Engine(canvas, true, { stencil: false, powerPreference: "high-performance", alpha: false }, false);
  const scalingFor = (ratio: number): number => 1 / Math.max(0.25, ratio);
  engine.setHardwareScalingLevel(scalingFor(options.pixelRatio ?? 1));
  const scene = new Scene(engine);
  // No engine picking: tiles are picked through the height field (REN-M8, REN-X2).
  scene.detachControl();
  scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(look.clear[0], look.clear[1], look.clear[2], 1);

  const sun = new DirectionalLight("sun", new Vector3(-look.sunToward[0], -look.sunToward[1], -look.sunToward[2]).normalize(), scene);
  sun.diffuse = new Color3(...look.sunColor);
  sun.specular = Color3.Black();
  const ambient = new HemisphericLight("ambient", new Vector3(0, 1, 0), scene);
  ambient.diffuse = new Color3(...look.skyColor);
  ambient.groundColor = new Color3(...look.groundColor);
  ambient.specular = Color3.Black();

  const makeLit = (name: string): StandardMaterial => {
    const material = new StandardMaterial(name, scene);
    material.diffuseColor = Color3.White();
    material.specularColor = Color3.Black();
    material.maxSimultaneousLights = 2;
    return material;
  };
  const paletteMaterial = makeLit("palette-lit");
  const walkerMaterial = makeLit("walker");

  // The ground is static in M1: heights and terrain kinds are copied once (API-M3).
  const grid = sim.grid;
  const tiles = grid.width * grid.height;
  const steps = new Uint8Array(tiles);
  const terrainKinds = new Uint8Array(tiles);
  let maxSteps = 0;
  for (let t = 0; t < tiles; t++) {
    steps[t] = grid.layers.height[t] ?? 0;
    terrainKinds[t] = grid.layers.terrain[t] ?? 0;
    maxSteps = Math.max(maxSteps, steps[t] ?? 0);
  }
  const field: GroundField = { width: grid.width, height: grid.height, heightStep: HEIGHT_STEP_UNITS, steps };

  const decks = createDecks(field, content);
  const groundState = new GroundState(scene, engine, grid.width, grid.height, steps);
  const curve = createGroundCurve(field, terrainKinds);
  const terrain = createTerrain(scene, field, terrainKinds, groundState, look, {
    kindColors: content.terrain.map((kind) => look.terrain[kind.id] ?? look.fallbackTerrain),
    oddStepShade: 0.95,
    riserShade: 0.8,
    skirtDepth: 1.5,
    maxSteps,
  }, curve);
  const signsTuning = options.viewSigns ?? loadViewSigns();
  const water = createWater(scene, field, groundState, look, curve);
  // What is built stands on square tiles: the ground's edges give way to it, and come back.
  // The hippo pen is no building of the town, but its fence stands on square tiles as well.
  let penTiles: HippoPen["tiles"] = null;
  const underPen = (tile: number): boolean => {
    if (penTiles === null) return false;
    const x = tile % grid.width;
    const y = Math.floor(tile / grid.width);
    return x >= penTiles.x0 && x <= penTiles.x1 && y >= penTiles.y0 && y <= penTiles.y1;
  };
  const isBuilt = (tile: number): boolean => (sim.grid.layers.road[tile] ?? 0) !== 0 || (sim.grid.layers.occupant[tile] ?? -1) >= 0 || underPen(tile);
  const settleGround = (x0: number, y0: number, x1: number, y1: number): void => {
    if (!curve.pin(isBuilt, x0, y0, x1, y1)) return;
    terrain.reshape(x0, y0, x1, y1);
    water.reshape();
  };
  settleGround(0, 0, grid.width - 1, grid.height - 1);
  const buildings = new BuildingLayer(scene, paletteMaterial, kit, content, field, sim, look.fallbackBox, signsTuning.storeLevels, signsTuning.sheafUnits);
  const workSigns = new WorkSigns(scene, paletteMaterial, kit, content, field, sim, signsTuning);
  const buildingSigns = new BuildingSigns(scene, content, field, sim, signsTuning, buildings);
  const troubles = new TroubleLayer(scene, paletteMaterial, kit, look, content, field, sim, buildings, {
    look: options.troubleLook ?? loadTroubleLook(), light: options.lightFires ?? false, still: options.calm ?? false,
  });
  buildings.standsClosed = troubles.standsClosed;
  const layerSheet = new LayerSheet(scene, field, loadOverview(), (id) => buildings.heightOf(id));
  const walkLines = new WalkLines(scene, decks.field, loadOverview(), () => sim.grid.layers);
  const placeMark = new PlaceMark(scene, field, signsTuning);
  const roads = new RoadLayer(scene, paletteMaterial, kit, content, decks.field, () => sim.grid.layers.road);
  const props = options.decor ? new PropLayer(scene, paletteMaterial, kit, field, sim, options.decor, look.propStandIn) : null;
  const saplings = new SaplingLayer(scene, paletteMaterial, field, sim, content);
  const hippos = new HippoPen(scene, paletteMaterial, field, loadFun().hippoPen);
  const cord = new CordLayer(scene, paletteMaterial, field, sim, content);
  const boats = new BoatLayer(scene, paletteMaterial, kit, field, sim, content);
  const people = new PeopleLayer(scene, walkerMaterial, kit, decks.field, sim, content, options.streetLife ?? loadStreetLife(), options.figures);
  people.posts = workSigns.posts;
  people.streetShown = options.townspeople ?? true;
  // entry marker: the waymark and ring of the tile where families walk in.
  const entryMarker = sim.entryTile < 0 ? null : new EntryMarker(scene, paletteMaterial, kit, field, { x: sim.entryTile % grid.width, y: Math.floor(sim.entryTile / grid.width) });
  const ghost = new Ghost(scene, field, groundState, look);
  const area = new AreaPreview(groundState, field);
  // The preview does not name a road kind: until kinds have ramps of their own, one kind's serve all.
  const rampGhost = new RampGhost(scene, decks.field, look, (whole, levels) => rampGeometry(kit, FALLBACK_ROAD, whole, levels, HEIGHT_STEP_UNITS));
  const plannedRoad = new Uint8Array(tiles);
  const demolish = new DemolishOverlay(scene, decks.field, look, buildings, roads);
  const showArea = (pieces: readonly AreaPiece[], clearing: readonly DemolishThing[] = []): void => {
    area.show(pieces, clearing);
    demolish.show(clearing);
    const roadTiles = roadTilesOf(pieces);
    const ramps = roadTiles.length === 0 ? [] : plannedRamps(sim.grid.layers.road, decks.planned(sim.grid.layers.terrain, roadTiles), roadTiles, plannedRoad);
    stats.previewRamps = rampGhost.show(ramps, (ramp) => roadTiles[ramp.tile]?.allowed ?? false);
  };

  const camera = new GameCamera(scene, field.width, field.height);
  camera.groundHeight = mostCommonHeight(field);
  let calm = options.calm ?? false;
  camera.eased = !calm;
  placeMark.still = calm;
  hippos.calm = calm;
  const input = options.input === false ? null : new CameraInput(camera, canvas, options.scrollMode ?? "zoom");
  const instrumentation = new SceneInstrumentation(scene);

  const stats: GameViewStats = {
    frame: 0,
    drawCalls: 0,
    activeMeshes: 0,
    triangles: 0,
    buildings: 0,
    buildingInstances: 0,
    buildingSourceMeshes: 0,
    roadInstances: 0,
    roadRamps: 0,
    previewRamps: 0,
    roadSourceMeshes: 0,
    propInstances: 0,
    propSourceMeshes: 0,
    walkerInstances: 0,
    townspeople: 0,
    figures: 0,
    figurePixels: 0,
    peopleMs: 0,
    walkersOnRamps: 0,
    rampWalkerFrom: -1,
    rampWalkerTo: -1,
    burningBuildings: 0,
    firePieces: 0,
    stainCalls: 0,
    troubleMs: 0,
    hearthsLit: 0,
    hearthsCold: 0,
    jarsDry: 0,
    housesBarred: 0,
    fireSigns: 0,
    wornSigns: 0,
    sickSigns: 0,
    sickbeds: 0,
    layerTiles: 0,
    layerPlates: 0,
    cordShown: 0,
    walkLines: 0,
    thinInstanceSetBufferCalls: 0,
    textureUploads: 0,
    texelsUploaded: 0,
    waterLevelSteps: 0,
    hashChecks: 0,
    hashFailures: 0,
    renderTime: 0,
    cpuFrameMs: 0,
    renderWidth: 0,
    renderHeight: 0,
    cameraX: 0,
    cameraY: 0,
    zoomStep: camera.zoomStep,
    pixelsPerUnit: 0,
    headingDeg: camera.pose.headingDeg,
    ghostShown: false,
    ghostReason: "",
    ghostWarning: "",
    reachRects: 0,
    markedTiles: 0,
    demolishShown: 0,
    workingSigns: 0,
    idleSigns: 0,
    fullSigns: 0,
    markShown: false,
    levelLines: false,
  };

  // Mirrors of the few numbers that are read per tick.
  let lastTick = sim.tick;
  let lastDay = -1;
  let previousLevelFp = sim.flood.levelFp;
  let currentLevelFp = previousLevelFp;
  const ticksPerDay = Math.max(1, content.calendar.ticksPerDay);

  /** Held pan keys, as directions on the screen. */
  let panRight = 0;
  let panUp = 0;
  let panPace = 1;

  let ghostRequest: GhostRequest | null = null;
  let ghostReason: string | null = null;
  let fixedTime: number | null = null;
  let renderTime = 0;
  // The water has a clock of its own, which the calm picture slows without a jump.
  let waterTime = 0;
  let waterSeen = 0;
  let contextLost = false;
  const contextListeners = new Set<(news: ContextNews) => void>();
  let lastFrameStart = performance.now();
  let disposed = false;
  const ray: PointerRay = { ox: 0, oy: 0, oz: 0, dx: 0, dy: -1, dz: 0 };
  const hit: TileHit = { x: 0, y: 0 };
  const projected = new Vector3();

  // World to client pixels, for pointing at people. The matrix is set up once per question.
  const toScreen = new Matrix();
  let bounds = { left: 0, top: 0, width: 1, height: 1 };
  const startProjecting = (): void => {
    camera.camera.getViewMatrix(true).multiplyToRef(camera.camera.getProjectionMatrix(true), toScreen);
    bounds = canvas.getBoundingClientRect();
  };
  const project: Projector = (x, y, z, out) => {
    projected.copyFromFloats(x, y, z);
    Vector3.TransformCoordinatesToRef(projected, toScreen, projected);
    out[0] = bounds.left + ((projected.x + 1) / 2) * bounds.width;
    out[1] = bounds.top + ((1 - projected.y) / 2) * bounds.height;
  };
  /** A standing length covers the sine of the view's tilt from the vertical. */
  const figurePixels = (pixelsPerTile: number): number => people.adultHeight * pixelsPerTile * Math.sin((CAMERA_TILT_DEG * Math.PI) / 180);

  const checkHash = (before: number, where: string): void => {
    if (stateHash === null) {
      return;
    }
    stats.hashChecks++;
    if (stateHash() !== before) {
      stats.hashFailures++;
      throw new Error(`The game view changed simulation state during ${where} (API-X1).`);
    }
  };

  const syncGroundLayers = (flood: boolean, fertility: boolean): void => {
    if (flood) groundState.syncLayer(CHANNEL_FLOOD, sim.grid.layers.flood, FLOOD_DEPTH_MAX);
    if (fertility) groundState.syncLayer(CHANNEL_FERTILITY, sim.grid.layers.fertility, 255);
  };

  const showGhost = (): void => {
    if (ghostRequest === null) {
      ghost.hide();
      ghostReason = null;
      stats.ghostShown = false;
      stats.ghostReason = "";
      stats.ghostWarning = "";
      return;
    }
    const { building, x, y, turn } = ghostRequest;
    ghostReason = canPlace(building, x, y, turn);
    const warning = ghostReason === null ? placeWarning(building, x, y, turn) : null;
    stats.ghostReason = ghostReason ?? "";
    stats.ghostWarning = warning ?? "";
    stats.ghostShown = true;
    const kind = content.buildings.find((entry) => entry.id === building);
    if (!kind) {
      ghost.hide();
      return;
    }
    // The same swap as the simulation's own.
    const [w, h] = modelSide(turn ?? 0, kind.w, kind.h);
    ghost.show(buildings.ghostGeometry(kind.id, kind.w, kind.h), x, y, w, h, buildings.facing(x, y, w, h, turn ?? null), ghostReason === UNEVEN_REASON ? "uneven" : ghostReason !== null ? "blocked" : warning !== null ? "warned" : "ok");
  };

  const flushLayers = (): void => {
    buildings.flush();
    roads.flush();
    props?.flush();
  };

  const resyncAll = (): void => {
    troubles.forgetAll();
    people.street.markDirty();
    people.reset();
    lastTick = sim.tick;
    lastDay = Math.floor(sim.tick / ticksPerDay);
    previousLevelFp = sim.flood.levelFp;
    currentLevelFp = previousLevelFp;
    syncGroundLayers(true, true);
    decks.refresh(sim.grid.layers.road);
    settleGround(0, 0, grid.width - 1, grid.height - 1);
    roads.resync();
    buildings.resync();
    props?.resync();
    saplings.refresh();
    cord.refresh();
    stats.cordShown = cord.shown;
    flushLayers();
    demolish.refresh();
    troubles.refresh(true);
    workSigns.refresh();
    buildingSigns.refresh();
    if (ghostRequest !== null) showGhost();
  };

  const handleEvent = (event: GameViewEvent): void => {
    // Fields are read by name, so events that gain fields, and new kinds, do no harm.
    const fields = event as unknown as Readonly<Record<string, unknown>>;
    const int = (name: string): number => (typeof fields[name] === "number" ? (fields[name] as number) : -1);
    switch (event.kind) {
      case "roadsChanged": {
        // A neighbour's piece changes with the tile, hence one tile more on every side.
        decks.refresh(sim.grid.layers.road);
        settleGround(int("x0"), int("y0"), int("x1"), int("y1"));
        roads.refreshRect(int("x0") - 1, int("y0") - 1, int("x1") + 1, int("y1") + 1);
        buildings.refreshRect(int("x0"), int("y0"), int("x1"), int("y1"));
        props?.refreshRect(int("x0"), int("y0"), int("x1"), int("y1"));
        buildings.refreshPlots();
        break;
      }
      case "buildingAdded":
      case "buildingRemoved": {
        const id = int("id");
        if (event.kind === "buildingAdded") buildings.add(id);
        const size = buildings.sizeOf(id);
        if (event.kind === "buildingRemoved") buildings.remove(id);
        if (size) settleGround(int("x"), int("y"), int("x") + size.w - 1, int("y") + size.h - 1);
        if (size) props?.refreshRect(int("x"), int("y"), int("x") + size.w - 1, int("y") + size.h - 1);
        break;
      }
      case "floodChanged":
        syncGroundLayers(true, false);
        break;
      case "houseTierChanged":
      case "houseAbandoned":
      case "plotChanged":
      case "plotHarvested":
        buildings.refresh(int("id"));
        break;
      case "youngSettled":
        people.pairMoves(int("from"), int("to"));
        break;
      default:
        // An event the view does not know yet that names a building: re-read that one building.
        if (event.kind.startsWith("building") && int("id") >= 0) buildings.refresh(int("id"));
        break;
    }
  };

  // The engine makes its buffers, textures and shaders again from what it kept in memory. What
  // the view writes piece by piece is sent whole after that, from the simulation's state.
  engine.onContextLostObservable.add(() => {
    contextLost = true;
    for (const listener of [...contextListeners]) listener("lost");
  });
  engine.onContextRestoredObservable.add(() => {
    contextLost = false;
    groundState.uploadAll();
    view.resync();
    for (const listener of [...contextListeners]) listener("restored");
  });

  const updateStats = (frameStart: number): void => {
    stats.cpuFrameMs = performance.now() - frameStart;
    stats.frame++;
    stats.drawCalls = instrumentation.drawCallsCounter.current;
    stats.activeMeshes = scene.getActiveMeshes().length;
    stats.triangles = Math.round(scene.getActiveIndices() / 3);
    stats.buildings = buildings.buildingCount;
    stats.buildingInstances = buildings.instanceCount;
    stats.buildingSourceMeshes = buildings.sourceMeshesInUse;
    stats.roadInstances = roads.instanceCount;
    stats.roadRamps = roads.rampCount;
    stats.roadSourceMeshes = roads.sourceMeshesInUse;
    stats.propInstances = props?.instanceCount ?? 0;
    stats.propSourceMeshes = props?.sourceMeshesInUse ?? 0;
    stats.walkerInstances = people.walkerCount;
    stats.townspeople = people.townspeople;
    stats.figures = people.figures + people.pack.count;
    stats.walkersOnRamps = people.rampWalkers.count;
    stats.rampWalkerFrom = people.rampWalkers.from;
    stats.rampWalkerTo = people.rampWalkers.to;
    stats.burningBuildings = troubles.burning;
    stats.firePieces = troubles.pieceCount;
    stats.stainCalls = troubles.stainCalls;
    stats.troubleMs = troubles.ms;
    stats.hearthsLit = troubles.shown("hearthLit");
    stats.hearthsCold = troubles.shown("hearthCold");
    stats.jarsDry = troubles.shown("jarsDry");
    stats.housesBarred = troubles.shown("barred");
    stats.fireSigns = buildingSigns.count("fireRisk");
    stats.wornSigns = buildingSigns.count("worn");
    stats.sickSigns = buildingSigns.count("sick");
    stats.sickbeds = troubles.shown("bed");
    stats.thinInstanceSetBufferCalls = thinInstanceSetBufferCalls();
    stats.textureUploads = groundState.uploads;
    stats.texelsUploaded = groundState.texelsUploaded;
    stats.demolishShown = demolish.shown;
    stats.workingSigns = workSigns.working;
    stats.idleSigns = buildingSigns.count("noHands") + buildingSigns.count("noRoad") + buildingSigns.count("noGoods");
    stats.fullSigns = buildingSigns.full;
    stats.markShown = placeMark.shown;
    stats.renderTime = renderTime;
    stats.renderWidth = engine.getRenderWidth();
    stats.renderHeight = engine.getRenderHeight();
    stats.cameraX = camera.pose.x - 0.5;
    stats.cameraY = field.height - camera.pose.z - 0.5;
    stats.zoomStep = camera.zoomStep;
    stats.pixelsPerUnit = canvas.clientHeight / (2 * camera.pose.zoom);
    stats.headingDeg = camera.pose.headingDeg;
  };

  const resize = (): void => {
    engine.resize();
    camera.setViewSize(canvas.clientWidth, canvas.clientHeight);
  };
  resyncAll();
  resize();
  const info: GameViewInfo = {
    engineVersion: Engine.Version,
    renderer: engine.extractDriverInfo(),
    webglVersion: engine.webGLVersion,
    sceneBuildMs: performance.now() - buildStart,
    mapWidth: field.width,
    mapHeight: field.height,
    terrainChunks: terrain.chunks.length,
    terrainTriangles: terrain.triangles,
    walkerTriangles: people.triangles.full,
    walkerTrianglesFar: people.triangles.simple,
    materials: scene.materials.length,
    kitModels: kit.models.size,
    kitBytes: kit.bytes,
    get missingModels() { return [...kit.missing, ...kit.problems]; },
    fallbackBuildings: buildings.fallbackKinds,
    fallbackRoads: roads.fallbackKinds,
    fallbackProps: props?.fallbackKinds ?? new Set<string>(),
  };

  const view: GameView = {
    info,
    stats,
    ready: Promise.resolve(),
    sync(events: readonly GameViewEvent[]): void {
      const before = stateHash === null ? 0 : stateHash();
      people.street.markDirty();
      troubles.note(events);
      for (const event of events) {
        handleEvent(event);
      }
      const tick = sim.tick;
      let redraw = events.length > 0;
      let marksChanged = events.some((event) => event.kind.startsWith("fire") || event.kind.startsWith("building") || event.kind === "wearMarked" || event.kind === "houseSick" || event.kind === "houseWell");
      if (tick !== lastTick) {
        lastTick = tick;
        previousLevelFp = currentLevelFp;
        currentLevelFp = sim.flood.levelFp;
        const day = Math.floor(tick / ticksPerDay);
        if (day !== lastDay) {
          // Fertility changes by the day and has no event of its own.
          lastDay = day;
          syncGroundLayers(false, true);
          marksChanged = true;
          // So does the stock of a store, and a crop's look by the month and at the harvest by the day.
          buildings.refreshAll();
          redraw = true;
        }
      }
      if (events.some((event) => event.kind === "guestsAnswered" || event.kind.startsWith("building"))) saplings.refresh();
      if (events.some((event) => event.kind === "familiesYear" || event.kind.startsWith("building"))) {
        cord.refresh();
        stats.cordShown = cord.shown;
      }
      const lotsChanged = buildings.refreshLots();
      if (lotsChanged) redraw = true;
      if (redraw) {
        flushLayers();
        demolish.refresh();
        if (ghostRequest !== null) showGhost();
      }
      if (marksChanged || lotsChanged || events.some((event) => event.kind.startsWith("house"))) troubles.refresh(false);
      if (marksChanged || lotsChanged || events.some((event) => event.kind === "roadsChanged" || event.kind.startsWith("visitors") || event.kind.startsWith("guests"))) {
        workSigns.refresh();
        buildingSigns.refresh();
      }
      checkHash(before, "sync");
    },
    resync(): void {
      const before = stateHash === null ? 0 : stateHash();
      resyncAll();
      checkHash(before, "resync");
    },
    modelsArrived(): void {
      buildings.fallbackKinds.clear();
      roads.fallbackKinds.clear();
      props?.fallbackKinds.clear();
      resyncAll();
    },
    render(alpha: number): void {
      if (disposed || contextLost) {
        return;
      }
      const now = performance.now();
      // Long gaps (tab in the background) do not jump the animation.
      const dt = Math.min(now - lastFrameStart, 100) / 1000;
      lastFrameStart = now;
      if (fixedTime === null) {
        renderTime += dt;
      }
      input?.update(dt);
      if (panRight !== 0 || panUp !== 0) {
        const step = (PAN_KEYS_PIXELS_PER_SECOND * panPace * dt * camera.unitsPerPixel(canvas.clientHeight)) / Math.hypot(panRight, panUp);
        camera.panScreen(panRight * step, panUp * step);
      }
      camera.update(dt);
      demolish.fitZoom(ZOOM_STEPS_PIXELS_PER_UNIT[camera.zoomStep] ?? 1);
      const before = stateHash === null ? 0 : stateHash();
      const share = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
      const levelSteps = (previousLevelFp + (currentLevelFp - previousLevelFp) * share) / LEVEL_FP_ONE;
      stats.waterLevelSteps = levelSteps;
      waterTime += (renderTime - waterSeen) * (calm ? CALM_WATER : 1);
      waterSeen = renderTime;
      water.update(levelSteps, sim.flood.lowWaterLevel, waterTime);
      const pixelsPerTile = canvas.clientHeight / (2 * camera.pose.zoom);
      const peopleStart = performance.now();
      people.update(share, pixelsPerTile);
      boats.update(share, levelSteps);
      stats.peopleMs = performance.now() - peopleStart;
      stats.figurePixels = figurePixels(pixelsPerTile);
      troubles.update(share, pixelsPerTile);
      workSigns.update(renderTime);
      buildingSigns.update(pixelsPerTile, camera.pose.headingDeg);
      placeMark.update(dt);
      hippos.update(dt, renderTime, camera.camera.position.x, camera.camera.position.z);
      entryMarker?.update(canvas.clientHeight / (2 * camera.pose.zoom), camera.pose.headingDeg); // entry marker
      scene.render();
      checkHash(before, "a frame");
      updateStats(now);
    },
    setCamera(pose: GameCameraPose): void {
      camera.jump(
        pose.x === undefined ? undefined : worldX(pose.x),
        pose.y === undefined ? undefined : worldZ(field, pose.y),
        pose.zoomStep,
        pose.headingDeg,
      );
    },
    stepZoom(direction: number, clientX?: number, clientY?: number): void {
      if (clientX === undefined || clientY === undefined) {
        camera.stepZoom(direction);
        return;
      }
      const bounds = canvas.getBoundingClientRect();
      camera.stepZoom(direction, clientX - bounds.left - bounds.width / 2, bounds.top + bounds.height / 2 - clientY);
    },
    panByPixels(dx: number, dy: number): void {
      const units = camera.unitsPerPixel(canvas.clientHeight);
      camera.panScreen(dx * units, -dy * units);
    },
    setPanVelocity(right: number, up: number, pace = 1): void {
      panRight = Math.sign(right);
      panUp = Math.sign(up);
      panPace = Math.max(0, pace);
    },
    cameraPose(): Required<GameCameraPose> {
      return { x: camera.pose.x - 0.5, y: field.height - camera.pose.z - 0.5, zoomStep: camera.zoomStep, headingDeg: camera.pose.headingDeg };
    },
    stepHeading(direction: number): void {
      camera.stepHeading(direction);
    },
    pickTile(clientX: number, clientY: number): { x: number; y: number } | null {
      const bounds = canvas.getBoundingClientRect();
      camera.pointerRay(clientX - bounds.left, clientY - bounds.top, ray);
      return pickTile(field, ray.ox, ray.oy, ray.oz, ray.dx, ray.dy, ray.dz, hit) ? { x: hit.x, y: hit.y } : null;
    },
    signs: signPort(buildingSigns, startProjecting, project, (clientX, clientY) => {
      const bounds = canvas.getBoundingClientRect();
      camera.pointerRay(clientX - bounds.left, clientY - bounds.top, ray);
      return ray;
    }),
    personAt: (clientX, clientY) => {
      startProjecting();
      const person = people.personAt(clientX, clientY, project);
      if (person !== null) return person;
      const boat = boats.boatAt(clientX, clientY, project);
      return boat < 0 ? null : { kind: "walker", id: boat };
    },
    residentPlace: (house, index, alpha, out) => people.residentPlace(house, index, alpha, out),
    peopleOnPlots() {
      const found: { x: number; y: number; doing: string; model: string }[] = [];
      people.street.each(sim.tick, emptyPerson(), ({ x, y, doing }) => {
        const model = buildings.tileModel(Math.floor(x), Math.floor(y));
        if (model !== null) found.push({ x, y, doing: STREET_DOINGS[doing] ?? "", model });
        return true;
      });
      return found;
    },
    markPlace(place): void {
      placeMark.show(place, canvas.clientHeight / (2 * camera.pose.zoom));
      stats.markShown = placeMark.shown;
    },
    setLevelLines(on: boolean): void {
      terrain.material.setFloat("levelLines", on ? 1 : 0);
      stats.levelLines = on;
    },
    hippos: {
      put(place) {
        const before = penTiles;
        hippos.put(place);
        penTiles = hippos.tiles;
        for (const ground of [before, penTiles]) if (ground !== null) settleGround(ground.x0, ground.y0, ground.x1, ground.y1);
        props?.keepClear(penTiles);
      },
      under(clientX, clientY) {
        if (!hippos.shown) return false;
        startProjecting();
        return hippos.under(clientX, clientY, project);
      },
      cheer: () => hippos.cheer(),
      get doing() {
        return hippos.doing;
      },
    },
    setLineUp(tile): void {
      people.lineUp = tile;
    },
    setFigureStage(stage): void {
      people.stage = stage;
    },
    setCaravan(caravan): void {
      people.caravan = caravan;
    },
    tileToClient(x: number, y: number): { x: number; y: number } {
      // Through the engine's own matrices, so that tests can hold the pointer ray against them.
      const bounds = canvas.getBoundingClientRect();
      const top = (field.steps[Math.floor(y) * field.width + Math.floor(x)] ?? 0) * field.heightStep;
      projected.copyFromFloats(worldX(x), top, worldZ(field, y));
      const matrix = camera.camera.getViewMatrix(true).multiply(camera.camera.getProjectionMatrix(true));
      Vector3.TransformCoordinatesToRef(projected, matrix, projected);
      return { x: bounds.left + ((projected.x + 1) / 2) * bounds.width, y: bounds.top + ((1 - projected.y) / 2) * bounds.height };
    },
    setGhost(request: GhostRequest | null): string | null {
      if (request !== null) showArea(request.path ?? []);
      ghostRequest = request === null ? null : { building: request.building, x: request.x | 0, y: request.y | 0, ...(request.turn === undefined ? {} : { turn: request.turn & 3 }) };
      showGhost();
      return ghostReason;
    },
    setArea(pieces: readonly AreaPiece[] | null, clearing: readonly DemolishThing[] = []): void {
      if (pieces !== null && ghostRequest !== null) {
        ghostRequest = null;
        showGhost();
      }
      showArea(pieces ?? [], clearing);
    },
    setReach(rects: readonly AreaRect[] | null): void {
      groundState.setWash(rects ?? []);
      stats.reachRects = rects?.length ?? 0;
    },
    setMarks(marks: ArrayLike<number> | null): void {
      stats.markedTiles = groundState.setMarks(marks);
    },
    setLayer(layer: LayerRequest | null): void {
      layerSheet.show(layer);
      stats.layerTiles = layerSheet.tiles;
      stats.layerPlates = layerSheet.plates;
    },
    setWalks(walks: readonly WalkLine[]): void {
      walkLines.show(walks);
      stats.walkLines = walkLines.walks;
    },
    setFixedTime(seconds: number | null): void {
      fixedTime = seconds;
      if (seconds !== null) {
        renderTime = seconds;
      }
    },
    resize,
    setPixelRatio(ratio: number): void {
      engine.setHardwareScalingLevel(scalingFor(ratio));
      resize();
    },
    setQuality(quality: GameViewQuality): void {
      troubles.setForm(quality.lightFires, calm);
      people.simpleBelow = quality.simplePeopleBelow;
      view.setPixelRatio(quality.pixelRatio);
    },
    setCalm(on: boolean): void {
      calm = on;
      camera.eased = !on;
      placeMark.still = on;
      hippos.calm = on;
      troubles.setForm(troubles.light, on);
    },
    get moving() {
      return camera.moving || panRight !== 0 || panUp !== 0 || placeMark.shown || hippos.doing === "dancing" || hippos.doing === "resting";
    },
    get contextLost() {
      return contextLost;
    },
    onContext(listener): () => void {
      contextListeners.add(listener);
      return () => void contextListeners.delete(listener);
    },
    dispose(): void {
      disposed = true;
      input?.dispose();
      scene.dispose();
      engine.dispose();
    },
  };

  (view as { ready: Promise<void> }).ready = scene.whenReadyAsync(true).then(() => {
    if (!disposed) {
      view.render(0);
    }
  });
  return view;
}

export { ZOOM_STEPS_PIXELS_PER_UNIT };
