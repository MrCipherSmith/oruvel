// The tile grid: row-major, index = y * width + x. Each layer is one typed array
// (architecture.md, "Tile grid and layers"). Three kinds of layer:
//
//  - STORED layers are simulation state: saved, loaded and hashed (GRID_LAYER_NAMES).
//  - DERIVED layers can be rebuilt from stored state at any time. They are kept up to date
//    as the state changes, are NOT saved and NOT hashed, are rebuilt from scratch after a
//    load, and a debug check compares them with such a rebuild (SIM-M14, MAP-M2).
//  - SCRATCH layers are working memory for one request; nothing may depend on their content.
import type { IntArray } from "../kernel/hash";

export interface GridLayers {
  /** Stored. Terrain class: index into ContentDb.terrain. From the map; static. */
  terrain: Uint8Array;
  /** Stored. Elevation in steps. From the map; static. */
  height: Uint8Array;
  /** Stored. 0 = no road, else index into ContentDb.roads plus one. Written by commands. */
  road: Uint8Array;
  /** Stored. Id of the building covering the tile, or NO_ENTITY. One entry per covered tile. */
  occupant: Int32Array;
  /** Stored. 0 = nothing, else a resource kind plus one. From the map; depleting kinds change. */
  resource: Uint8Array;
  /** Stored. Silt left by the river, 0..255. Refilled by the flood, spent by harvests. */
  fertility: Uint8Array;
  /** Derived. 0 = dry, else the water depth step on the tile (systems/flood). */
  flood: Uint8Array;
  /** Derived. Sum of the stamps of all buildings (systems/desirability). */
  desirability: Int16Array;
  /** Derived. 0 = not walkable now, else the id of the tile's connected piece of ground (grid/regions). */
  region: Uint16Array;
  /** Scratch. Filled on request for the active overlay. */
  overlayScratch: Uint8Array;
}

export interface Grid {
  width: number;
  height: number;
  layers: GridLayers;
}

export type GridLayerName = keyof GridLayers;

/**
 * The stored layers in canonical order. Growth of this list is how a layer enters
 * serialisation and the hash (see docs/state-field-checklist.md). Append only.
 */
export const GRID_LAYER_NAMES = ["terrain", "height", "road", "occupant", "resource", "fertility"] as const;
export type StoredLayerName = (typeof GRID_LAYER_NAMES)[number];

/** The derived layers. Each has a rebuild function listed in grid/derived.ts. */
export const DERIVED_LAYER_NAMES = ["flood", "desirability", "region"] as const;
export type DerivedLayerName = (typeof DERIVED_LAYER_NAMES)[number];

/** Working memory. Never saved, hashed or checked. */
export const SCRATCH_LAYER_NAMES = ["overlayScratch"] as const;

// Compile-time checks: every layer is in exactly one of the three lists.
type ListedLayer = StoredLayerName | DerivedLayerName | (typeof SCRATCH_LAYER_NAMES)[number];
type MissingLayer = Exclude<GridLayerName, ListedLayer>;
const allLayersListed: MissingLayer extends never ? true : never = true;
void allLayersListed;
type TwiceListed =
  | (StoredLayerName & DerivedLayerName)
  | (StoredLayerName & (typeof SCRATCH_LAYER_NAMES)[number])
  | (DerivedLayerName & (typeof SCRATCH_LAYER_NAMES)[number]);
const noLayerListedTwice: TwiceListed extends never ? true : never = true;
void noLayerListedTwice;

/** Largest map side the state encoding supports (tile coordinates are stored in 16 bits). */
export const MAX_MAP_SIDE = 1024;

export function createGrid(width: number, height: number): Grid {
  const tiles = width * height;
  return {
    width,
    height,
    layers: {
      terrain: new Uint8Array(tiles),
      height: new Uint8Array(tiles),
      road: new Uint8Array(tiles),
      occupant: new Int32Array(tiles).fill(-1),
      resource: new Uint8Array(tiles),
      fertility: new Uint8Array(tiles),
      flood: new Uint8Array(tiles),
      desirability: new Int16Array(tiles),
      region: new Uint16Array(tiles),
      overlayScratch: new Uint8Array(tiles),
    },
  };
}

/** A fresh, zeroed array of the same type and length as a layer. */
export function emptyLayerLike<T extends IntArray>(layer: T): T {
  return new (layer.constructor as new (n: number) => T)(layer.length);
}

export function inBounds(grid: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height;
}

export function tileIndex(grid: Grid, x: number, y: number): number {
  return y * grid.width + x;
}
