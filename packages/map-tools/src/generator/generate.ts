// The map generator (M1-09; MAP-M3, MAP-X1, MAP-X3). Eight stages run in a fixed order.
// Each is a pure function of the state before it, the parameters and its own random
// sub-stream, which is seeded from the map seed and the stage's name. Only whole-number
// and table arithmetic is used, so the same seed and parameters give the same map, byte
// for byte, on any machine.
//
// Maps come from this code and a seed, never from another game's maps. The generator is a
// development tool: campaign maps are generated, curated and frozen, not made at run time.
import { hashBytes } from "@rc/save";
import type { JsonValue } from "@rc/save";
import { DECOR_IDS, TERRAIN_IDS } from "../model";
import type { MapData } from "../model";
import type { GeneratorParams } from "../params";
import { stageRng } from "../rng";
import { makeFrame } from "./frame";
import type { GenState, Stage } from "./state";
import { stageDecor, stageFertility, stageResources, stageSites } from "./stages-content";
import { stageFloodplain, stageHeight, stageRiver, stageTerrain } from "./stages-ground";

/** Raised whenever a change makes the same seed and parameters give a different map. */
export const GENERATOR_VERSION = 1;

const STAGES: readonly { readonly name: string; readonly run: Stage }[] = [
  { name: "height", run: stageHeight },
  { name: "river", run: stageRiver },
  { name: "floodplain", run: stageFloodplain },
  { name: "terrain", run: stageTerrain },
  { name: "fertility", run: stageFertility },
  { name: "resources", run: stageResources },
  { name: "sites", run: stageSites },
  { name: "decor", run: stageDecor },
];

/** Names of the stages in the order they run. Each name also seeds that stage's random stream. */
export const GENERATOR_STAGE_NAMES: readonly string[] = STAGES.map((stage) => stage.name);

export interface GenerateOptions {
  readonly id: string;
  readonly nameKey: string;
  readonly seed: number;
  readonly params: GeneratorParams;
}

export interface GeneratedMap {
  readonly map: MapData;
  /** Hash of the layers after each stage, for finding the stage where two runs part. */
  readonly stageHashes: readonly { readonly stage: string; readonly hash: string }[];
}

function layersHash(state: GenState): string {
  let h = 0;
  for (const layer of [state.height, state.terrain, state.fertility, state.resource, state.decor]) {
    if (layer !== null) h = (Math.imul(h, 0x01000193) ^ hashBytes(layer)) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function generateMap(options: GenerateOptions): GeneratedMap {
  const { params } = options;
  const seed = options.seed >>> 0;
  const { width, height } = params.size;
  const tiles = width * height;
  const frame = makeFrame(width, height, params.river.side);
  let state: GenState = {
    frame,
    relief: new Uint8Array(tiles),
    height: new Uint8Array(tiles),
    terrain: new Uint8Array(tiles),
    fertility: new Uint8Array(tiles),
    resource: new Uint8Array(tiles),
    decor: null,
    riverMin: new Int16Array(frame.along),
    riverMax: new Int16Array(frame.along),
    controlPoints: [],
    riverDistance: new Uint16Array(tiles),
    wetDistance: new Uint16Array(tiles),
    resourceIds: [],
    monument: null,
    entry: { x: 0, y: 0 },
    exit: { x: 0, y: 0 },
    corridor: new Uint8Array(tiles),
  };
  const stageHashes: { stage: string; hash: string }[] = [];
  for (const stage of STAGES) {
    state = stage.run(state, params, stageRng(seed, stage.name));
    stageHashes.push({ stage: stage.name, hash: layersHash(state) });
  }
  const map: MapData = {
    id: options.id,
    nameKey: options.nameKey,
    width,
    height,
    seed,
    // A plain copy: the map must not change when the caller's parameter object does.
    generator: { version: GENERATOR_VERSION, params: JSON.parse(JSON.stringify(params)) as JsonValue },
    terrainIds: [...TERRAIN_IDS],
    resourceIds: state.resourceIds,
    decorIds: state.decor === null ? [] : [...DECOR_IDS],
    water: { lowWaterLevel: params.lowWaterLevel, floodSteps: [...params.floodSteps] },
    entry: state.entry,
    exit: state.exit,
    monument: state.monument,
    river: { side: params.river.side, controlPoints: state.controlPoints },
    layers: { height: state.height, terrain: state.terrain, fertility: state.fertility, resource: state.resource, decor: state.decor },
  };
  return { map, stageHashes };
}
