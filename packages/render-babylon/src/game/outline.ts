// The outline of what a clearing would remove, as tile edges. Pure: no engine type.

/** The outline on the screen, in CSS pixels, and its limits in tiles. */
const OUTLINE_PIXELS = 4;
const MIN_WIDTH = 0.06;
const MAX_WIDTH = 0.2;

/** Width of the outline in tiles when a tile is this many pixels wide. */
export function outlineWidth(pixelsPerUnit: number): number {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, OUTLINE_PIXELS / pixelsPerUnit));
}

/** The four sides of a tile: south, west, north, east; tile steps, `y` to the south. */
const SIDE_X = [0, -1, 0, 1] as const;
const SIDE_Y = [1, 0, -1, 0] as const;

export interface OutlinedThing {
  readonly building: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Calls `edge` for every tile edge on the rim of a thing. A building has its own rim; road
 * tiles that touch (`building` below 0) share one, so that a street reads as one piece.
 * `owner` is a map-sized scratch array of zeros and is left as zeros.
 */
export function clearedEdges<T extends OutlinedThing>(
  things: readonly T[], stands: (thing: T) => boolean, width: number, height: number, owner: Int32Array,
  edge: (x: number, y: number, side: number, thing: T) => void,
): void {
  const mark = (thing: T, value: number): void => {
    for (let y = Math.max(0, thing.y); y < Math.min(height, thing.y + thing.h); y++) {
      for (let x = Math.max(0, thing.x); x < Math.min(width, thing.x + thing.w); x++) owner[y * width + x] = value;
    }
  };
  things.forEach((thing, i) => {
    if (stands(thing)) mark(thing, thing.building < 0 ? 1 : i + 2);
  });
  for (const thing of things) {
    for (let y = Math.max(0, thing.y); y < Math.min(height, thing.y + thing.h); y++) {
      for (let x = Math.max(0, thing.x); x < Math.min(width, thing.x + thing.w); x++) {
        const own = owner[y * width + x] ?? 0;
        if (own === 0) continue;
        for (let side = 0; side < 4; side++) {
          const nx = x + (SIDE_X[side] ?? 0);
          const ny = y + (SIDE_Y[side] ?? 0);
          const inside = nx >= 0 && ny >= 0 && nx < width && ny < height;
          if (!inside || owner[ny * width + nx] !== own) edge(x, y, side, thing);
        }
      }
    }
  }
  for (const thing of things) mark(thing, 0);
}

/**
 * The matrix that lays a strip (x from -0.5 to 0.5, z from 0 to 1) along one side of the tile
 * whose centre is (x, z) in world units, `strip` wide, from the edge inwards. World z is north.
 */
export function writeEdgeMatrix(out: Float32Array, slot: number, x: number, y: number, z: number, side: number, strip: number): void {
  // Outwards, in world axes.
  const ox = SIDE_X[side] ?? 0;
  const oz = -(SIDE_Y[side] ?? 0);
  const o = slot * 16;
  out.fill(0, o, o + 16);
  out[o] = Math.abs(oz);
  out[o + 2] = Math.abs(ox);
  out[o + 5] = 1;
  out[o + 8] = -ox * strip;
  out[o + 10] = -oz * strip;
  out[o + 12] = x + ox / 2;
  out[o + 13] = y;
  out[o + 14] = z + oz / 2;
  out[o + 15] = 1;
}
