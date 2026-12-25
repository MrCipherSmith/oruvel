// How a ripe field is cut in the picture (pure): which side its people come from, how far they have
// cut on a day, what each of its tiles looks like, and where a reaper stands. The building layer
// draws the tiles by it and the townspeople stand by it, so the two can never disagree.
//
// Picture only. By the rules a crop is cut at once on the first day of its harvest month, and that
// is when the harvest lies on the plot. The month before, while the crop stands ripe, the picture
// shows the work that leads up to that day: column by column the front of the standing grain goes
// back, half a tile at a time, from the side with the road to the far side. The columns are done one
// after another in the last days of the month, so that on the day of the harvest nothing is left that
// could vanish at once; and the plot is bared tile by tile in the days after it.
// All of it follows from the plot, the roads beside it and the date.

import type { LayerLike } from "./groundMath.js";
import { streetHash } from "./hash.js";

export interface HarvestGrid {
  readonly width: number;
  readonly height: number;
  readonly layers: { readonly road: LayerLike };
}

/** Looks of a tile of a plot: the stages of `flood_plot` in the model table. */
export const TILE_BARE = 0;
export const TILE_RIPE = 3;
/** Cut: stubble, and the sheaves of it stood up in the middle. */
export const TILE_CUT = 4;
/** The front half cut, for a front at the south or the north (along the rows), and at the east or the west (across them). */
export const TILE_HALF_ALONG = 5;
export const TILE_HALF_ACROSS = 6;

/** What a tile looks like and by how many quarter turns its model is turned. */
export interface TileLook {
  readonly stage: number;
  readonly turns: number;
}

/** How far from the near edge of its tile the grain of a half-cut tile begins (`flood_plot.json`). */
const HALF_GRAIN = 0.425;
/** A road at most this far from a plot serves it (`roadAccess` of the content). */
const ROAD_REACH = 2;
const SALT = { column: 31, turn: 32 } as const;

/**
 * The side of a plot its people come from, as quarter turns like `buildingFacing`: 0 south, 1 west,
 * 2 north, 3 east. The side with the most road beside it; without a road beside the plot, the one with
 * the most a tile farther out. Equal sides go in the order south, east, west, north.
 */
export function plotFront(grid: HarvestGrid, x: number, y: number, w: number, h: number): number {
  const { width, height } = grid;
  const { road } = grid.layers;
  const count = (side: number, off: number): number => {
    let tiles = 0;
    const along = side === 0 || side === 2 ? w : h;
    for (let i = 0; i < along; i++) {
      const tx = side === 3 ? x + w - 1 + off : side === 1 ? x - off : x + i;
      const ty = side === 0 ? y + h - 1 + off : side === 2 ? y - off : y + i;
      if (tx >= 0 && ty >= 0 && tx < width && ty < height && (road[ty * width + tx] ?? 0) !== 0) tiles++;
    }
    return tiles;
  };
  for (let off = 1; off <= ROAD_REACH; off++) {
    let best = 0;
    let most = 0;
    for (const side of [0, 3, 1, 2]) {
      const tiles = count(side, off);
      if (tiles <= most) continue;
      most = tiles;
      best = side;
    }
    if (most > 0) return best;
  }
  return 0;
}

/** Tiles of a plot from its front to its far side, and beside each other along the front. */
export const plotDepth = (front: number, w: number, h: number): number => (front === 0 || front === 2 ? h : w);
export const plotColumns = (front: number, w: number, h: number): number => (front === 0 || front === 2 ? w : h);

/** Which column along the front a tile (counted from the plot's corner) is in, and how deep behind it. */
export const columnOf = (front: number, tx: number, ty: number): number => (front === 0 || front === 2 ? tx : ty);
const depthOf = (front: number, w: number, h: number, tx: number, ty: number): number => (front === 0 ? h - 1 - ty : front === 2 ? ty : front === 1 ? tx : w - 1 - tx);

/** The last column is cut a day before the harvest, the others up to so many days earlier. */
const LAST_DAYS = 5;

/**
 * How many half tiles of a column are cut on a day of the ripe month: the first one from the first
 * day, all of them on one of its last days. Columns go forward and end on different days, so that
 * the front is no ruled line and no strip falls at once.
 */
export function cutHalves(x: number, y: number, column: number, depth: number, day: number, days: number): number {
  const most = 2 * depth - 1;
  const own = streetHash(x, y, column, SALT.column);
  const span = Math.max(1, days - 1 - Math.floor(((own * 7) % 1) * Math.min(LAST_DAYS, days - 1)));
  const at = Math.max(0, day) / span;
  return at >= 1 ? most + 1 : 1 + Math.floor(at * most + own * (1 - at));
}

/** How far behind the front edge of the plot the standing grain of a column begins, in tiles. */
export const grainAt = (halves: number): number => (halves >> 1) + ((halves & 1) === 1 ? HALF_GRAIN : 0);

/** The look of one tile of a plot that is being cut. `tx`, `ty` from its corner. */
export function reapedTile(x: number, y: number, w: number, h: number, front: number, day: number, days: number, tx: number, ty: number): TileLook {
  const halves = cutHalves(x, y, columnOf(front, tx, ty), plotDepth(front, w, h), day, days);
  const behind = depthOf(front, w, h, tx, ty) - (halves >> 1);
  if (behind < 0) return cutTile(x + tx, y + ty);
  if (behind > 0 || (halves & 1) === 0) return { stage: TILE_RIPE, turns: 0 };
  return front === 0 || front === 2 ? { stage: TILE_HALF_ALONG, turns: front } : { stage: TILE_HALF_ACROSS, turns: front === 3 ? 0 : 2 };
}

/** Days of the harvest month in which a plot is bared, however fast its carts are. */
const BARED_IN = 8;

/**
 * On how many tiles sheaves stand on a day of the harvest month (from 0): on so many as the crop that
 * still lies there needs, and on more in the first days, so that a poor or a quickly carted harvest
 * does not bare the plot from one moment to the next.
 */
export const sheavesOn = (needed: number, tiles: number, day: number): number => Math.min(tiles, Math.max(needed, Math.ceil((tiles * (BARED_IN - day)) / BARED_IN)));

/** The look of one tile while the harvest waits for its carters: sheaves stand on the last `sheaves` tiles, the far ones, for the carts come from the front. */
export function carriedTile(x: number, y: number, w: number, h: number, front: number, sheaves: number, tx: number, ty: number): TileLook {
  const place = (plotDepth(front, w, h) - 1 - depthOf(front, w, h, tx, ty)) * plotColumns(front, w, h) + columnOf(front, tx, ty);
  return place < sheaves ? cutTile(x + tx, y + ty) : { stage: TILE_BARE, turns: 0 };
}

/** The furrows of all tiles run the same way: only half a turn is free. */
function cutTile(x: number, y: number): TileLook {
  return { stage: TILE_CUT, turns: streetHash(x, y, 0, SALT.turn) < 0.5 ? 0 : 2 };
}

/** The point of a plot in a column (from its corner, aside of the column's middle) so far behind its front edge, in tile coordinates. */
export function plotPoint(x: number, y: number, w: number, h: number, front: number, column: number, behind: number): readonly [number, number] {
  return front === 0 ? [x + column + 0.5, y + h - behind] : front === 2 ? [x + column + 0.5, y + behind] : front === 1 ? [x + behind, y + column + 0.5] : [x + w - behind, y + column + 0.5];
}
