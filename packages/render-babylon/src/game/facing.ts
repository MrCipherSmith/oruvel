// Which way a building looks (pure): the building layer turns the model by it, the signs, the
// smoke and the wear are placed by it, and the townspeople find the door by it, so that none of
// them can disagree. The player's own choice comes first (`buildings.turnPlusOne` of the
// simulation); without one a building looks at the road beside it, or at the nearest one a few tiles
// away while none touches it, and goes on doing so.

import type { LayerLike } from "./groundMath.js";

export interface RoadGrid {
  readonly width: number;
  readonly height: number;
  readonly layers: { readonly road: LayerLike };
}

/** What this module reads of the buildings. */
export interface HeadedBuildings {
  readonly x: LayerLike;
  readonly y: LayerLike;
  readonly w: LayerLike;
  readonly h: LayerLike;
  /** The heading the player chose, plus one; 0 for none. */
  readonly turnPlusOne: LayerLike;
}

/**
 * The heading of a standing building in quarter turns, clockwise as seen from above: 0 looks
 * south, 1 west, 2 north, 3 east. With an odd one the footprint's sides are those of the model,
 * swapped: `modelSide`.
 */
export function headingOf(grid: RoadGrid, buildings: HeadedBuildings, slot: number): number {
  const chosen = buildings.turnPlusOne[slot] ?? 0;
  return chosen > 0 ? chosen - 1 : buildingFacing(grid, buildings.x[slot] ?? 0, buildings.y[slot] ?? 0, buildings.w[slot] ?? 1, buildings.h[slot] ?? 1);
}

/** The width of the model that stands turned on a footprint of w x h; its depth is the other side. */
export function modelSide(turns: number, w: number, h: number): readonly [number, number] {
  return (turns & 1) === 1 ? [h, w] : [w, h];
}

/** How far a building without a road beside it looks for one, in tiles: a lot stands up to two from its road, and one more is a gap a player still closes. */
const LOOKS_FOR_ROAD = 3;

/** Without a choice of the player's: quarter turns that point the front (south at 0) to the side with the nearest road, south first. */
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
  for (let away = 0; away < LOOKS_FOR_ROAD; away++) {
    if (alongX(y + h + away)) return 0;
    // A quarter turn would swap the sides of a footprint that is not square.
    if (w === h && alongY(x + w + away)) return 3;
    if (w === h && alongY(x - 1 - away)) return 1;
    if (alongX(y - 1 - away)) return 2;
  }
  return 0;
}
