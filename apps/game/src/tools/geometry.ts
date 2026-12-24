// Which tiles a gesture covers. Pure functions on tile coordinates.

import type { Tile } from "../input/viewPort";
import type { TileRect } from "./ports";

/** The rectangle with two tiles as opposite corners (both included). */
export function rectOf(a: Tile, b: Tile): TileRect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 };
}

/** The tiles of a straight run from `a` towards `b` along one axis, `a` included, `b` included. */
function run(a: Tile, b: Tile, out: Tile[]): void {
  const stepX = Math.sign(b.x - a.x);
  const stepY = Math.sign(b.y - a.y);
  let x = a.x;
  let y = a.y;
  out.push({ x, y });
  while (x !== b.x || y !== b.y) {
    x += stepX;
    y += stepY;
    out.push({ x, y });
  }
}

/**
 * An L-shaped path from `from` to `to`: one straight leg, one bend, a second straight leg.
 * `horizontalFirst` chooses which leg comes first. Every tile touches the one before it by
 * an edge, and no tile is listed twice.
 */
export function lPath(from: Tile, to: Tile, horizontalFirst: boolean): Tile[] {
  const corner: Tile = horizontalFirst ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  const tiles: Tile[] = [];
  run(from, corner, tiles);
  if (corner.x !== to.x || corner.y !== to.y) {
    const second: Tile[] = [];
    run(corner, to, second);
    tiles.push(...second.slice(1));
  }
  return tiles;
}

/**
 * The road path of a drag (FR-ROAD-01). Both bends cover the same number of tiles, so
 * "the shorter L" is the one that needs fewer new road tiles (`isLaid` says which tiles
 * already carry the road); when they tie, the leg along the longer side of the drag comes
 * first, which keeps the bend near the pointer. `flip` takes the other bend.
 */
export function roadPath(from: Tile, to: Tile, flip: boolean, isLaid: (tile: Tile) => boolean): Tile[] {
  const horizontal = lPath(from, to, true);
  if (from.x === to.x || from.y === to.y) return horizontal;
  const vertical = lPath(from, to, false);
  const newTiles = (path: readonly Tile[]): number => path.reduce((count, tile) => count + (isLaid(tile) ? 0 : 1), 0);
  const costH = newTiles(horizontal);
  const costV = newTiles(vertical);
  const horizontalFirst = costH !== costV ? costH < costV : Math.abs(to.x - from.x) >= Math.abs(to.y - from.y);
  return horizontalFirst !== flip ? horizontal : vertical;
}

/** A path as the road command wants it: x,y pairs. */
export const pathPairs = (tiles: readonly Tile[]): number[] => tiles.flatMap((tile) => [tile.x, tile.y]);

/**
 * The lots of a dragged rectangle (FR-HOUS-01): a grid of `w` by `h` footprints that starts
 * at the tile where the drag began and grows towards the pointer. A drag shorter than one
 * footprint still gives one lot. Returned as north-west corners, row by row from the start.
 */
export function lotGrid(from: Tile, to: Tile, w: number, h: number): Tile[] {
  const dirX = to.x >= from.x ? 1 : -1;
  const dirY = to.y >= from.y ? 1 : -1;
  const columns = Math.max(1, Math.floor((Math.abs(to.x - from.x) + 1) / w));
  const rows = Math.max(1, Math.floor((Math.abs(to.y - from.y) + 1) / h));
  const lots: Tile[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      // Growing left or up, a footprint ends on the start tile instead of beginning there.
      const x = dirX > 0 ? from.x + column * w : from.x - (column + 1) * w + 1;
      const y = dirY > 0 ? from.y + row * h : from.y - (row + 1) * h + 1;
      lots.push({ x, y });
    }
  }
  return lots;
}
