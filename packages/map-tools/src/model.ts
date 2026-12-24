// The map as the tools and the game hold it in memory (architecture.md, "Map Pipeline";
// MAP-M1, MAP-M2). A map is static ground: heights, terrain classes, starting fertility,
// resource spots and, for the renderer only, decor. The flood is never part of a map: the
// simulation derives it from `height` and the river level.
//
// A map carries its own id tables (`terrainIds`, `resourceIds`, `decorIds`), in the same
// way as `MapDoc` in @rc/content: layer values are indices into the map's tables, so a
// frozen map stays valid when content tables are reordered or extended.
import type { MapDoc } from "@rc/content";
import type { JsonValue } from "@rc/save";

export const MAP_FORMAT = "rc-map";
export const MAP_VERSION = 1;
export const MAP_JSON_FILE = "map.json";
export const MAP_LAYERS_FILE = "layers.bin";

/** Layers of `layers.bin` in file order. All are one byte per tile, row-major. */
export const MAP_LAYER_NAMES = ["height", "terrain", "fertility", "resource", "decor"] as const;
export type MapLayerName = (typeof MAP_LAYER_NAMES)[number];
/** `decor` is the only optional layer. */
export const REQUIRED_MAP_LAYERS: readonly MapLayerName[] = ["height", "terrain", "fertility", "resource"];

/** Sides a codec accepts. Campaign maps are 96 to 160 (MAP-S1); that is a validator rule. */
export const MIN_MAP_SIDE = 8;
export const MAX_MAP_SIDE = 1024;

/**
 * Terrain ids the generator writes, in the index order of its `terrain` layer. They are the
 * ids of `packages/content/data/terrain.json` (a test compares the two lists).
 */
export const TERRAIN_IDS = ["land", "floodplain", "river", "rock", "dune", "marsh"] as const;
export type TerrainId = (typeof TERRAIN_IDS)[number];
export const TERRAIN = { land: 0, floodplain: 1, river: 2, rock: 3, dune: 4, marsh: 5 } as const;

/** Decor ids the generator writes: `decor` value 0 is nothing, else index + 1. */
export const DECOR_IDS = ["palm", "shrub", "reed_clump", "boulder"] as const;
export const DECOR = { none: 0, palm: 1, shrub: 2, reedClump: 3, boulder: 4 } as const;

export const MAP_SIDES = ["west", "east", "north", "south"] as const;
export type MapSide = (typeof MAP_SIDES)[number];

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

export interface MapRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface MapLayers {
  /** Elevation in steps; the river bed is lowest. */
  readonly height: Uint8Array;
  /** Index into `terrainIds`. */
  readonly terrain: Uint8Array;
  /** Starting fertility, 0..255. */
  readonly fertility: Uint8Array;
  /** 0 = nothing, else index into `resourceIds` plus one. */
  readonly resource: Uint8Array;
  /** 0 = nothing, else index into `decorIds` plus one. Renderer only. */
  readonly decor: Uint8Array | null;
}

export interface MapWater {
  /** River level at low water, in height steps: river tiles lie at or below it. */
  readonly lowWaterLevel: number;
  /**
   * Peak flood levels the map was shaped for, in steps above low water, weakest first.
   * Floodplain tiles lie from one step above low water up to the last but one entry; land
   * up to the last entry is "low bank" (reached only by the strongest flood).
   */
  readonly floodSteps: readonly number[];
}

export interface MapData {
  readonly id: string;
  readonly nameKey: string;
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  /** Generator version and parameters, or null for a map that was not generated. */
  readonly generator: { readonly version: number; readonly params: JsonValue } | null;
  readonly terrainIds: readonly string[];
  readonly resourceIds: readonly string[];
  readonly decorIds: readonly string[];
  readonly water: MapWater;
  /** Where migrants and caravans walk in. On a map edge. */
  readonly entry: MapPoint;
  /** Where they leave. On a map edge. */
  readonly exit: MapPoint;
  /** Flat dry rectangle kept free for the mission's monument, or null. */
  readonly monument: MapRect | null;
  readonly river: { readonly side: MapSide | null; readonly controlPoints: readonly MapPoint[] };
  readonly layers: MapLayers;
}

/** Highest floodplain step above low water (the reach of the last but one flood strength). */
export function plainTopSteps(water: MapWater): number {
  return water.floodSteps[water.floodSteps.length - 2] ?? 0;
}

/** Highest step any flood reaches. Land above it is always dry. */
export function wildTopSteps(water: MapWater): number {
  return water.floodSteps[water.floodSteps.length - 1] ?? 0;
}

/** Index of a terrain id in a map's own table, or -1. */
export function terrainIndex(map: Pick<MapData, "terrainIds">, id: string): number {
  return map.terrainIds.indexOf(id);
}

/**
 * The part of a map that `createSim` reads today (terrain and height). To start a mission
 * on its frozen map use `joinMapForSim` (sim-join.ts), which hands over every layer.
 */
export function toMapDoc(map: MapData): MapDoc {
  return {
    id: map.id,
    width: map.width,
    height: map.height,
    terrainIds: map.terrainIds,
    layers: { terrain: map.layers.terrain, height: map.layers.height },
  };
}
