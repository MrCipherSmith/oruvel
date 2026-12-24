// Measurements of a map, shared by the static validator and the score sheet. Everything is
// counted from the stored layers with whole numbers; nothing here changes the map.
//
// Ground classes, by terrain id:
//   buildable  `land`: where ordinary buildings stand. The floodplain takes only flood plots
//              (FR-FLOD-06), so it is farmland here, not building land.
//   passable   `land`, `floodplain`, `dune`: where a road can run.
//   dry way    `land`, `dune`: passable all year, also while the flood is up.
import { labelRegions, stepsFrom } from "./grid-ops";
import { plainTopSteps, terrainIndex, wildTopSteps } from "./model";
import type { MapData, MapRect } from "./model";

export const MAP_EDGES = ["north", "west", "east", "south"] as const;

export interface ResourceCount {
  readonly id: string;
  readonly tiles: number;
  /** Tiles of the spots that touch ground reachable from the entry point. */
  readonly reachable: number;
}

export interface MapAnalysis {
  readonly tiles: number;
  /** Tile count per terrain id, in the order of the map's `terrainIds`. */
  readonly terrainCounts: readonly { readonly id: string; readonly tiles: number }[];
  readonly buildableTiles: number;
  /** Size of the largest connected region of buildable land. */
  readonly largestBuildable: number;
  /** Sizes of all other buildable regions, in region order. */
  readonly otherBuildable: readonly number[];
  /** Tiles of the largest region whose 5x5 surroundings are buildable too. */
  readonly openTiles: number;
  /** Buildable tiles that only the strongest flood reaches. */
  readonly lowBankTiles: number;
  readonly floodplainTiles: number;
  /** Floodplain tiles per height band, lowest first. */
  readonly bandTiles: readonly number[];
  /** Tiles other than river that each flood strength covers, weakest first. */
  readonly floodReach: readonly number[];
  /** Tiles whose height does not fit their terrain class (river, floodplain or dry ground). */
  readonly heightMisfits: number;
  readonly riverTiles: number;
  /** Tiles of the largest connected body of river. */
  readonly riverMainTiles: number;
  /** Map edges the largest body of river touches. */
  readonly riverEdges: readonly string[];
  /** Swing of the river's centre line across its course, in tiles (0 when the side is unknown). */
  readonly riverSwing: number;
  readonly resources: readonly ResourceCount[];
  readonly entryOnEdge: boolean;
  readonly exitOnEdge: boolean;
  readonly entryOnDryWay: boolean;
  readonly exitOnDryWay: boolean;
  /** Steps from entry to exit over dry ground, or -1. */
  readonly entryToExit: number;
  /** Steps from the entry over dry ground to the nearest tile beside the floodplain, or -1. */
  readonly entryToFields: number;
  /** The recorded monument rectangle: null when the map has none, else what is wrong with it. */
  readonly monument: { readonly rect: MapRect; readonly fault: string | null } | null;
  /** Internal masks, kept for the checks that need a search. */
  readonly masks: { readonly buildable: Uint8Array; readonly mainRegion: Uint8Array };
}

function maskOf(map: MapData, ids: readonly string[]): Uint8Array {
  const wanted = new Uint8Array(256);
  for (const id of ids) {
    const index = terrainIndex(map, id);
    if (index >= 0) wanted[index] = 1;
  }
  const mask = new Uint8Array(map.width * map.height);
  for (let i = 0; i < mask.length; i++) mask[i] = wanted[map.layers.terrain[i] as number] as number;
  return mask;
}

function onEdge(map: MapData, x: number, y: number): boolean {
  return x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
}

/** What is wrong with a rectangle as a monument site, or null: it must be flat, dry, free land of one region. */
export function rectFault(map: MapData, rect: MapRect, mainRegion: Uint8Array): string | null {
  const dry = map.water.lowWaterLevel + wildTopSteps(map.water);
  const level = map.layers.height[rect.y * map.width + rect.x] as number;
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const i = y * map.width + x;
      if (mainRegion[i] === 0) return `tile ${String(x)},${String(y)} is not buildable land of the main region`;
      if ((map.layers.height[i] as number) !== level) return `tile ${String(x)},${String(y)} is not level with the rest`;
      if ((map.layers.height[i] as number) <= dry) return `tile ${String(x)},${String(y)} is within reach of the flood`;
      if (map.layers.resource[i] !== 0) return `tile ${String(x)},${String(y)} holds a resource`;
    }
  }
  return null;
}

/** First place (in row order) where a w x h monument fits, or null. */
export function findMonumentSite(map: MapData, analysis: MapAnalysis, w: number, h: number): MapRect | null {
  for (let y = 0; y + h <= map.height; y++) {
    for (let x = 0; x + w <= map.width; x++) {
      const rect = { x, y, w, h };
      if (rectFault(map, rect, analysis.masks.mainRegion) === null) return rect;
    }
  }
  return null;
}

export function analyseMap(map: MapData): MapAnalysis {
  const { width, height } = map;
  const tiles = width * height;
  const { terrain, resource } = map.layers;
  const heights = map.layers.height;
  const low = map.water.lowWaterLevel;
  const plainTop = low + plainTopSteps(map.water);
  const wildTop = low + wildTopSteps(map.water);
  const riverIndex = terrainIndex(map, "river");
  const plainIndex = terrainIndex(map, "floodplain");
  const marshIndex = terrainIndex(map, "marsh");

  const counts = new Int32Array(map.terrainIds.length);
  const bandTiles: number[] = new Array<number>(plainTopSteps(map.water)).fill(0);
  const floodReach: number[] = map.water.floodSteps.map(() => 0);
  let heightMisfits = 0;
  for (let i = 0; i < tiles; i++) {
    const kind = terrain[i] as number;
    const h = heights[i] as number;
    counts[kind] = (counts[kind] as number) + 1;
    if (kind === riverIndex) {
      if (h > low) heightMisfits++;
      continue;
    }
    for (let s = 0; s < floodReach.length; s++) {
      if (h <= low + (map.water.floodSteps[s] as number)) floodReach[s] = (floodReach[s] as number) + 1;
    }
    if (kind === plainIndex || kind === marshIndex) {
      if (h <= low || h > plainTop) heightMisfits++;
      else if (kind === plainIndex) bandTiles[h - low - 1] = (bandTiles[h - low - 1] as number) + 1;
    } else if (h <= plainTop) {
      // Dry ground classes must stand above the floodplain.
      heightMisfits++;
    }
  }

  const buildable = maskOf(map, ["land"]);
  const regions = labelRegions(width, height, buildable);
  const mainRegion = new Uint8Array(tiles);
  let buildableTiles = 0;
  let lowBankTiles = 0;
  for (let i = 0; i < tiles; i++) {
    if (buildable[i] === 0) continue;
    buildableTiles++;
    if ((heights[i] as number) <= wildTop) lowBankTiles++;
    if (regions.labels[i] === regions.largest) mainRegion[i] = 1;
  }
  const otherBuildable: number[] = [];
  for (let label = 1; label < regions.sizes.length; label++) {
    if (label !== regions.largest) otherBuildable.push(regions.sizes[label] as number);
  }
  let openTiles = 0;
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      if (mainRegion[y * width + x] === 0) continue;
      let open = true;
      for (let dy = -2; dy <= 2 && open; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (buildable[(y + dy) * width + x + dx] === 0) {
            open = false;
            break;
          }
        }
      }
      if (open) openTiles++;
    }
  }

  // The river: its largest body, the edges that body touches, and the swing of its course.
  const riverMask = maskOf(map, ["river"]);
  const riverRegions = labelRegions(width, height, riverMask);
  const touched = [false, false, false, false];
  for (let i = 0; i < tiles; i++) {
    if (riverRegions.largest === 0 || riverRegions.labels[i] !== riverRegions.largest) continue;
    const x = i % width;
    const y = Math.floor(i / width);
    if (y === 0) touched[0] = true;
    if (x === 0) touched[1] = true;
    if (x === width - 1) touched[2] = true;
    if (y === height - 1) touched[3] = true;
  }
  let riverSwing = 0;
  if (map.river.side !== null) {
    const vertical = map.river.side === "west" || map.river.side === "east";
    const rows = vertical ? height : width;
    const span = vertical ? width : height;
    let least = -1;
    let most = -1;
    for (let v = 0; v < rows; v++) {
      let sum = 0;
      let n = 0;
      for (let u = 0; u < span; u++) {
        if (riverMask[vertical ? v * width + u : u * width + v] !== 0) {
          sum += u;
          n++;
        }
      }
      if (n === 0) continue;
      const centre = Math.floor(sum / n);
      if (least === -1 || centre < least) least = centre;
      if (centre > most) most = centre;
    }
    riverSwing = least === -1 ? 0 : most - least;
  }

  // Ways from the entry point.
  const passable = maskOf(map, ["land", "floodplain", "dune"]);
  const dryWay = maskOf(map, ["land", "dune"]);
  const entryTile = map.entry.y * width + map.entry.x;
  const exitTile = map.exit.y * width + map.exit.x;
  const anyWay = stepsFrom(width, height, passable, entryTile);
  const dryWayFrom = stepsFrom(width, height, dryWay, entryTile);
  const beside = (i: number, test: (j: number) => boolean): boolean => {
    const x = i % width;
    return (i >= width && test(i - width)) || (x > 0 && test(i - 1)) || (x < width - 1 && test(i + 1)) || (i < tiles - width && test(i + width));
  };
  // A resource spot is a connected patch of one resource. The whole spot counts as reachable
  // when one of its tiles lies on or beside ground that can be walked to from the entry
  // (a camp is built at the edge of a reed bed, not in the middle of it).
  const resourceTiles = new Int32Array(map.resourceIds.length + 1);
  const resourceReachable = new Int32Array(map.resourceIds.length + 1);
  for (let r = 1; r <= map.resourceIds.length; r++) {
    const mask = new Uint8Array(tiles);
    for (let i = 0; i < tiles; i++) if (resource[i] === r) mask[i] = 1;
    const spots = labelRegions(width, height, mask);
    const reached = new Uint8Array(spots.sizes.length);
    for (let i = 0; i < tiles; i++) {
      if (mask[i] !== 0 && (anyWay[i] !== -1 || beside(i, (j) => anyWay[j] !== -1))) reached[spots.labels[i] as number] = 1;
    }
    for (let spot = 1; spot < spots.sizes.length; spot++) {
      resourceTiles[r] = (resourceTiles[r] as number) + (spots.sizes[spot] as number);
      if (reached[spot] === 1) resourceReachable[r] = (resourceReachable[r] as number) + (spots.sizes[spot] as number);
    }
  }
  let entryToFields = -1;
  for (let i = 0; i < tiles; i++) {
    const steps = dryWayFrom[i] as number;
    if (steps !== -1 && (entryToFields === -1 || steps < entryToFields) && beside(i, (j) => terrain[j] === plainIndex)) entryToFields = steps;
  }

  const analysisMasks = { buildable, mainRegion };
  return {
    tiles,
    terrainCounts: map.terrainIds.map((id, i) => ({ id, tiles: counts[i] as number })),
    buildableTiles,
    largestBuildable: regions.largest === 0 ? 0 : (regions.sizes[regions.largest] as number),
    otherBuildable,
    openTiles,
    lowBankTiles,
    floodplainTiles: plainIndex < 0 ? 0 : (counts[plainIndex] as number),
    bandTiles,
    floodReach,
    heightMisfits,
    riverTiles: riverIndex < 0 ? 0 : (counts[riverIndex] as number),
    riverMainTiles: riverRegions.largest === 0 ? 0 : (riverRegions.sizes[riverRegions.largest] as number),
    riverEdges: MAP_EDGES.filter((_, i) => touched[i] === true),
    riverSwing,
    resources: map.resourceIds.map((id, i) => ({ id, tiles: resourceTiles[i + 1] as number, reachable: resourceReachable[i + 1] as number })),
    entryOnEdge: onEdge(map, map.entry.x, map.entry.y),
    exitOnEdge: onEdge(map, map.exit.x, map.exit.y),
    entryOnDryWay: dryWay[entryTile] !== 0,
    exitOnDryWay: dryWay[exitTile] !== 0,
    entryToExit: dryWayFrom[exitTile] as number,
    entryToFields,
    monument: map.monument === null ? null : { rect: map.monument, fault: rectFault(map, map.monument, mainRegion) },
    masks: analysisMasks,
  };
}
