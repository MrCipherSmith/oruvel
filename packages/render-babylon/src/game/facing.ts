// Which way a building looks (pure): the building layer turns the model by it and the
// townspeople find the door by it, so the two can never disagree.

import type { LayerLike } from "./groundMath.js";

export interface RoadGrid {
  readonly width: number;
  readonly height: number;
  readonly layers: { readonly road: LayerLike };
}

/** Quarter turns that point the front (south at 0) to a side with a road, south first. */
export function buildingFacing(grid: RoadGrid, x: number, y: number, w: number, h: number): number {
  const { width, height } = grid;
  const { road } = grid.layers;
  const has = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < width && ty < height && (road[ty * width + tx] ?? 0) !== 0;
  const alongX = (ty: number): boolean => {
    for (let tx = x; tx < x + w; tx++) if (has(tx, ty)) return true;
    return false;
  };
  const alongY = (tx: number): boolean => {
    for (let ty = y; ty < y + h; ty++) if (has(tx, ty)) return true;
    return false;
  };
  if (alongX(y + h)) return 0;
  // A quarter turn would swap the sides of a footprint that is not square.
  if (w === h && alongY(x + w)) return 3;
  if (w === h && alongY(x - 1)) return 1;
  if (alongX(y - 1)) return 2;
  return 0;
}
