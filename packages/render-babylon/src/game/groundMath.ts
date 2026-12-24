// Pure ground geometry of the game view: the tile-to-world mapping, the stepped height field,
// the pointer ray against it (REN-M8, REN-X2), dirty rectangles of a changed layer (REN-M10)
// and the choice of a path piece from a tile's four neighbours. No engine type and no DOM, so
// everything here runs in unit tests.
//
// Conventions
// - Tiles: `x` grows to the east, `y` grows to the SOUTH (the simulation names a footprint by
//   its north-west corner). Layers are row-major, `index = y * width + x`.
// - World: x = east, y = up, z = north, one tile = one unit (the kit's and the spike's frame).
//   Tile (x, y) covers world x in [x, x + 1] and z in [rows - y - 1, rows - y].
// - Heights: a tile is a flat terrace at `steps * heightStep`; between tiles of different
//   height stands a vertical riser. Flat pieces (paths, plots, buildings) therefore always sit
//   flush, and a tile goes under the water plane in one piece, as it does in the simulation.

import { pathPlacement, type PathPiece } from "@rc/asset-kit";

/** A readable integer layer (the simulation's typed arrays fit, and so do plain arrays). */
export interface LayerLike {
  readonly length: number;
  readonly [index: number]: number;
}

export interface GroundField {
  /** Tiles east-west. */
  readonly width: number;
  /** Tiles north-south. */
  readonly height: number;
  /** World units per height step. */
  readonly heightStep: number;
  /** Height steps per tile, row-major. */
  readonly steps: LayerLike;
}

/**
 * The surface is drawn this many height steps above the simulation's level. A tile whose
 * height equals the level counts as under water in the simulation, so the surface has to
 * stand a little above the tile's top to cover it.
 */
export const WATER_SURFACE_LIFT_STEPS = 0.35;

/** World x of the centre of a tile column (fractions allowed). */
export function worldX(tileX: number): number {
  return tileX + 0.5;
}

/** World z of the centre of a tile row (fractions allowed). */
export function worldZ(field: Pick<GroundField, "height">, tileY: number): number {
  return field.height - tileY - 0.5;
}

/** Height of a tile's top in world units; tiles outside the map read as 0. */
export function tileTop(field: GroundField, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= field.width || y >= field.height) {
    return 0;
  }
  return (field.steps[y * field.width + x] ?? 0) * field.heightStep;
}

/** Highest tile top under a footprint whose north-west corner is (x, y). */
export function footprintTop(field: GroundField, x: number, y: number, w: number, h: number): number {
  let top = 0;
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      top = Math.max(top, tileTop(field, tx, ty));
    }
  }
  return top;
}

/**
 * The level most tiles of a footprint lie on, in height steps, or -1 when all lie on one. Of two
 * levels with equally many tiles the lower one counts.
 */
export function mainLevel(field: GroundField, x: number, y: number, w: number, h: number): number {
  const counts = new Map<number, number>();
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) {
      if (tx < 0 || ty < 0 || tx >= field.width || ty >= field.height) continue;
      const level = field.steps[ty * field.width + tx] ?? 0;
      counts.set(level, (counts.get(level) ?? 0) + 1);
    }
  }
  if (counts.size < 2) return -1;
  let best = -1;
  let most = 0;
  for (const [level, count] of counts) {
    if (count > most || (count === most && level < best)) {
      best = level;
      most = count;
    }
  }
  return best;
}

export interface TileHit {
  x: number;
  y: number;
}

/**
 * The first tile a ray hits, walking the height field tile by tile (no mesh picking). The ray
 * starts at (ox, oy, oz) and runs along (dx, dy, dz), which must point downwards. A ray that
 * enters a tile's column below its top has hit the riser in front of it, which belongs to
 * that tile. Writes into `out` and returns true, or returns false when the ray misses the map.
 */
export function pickTile(field: GroundField, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, out: TileHit): boolean {
  if (!(dy < 0)) {
    return false;
  }
  const { width, height } = field;
  // Clip the ray to the map's box in x and z.
  let t0 = 0;
  let t1 = Number.POSITIVE_INFINITY;
  if (dx !== 0) {
    const a = (0 - ox) / dx;
    const b = (width - ox) / dx;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  } else if (ox < 0 || ox > width) {
    return false;
  }
  if (dz !== 0) {
    const a = (0 - oz) / dz;
    const b = (height - oz) / dz;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  } else if (oz < 0 || oz > height) {
    return false;
  }
  if (t0 > t1) {
    return false;
  }
  // Column and row in world cells; row r covers z in [r, r + 1] and is tile y = height - 1 - r.
  const startX = ox + dx * t0;
  const startZ = oz + dz * t0;
  let cx = Math.min(width - 1, Math.max(0, Math.floor(startX + (dx > 0 ? 1e-9 : dx < 0 ? -1e-9 : 0))));
  let cz = Math.min(height - 1, Math.max(0, Math.floor(startZ + (dz > 0 ? 1e-9 : dz < 0 ? -1e-9 : 0))));
  const stepX = dx > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const deltaX = dx !== 0 ? Math.abs(1 / dx) : Number.POSITIVE_INFINITY;
  const deltaZ = dz !== 0 ? Math.abs(1 / dz) : Number.POSITIVE_INFINITY;
  let nextX = dx !== 0 ? t0 + ((dx > 0 ? cx + 1 : cx) - startX) / dx : Number.POSITIVE_INFINITY;
  let nextZ = dz !== 0 ? t0 + ((dz > 0 ? cz + 1 : cz) - startZ) / dz : Number.POSITIVE_INFINITY;
  for (let guard = width + height + 2; guard > 0; guard--) {
    const exit = Math.min(nextX, nextZ, t1);
    const tileY = height - 1 - cz;
    const top = (field.steps[tileY * width + cx] ?? 0) * field.heightStep;
    // The ray only descends, so it is lowest in this column where it leaves it.
    if (oy + dy * exit <= top) {
      out.x = cx;
      out.y = tileY;
      return true;
    }
    if (exit >= t1) {
      return false;
    }
    if (nextX < nextZ) {
      cx += stepX;
      nextX += deltaX;
    } else {
      cz += stepZ;
      nextZ += deltaZ;
    }
    if (cx < 0 || cz < 0 || cx >= width || cz >= height) {
      return false;
    }
  }
  return false;
}

/** Inclusive tile rectangle; `x1 < x0` means empty. */
export interface TileRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function emptyRect(rect: TileRect): void {
  rect.x0 = 1;
  rect.y0 = 1;
  rect.x1 = 0;
  rect.y1 = 0;
}

export function rectIsEmpty(rect: TileRect): boolean {
  return rect.x1 < rect.x0 || rect.y1 < rect.y0;
}

/**
 * Copies one integer layer into one channel of an RGBA mirror (values above `maxValue` are
 * clamped, then scaled to 0..255) and reports the smallest rectangle that holds every texel
 * that changed. This is the only place that reads a whole layer; it is called when an event
 * or a new game day says the layer may have changed, never per frame (REN-M9).
 */
export function copyLayerToChannel(
  layer: LayerLike,
  width: number,
  height: number,
  mirror: Uint8Array,
  channel: number,
  maxValue: number,
  dirty: TileRect,
): void {
  emptyRect(dirty);
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  const scale = 255 / maxValue;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = y * width + x;
      const raw = layer[t] ?? 0;
      const value = Math.round((raw > maxValue ? maxValue : raw < 0 ? 0 : raw) * scale);
      const at = t * 4 + channel;
      if (mirror[at] !== value) {
        mirror[at] = value;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 >= x0) {
    dirty.x0 = x0;
    dirty.y0 = y0;
    dirty.x1 = x1;
    dirty.y1 = y1;
  }
}

/** Index of a path piece in `PATH_PIECE_ORDER`. */
export const PATH_PIECE_ORDER: readonly PathPiece[] = ["single", "end", "straight", "corner", "tee", "cross"];

export interface RoadPieceChoice {
  /** Index into `PATH_PIECE_ORDER`. */
  piece: number;
  /** Quarter turns in the view's sense (north towards east), 0 to 3. */
  turns: number;
}

/**
 * The path piece and its turn for a road tile, from the `road` layer around it. Any road kind
 * joins any other. The table itself is the asset kit's (`pathPlacement`), so pieces join the
 * way they were drawn. Kit pieces reach their first arm to the south in this view (the reader
 * mirrors the kit's +z), and the kit's positive turn takes south towards east, which is the
 * opposite of the view's turn sense.
 */
export function roadPieceAt(road: LayerLike, width: number, height: number, x: number, y: number, out: RoadPieceChoice): void {
  const has = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < width && ty < height && (road[ty * width + tx] ?? 0) !== 0;
  const placement = pathPlacement(has(x, y + 1), has(x + 1, y), has(x, y - 1), has(x - 1, y));
  out.piece = PATH_PIECE_ORDER.indexOf(placement.piece);
  out.turns = (4 - placement.rotY / 90) % 4;
}

/** A small fixed hash of a tile, 0 <= value < 1, for variants and turns of scattered props. */
export function tileHash(x: number, y: number, salt: number): number {
  let h = Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ------------------------------------------------------------ the highlight byte
//
// One byte of the ground-state texture says three things about a tile: which highlight it
// carries (a code, 0..7), whether the reach wash lies on it, and which placement mark it
// carries (0..MARK_MAX: where the tool in hand may stand). The code is stored times
// HIGHLIGHT_SCALE so that it survives the 0..1 texture read; the wash adds WASH_CODE codes;
// the mark is the remainder below HIGHLIGHT_SCALE. A mark is at most MARK_MAX, less than
// half the scale, so that "byte / scale, rounded" is still the code.

export const HIGHLIGHT_NONE = 0;
export const HIGHLIGHT_OK = 1;
export const HIGHLIGHT_BLOCKED = 2;
export const HIGHLIGHT_CLEAR = 3;
/** Allowed, with a warning (a building that will stand without the road it needs). */
export const HIGHLIGHT_WARN = 4;
/** A footprint refused because it lies on two levels: the tiles that are off its main level, and the rest of it. */
export const HIGHLIGHT_OFF_LEVEL = 5;
export const HIGHLIGHT_ON_LEVEL = 6;
export const HIGHLIGHT_SCALE = 16;
/** Codes from this one up mean "the same code, with the reach wash". */
export const WASH_CODE = 8;
/** The wash as a byte value. */
export const WASH_VALUE = WASH_CODE * HIGHLIGHT_SCALE;

/**
 * Placement marks: where the tool in hand may stand, and how well what is placed there
 * would work. MARK_GOOD: it may stand and will work (a well that finds water, a lot a well
 * serves, a plot every flood covers). MARK_FAIR: it may stand; something is still to come
 * (a lot a well could serve once dug, a plot this year's flood covers). MARK_POOR: it may
 * stand and will not work well as things are (a lot no well can reach, a plot above this
 * year's flood). MARK_ROAD_FIRST is added when the ground takes the kind but no road lies
 * near enough yet: the same sign, fainter.
 */
export const MARK_NONE = 0;
export const MARK_GOOD = 1;
export const MARK_FAIR = 2;
export const MARK_POOR = 3;
export const MARK_ROAD_FIRST = 4;
export const MARK_MAX = MARK_POOR + MARK_ROAD_FIRST;

/** The byte for a new highlight code on a tile that holds `old`: the wash and the mark stay as they were. */
export function highlightByte(old: number, code: number): number {
  return (old >= WASH_VALUE ? WASH_VALUE : 0) + (code % WASH_CODE) * HIGHLIGHT_SCALE + (old % HIGHLIGHT_SCALE);
}

/** The byte for a new placement mark on a tile that holds `old`: the highlight and the wash stay as they were. */
export function markByte(old: number, mark: number): number {
  return old - (old % HIGHLIGHT_SCALE) + (mark < 0 ? 0 : mark > MARK_MAX ? MARK_MAX : mark);
}
