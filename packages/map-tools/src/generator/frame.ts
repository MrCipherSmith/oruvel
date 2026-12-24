// The generator works in the river's own frame: `v` runs along the river from one map edge
// to the opposite one, `u` runs across it, starting at the edge the river lies along. The
// frame turns (u, v) into a tile index for any of the four river sides, so the stages are
// written once.
import type { MapPoint, MapSide } from "../model";

export interface Frame {
  readonly width: number;
  readonly height: number;
  readonly side: MapSide;
  /** Tiles across the river (the extent of u). */
  readonly across: number;
  /** Tiles along the river (the extent of v). */
  readonly along: number;
  /** u of every tile. */
  readonly uOf: Int16Array;
  /** v of every tile. */
  readonly vOf: Int16Array;
  index(u: number, v: number): number;
  /** Map coordinates of a frame position, which may lie outside the map. */
  point(u: number, v: number): MapPoint;
}

export function makeFrame(width: number, height: number, side: MapSide): Frame {
  const vertical = side === "west" || side === "east";
  const across = vertical ? width : height;
  const along = vertical ? height : width;
  const flipped = side === "east" || side === "south";
  const point = (u: number, v: number): MapPoint => {
    const a = flipped ? across - 1 - u : u;
    return vertical ? { x: a, y: v } : { x: v, y: a };
  };
  const uOf = new Int16Array(width * height);
  const vOf = new Int16Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = vertical ? x : y;
      uOf[y * width + x] = flipped ? across - 1 - a : a;
      vOf[y * width + x] = vertical ? y : x;
    }
  }
  return {
    width, height, side, across, along, uOf, vOf, point,
    index: (u, v) => {
      const p = point(u, v);
      return p.y * width + p.x;
    },
  };
}
