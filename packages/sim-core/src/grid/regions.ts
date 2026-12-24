// Regions (derived layer `region`): connected pieces of ground a walker can cross on foot
// without a road. Two tiles have the same non-zero region id exactly when one can be
// reached from the other by steps between edge-neighbours over passable tiles. Off-road
// path searches stay inside one region, and "no way" is known at once when the ids differ.
//
// A tile is passable when it is not under water and either its terrain can be walked on or
// it carries a road (a road piece may later cross ground that cannot be walked, such as a
// footbridge). Buildings do not split regions: a search that must go around them does so
// itself. The layer therefore changes only with the flood layer and the road layer.
//
// Ids are given in row-major order of each region's first tile, starting at 1, so the
// layer is a pure function of the state it is built from.
import type { ContentDb } from "@rc/content";
import { SimInvariantError } from "../kernel/errors";
import type { Grid } from "./grid";

const MAX_REGION_ID = 0xffff;

/** 1 for each terrain index that can be walked on without a road. */
export function walkableTerrain(content: ContentDb): Uint8Array {
  const walkable = new Uint8Array(content.terrain.length);
  for (let i = 0; i < content.terrain.length; i++) {
    const kind = content.terrain[i];
    // Ground that takes a road or a foundation is firm enough to walk on.
    if (kind !== undefined && (kind.roadable || kind.buildable)) walkable[i] = 1;
  }
  return walkable;
}

/**
 * Rebuilds region ids from scratch into `out` (one entry per tile) and returns the number
 * of regions. `stack` is working memory of at least one entry per tile.
 */
export function buildRegions(grid: Grid, walkable: Uint8Array, out: Uint16Array, stack: Int32Array): number {
  const { terrain, road, flood } = grid.layers;
  const width = grid.width;
  const height = grid.height;
  const tiles = width * height;
  out.fill(0);
  let regions = 0;
  for (let start = 0; start < tiles; start++) {
    if (out[start] !== 0 || flood[start] !== 0) continue;
    if (walkable[terrain[start] as number] !== 1 && road[start] === 0) continue;
    if (regions === MAX_REGION_ID) throw new SimInvariantError("more regions than the region layer can number");
    regions += 1;
    let top = 0;
    stack[top++] = start;
    out[start] = regions;
    while (top > 0) {
      const t = stack[--top] as number;
      const x = t % width;
      const y = (t / width) | 0;
      // Neighbours in the fixed order north, east, south, west.
      for (let d = 0; d < 4; d++) {
        let n: number;
        if (d === 0) { if (y === 0) continue; n = t - width; }
        else if (d === 1) { if (x + 1 === width) continue; n = t + 1; }
        else if (d === 2) { if (y + 1 === height) continue; n = t + width; }
        else { if (x === 0) continue; n = t - 1; }
        if (out[n] !== 0 || flood[n] !== 0) continue;
        if (walkable[terrain[n] as number] !== 1 && road[n] === 0) continue;
        out[n] = regions;
        stack[top++] = n;
      }
    }
  }
  return regions;
}
