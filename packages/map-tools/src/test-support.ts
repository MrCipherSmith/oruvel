// Shared by the tests of this package: a small map written by hand (no generator), a small
// parameter set, and a reader for the mission documents under `data/missions/`.
import { readFileSync } from "node:fs";
import { TERRAIN, TERRAIN_IDS } from "./model";
import type { MapData } from "./model";
import { parseMissionMapSpec } from "./params";
import type { GeneratorParams, MissionMapSpec, ValidationRules } from "./params";

export const HAND_SIDE = 32;

/**
 * A 32x32 map laid out in columns, west to east: two of rock, four of river, ten of
 * floodplain (two per height band), one of low bank, fifteen of dry land. Clay lies on six
 * land tiles, a 4x3 monument rectangle is kept free, entry and exit are on the north and
 * south edges.
 */
export function handMap(): MapData {
  const side = HAND_SIDE;
  const height = new Uint8Array(side * side);
  const terrain = new Uint8Array(side * side);
  const fertility = new Uint8Array(side * side);
  const resource = new Uint8Array(side * side);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = y * side + x;
      if (x < 2) {
        terrain[i] = TERRAIN.rock;
        height[i] = 10;
      } else if (x < 6) {
        terrain[i] = TERRAIN.river;
        height[i] = x === 2 || x === 5 ? 3 : 2;
      } else if (x < 16) {
        terrain[i] = TERRAIN.floodplain;
        height[i] = 4 + ((x - 6) >> 1);
        fertility[i] = 200;
      } else {
        terrain[i] = TERRAIN.land;
        height[i] = x === 16 ? 9 : 10;
      }
      if (x >= 20 && x <= 22 && y >= 10 && y <= 11) resource[i] = 1;
    }
  }
  return {
    id: "hand",
    nameKey: "map.hand.name",
    width: side,
    height: side,
    seed: 0,
    generator: null,
    terrainIds: [...TERRAIN_IDS],
    resourceIds: ["clay"],
    decorIds: [],
    water: { lowWaterLevel: 3, floodSteps: [2, 3, 4, 5, 6] },
    entry: { x: 24, y: 0 },
    exit: { x: 24, y: side - 1 },
    monument: { x: 20, y: 20, w: 4, h: 3 },
    river: { side: "west", controlPoints: [{ x: 4, y: -8 }, { x: 4, y: 40 }] },
    layers: { height, terrain, fertility, resource, decor: null },
  };
}

/** Rules the hand-written map passes with room to spare on no rule. */
export const HAND_RULES: ValidationRules = {
  size: [32, 160],
  minBuildableRegion: 400,
  floodplainTiles: [280, 340],
  minBandTiles: 40,
  requiredResources: [{ id: "clay", minTiles: 6 }],
  monument: { w: 4, h: 3 },
  pocketSize: 3,
  maxPockets: 1,
};

/** A copy of a map whose layers can be changed without touching the original. */
export function copyMap(map: MapData): MapData {
  return {
    ...map,
    layers: {
      height: map.layers.height.slice(),
      terrain: map.layers.terrain.slice(),
      fertility: map.layers.fertility.slice(),
      resource: map.layers.resource.slice(),
      decor: map.layers.decor === null ? null : map.layers.decor.slice(),
    },
  };
}

/** A small map that is not square, with the river on the east side and a plain on both banks. */
export const SMALL_PARAMS: GeneratorParams = {
  size: { width: 64, height: 48 },
  lowWaterLevel: 3,
  floodSteps: [2, 3, 4, 5, 6],
  relief: { steps: 3, tilt: 2, cells: [16, 8] },
  river: { side: "east", banks: "both", offset: 30, width: 6, widthVariation: 1, meander: 3, controlSpacing: 16 },
  floodplain: { width: 12, widthVariation: 2, slopeTenths: 24, wobbleTenths: 6 },
  bank: { lowBankWidth: 1, riseTenths: 12 },
  terrain: { rockPercent: 5, duneWidth: 4, duneWobble: 2, marshPockets: 2, marshTiles: [5, 8] },
  fertility: { byBand: [250, 230, 210, 190, 170], marsh: 120, land: 40, landReach: 6, variation: 10 },
  resources: [
    { id: "reeds", spots: 2, tiles: [3, 6], terrain: ["marsh"], wetDistance: [0, 0], spacing: 6 },
    { id: "clay", spots: 1, tiles: [5, 8], terrain: ["land"], wetDistance: [1, 6], spacing: 6 },
  ],
  entry: { edge: "north", fromPercent: 0, toPercent: 30 },
  exit: { edge: "south", fromPercent: 0, toPercent: 30 },
  monument: { w: 4, h: 3, wetDistance: [1, 12] },
  decor: { palmPerMille: 200, shrubPerMille: 30, reedClumpPerMille: 300, boulderPerMille: 100 },
};

export function missionSpec(name: string): MissionMapSpec {
  const file = new URL(`../data/missions/${name}.json`, import.meta.url);
  return parseMissionMapSpec(JSON.parse(readFileSync(file, "utf8")) as unknown);
}

/** The two files of a frozen map under `packages/content/data/missions/<folder>/`, as they are on disk. */
export function frozenMapFiles(folder: string): { readonly jsonBytes: Uint8Array; readonly json: string; readonly layers: Uint8Array } {
  const base = new URL(`../../content/data/missions/${folder}/`, import.meta.url);
  const jsonBytes = new Uint8Array(readFileSync(new URL("map.json", base)));
  const layers = new Uint8Array(readFileSync(new URL("layers.bin", base)));
  return { jsonBytes, json: new TextDecoder().decode(jsonBytes), layers };
}
