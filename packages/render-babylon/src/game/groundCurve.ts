// The curved ground (pure): how far each corner of the tile grid is moved aside when the
// ground is drawn, so that the edges of terraces, banks and kinds of ground run as smooth
// lines and not as stairs of right angles. Picture only: the simulation and the pointer
// ray keep the square tiles.
//
// - A corner on an edge line (a change of height or of kind) moves towards the middle of its
//   neighbours along that line, again and again, but never farther than `REACH`. Corners off
//   every line stay, so no tile is turned inside out.
// - The number of triangles does not change: the same corners stand elsewhere.
// - The signs of a tool in hand are drawn on the curved tile, so a bank never cuts one.
// - Corners of a tile that carries a road or a building stay on the grid ("pinned"), so what
//   is built never stands over an edge.

import { tileHash, type GroundField, type LayerLike } from "./groundMath.js";

/** Farthest a corner moves, in tiles. Below a half, so that corners never change places. */
const REACH = 0.4;
/** Rounds of smoothing: enough to straighten a stair of about five tiles a step. */
const ROUNDS = 24;
/** A small fixed unevenness of the edge lines, in tiles, so that long straight runs live. */
const UNEVEN = 0.16;

export interface GroundCurve {
  /** Offset of corner (x, y), 0..width by 0..height, as drawn now: tile units, x east, y south. */
  dx(x: number, y: number): number;
  dy(x: number, y: number): number;
  /** Takes the built tiles in a rectangle (inclusive) into account. True when a corner moved. */
  pin(isBuilt: (tile: number) => boolean, x0: number, y0: number, x1: number, y1: number): boolean;
}

export function createGroundCurve(field: GroundField, kinds: LayerLike): GroundCurve {
  const { width, height, steps } = field;
  const across = width + 1;
  const corners = across * (height + 1);
  const differ = (ax: number, ay: number, bx: number, by: number): boolean => {
    if (ax < 0 || ay < 0 || bx >= width || by >= height) return false;
    const a = ay * width + ax;
    const b = by * width + bx;
    return steps[a] !== steps[b] || kinds[a] !== kinds[b];
  };
  // Edge lines: `east[c]` when the grid line from corner c to the next corner east is one.
  const east = new Uint8Array(corners);
  const south = new Uint8Array(corners);
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const c = y * across + x;
      if (x < width && differ(x, y - 1, x, y)) east[c] = 1;
      if (y < height && differ(x - 1, y, x, y)) south[c] = 1;
    }
  }

  let fromX = new Float32Array(corners);
  let fromY = new Float32Array(corners);
  let toX = new Float32Array(corners);
  let toY = new Float32Array(corners);
  for (let round = 0; round < ROUNDS; round++) {
    for (let y = 0; y <= height; y++) {
      for (let x = 0; x <= width; x++) {
        const c = y * across + x;
        let sumX = 0;
        let sumY = 0;
        let lines = 0;
        const add = (n: number, stepX: number, stepY: number): void => {
          sumX += stepX + (fromX[n] ?? 0);
          sumY += stepY + (fromY[n] ?? 0);
          lines++;
        };
        if (east[c]) add(c + 1, 1, 0);
        if (x > 0 && east[c - 1]) add(c - 1, -1, 0);
        if (south[c]) add(c + across, 0, 1);
        if (y > 0 && south[c - across]) add(c - across, 0, -1);
        if (lines === 0) continue;
        let px = ((fromX[c] ?? 0) + sumX / lines) / 2;
        let py = ((fromY[c] ?? 0) + sumY / lines) / 2;
        // The map's own edge stays straight.
        if (x === 0 || x === width) px = 0;
        if (y === 0 || y === height) py = 0;
        const far = Math.hypot(px, py);
        if (far > REACH) {
          px *= REACH / far;
          py *= REACH / far;
        }
        toX[c] = px;
        toY[c] = py;
      }
    }
    [fromX, toX] = [toX, fromX];
    [fromY, toY] = [toY, fromY];
  }
  const freeX = fromX;
  const freeY = fromY;
  for (let y = 1; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const c = y * across + x;
      if (!east[c] && !east[c - 1] && !south[c] && !south[c - across]) continue;
      const px = (freeX[c] ?? 0) + (tileHash(x, y, 11) - 0.5) * UNEVEN;
      const py = (freeY[c] ?? 0) + (tileHash(x, y, 12) - 0.5) * UNEVEN;
      const share = Math.min(1, REACH / Math.max(REACH, Math.hypot(px, py)));
      freeX[c] = px * share;
      freeY[c] = py * share;
    }
  }

  const pinned = new Uint8Array(corners);
  const at = (from: Float32Array, x: number, y: number): number => {
    const c = y * across + x;
    return pinned[c] ? 0 : (from[c] ?? 0);
  };
  return {
    dx: (x, y) => at(freeX, x, y),
    dy: (x, y) => at(freeY, x, y),
    pin(isBuilt, x0, y0, x1, y1) {
      let moved = false;
      const built = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height && isBuilt(y * width + x);
      for (let y = Math.max(0, y0); y <= Math.min(height, y1 + 1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(width, x1 + 1); x++) {
          const c = y * across + x;
          const now = built(x - 1, y - 1) || built(x, y - 1) || built(x - 1, y) || built(x, y) ? 1 : 0;
          if (pinned[c] === now) continue;
          pinned[c] = now;
          if (freeX[c] !== 0 || freeY[c] !== 0) moved = true;
        }
      }
      return moved;
    },
  };
}

/** Large, quiet patches of lighter and darker ground, -1..1 at a tile, in place of a chequer of tiles. */
export function patchAt(x: number, y: number): number {
  const wave = (scale: number, salt: number): number => {
    const x0 = Math.floor(x / scale);
    const y0 = Math.floor(y / scale);
    const fx = x / scale - x0;
    const fy = y / scale - y0;
    const top = tileHash(x0, y0, salt) * (1 - fx) + tileHash(x0 + 1, y0, salt) * fx;
    const bottom = tileHash(x0, y0 + 1, salt) * (1 - fx) + tileHash(x0 + 1, y0 + 1, salt) * fx;
    return (top * (1 - fy) + bottom * fy) * 2 - 1;
  };
  return wave(7, 41) * 0.65 + wave(2.6, 42) * 0.35;
}

/**
 * A small sheet of smooth noise that repeats without a seam, four independent channels, 0..255
 * around 128. The ground shader reads it for ragged borders and quiet patches: one read costs a
 * phone far less than working the same noise out for every pixel.
 */
export function noiseSheet(size: number, cellsAcross: number): Uint8Array {
  const sheet = new Uint8Array(size * size * 4);
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  const octave = (px: number, py: number, cells: number, salt: number): number => {
    const x = (px / size) * cells;
    const y = (py / size) * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const value = (i: number, j: number): number => tileHash((x0 + i) % cells, (y0 + j) % cells, salt) * 2 - 1;
    return (value(0, 0) * (1 - fx) + value(1, 0) * fx) * (1 - fy) + (value(0, 1) * (1 - fx) + value(1, 1) * fx) * fy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      for (let channel = 0; channel < 4; channel++) {
        const value = octave(x, y, cellsAcross, 20 + channel) * 0.68 + octave(x, y, cellsAcross * 3, 30 + channel) * 0.32;
        sheet[(y * size + x) * 4 + channel] = Math.round(128 + value * 127);
      }
    }
  }
  return sheet;
}

/**
 * The bed under the water, smoothed for its colour only: 0..255 for 0..`BED_STEPS_MAX` height
 * steps, in every channel. A neighbour counts at most two steps apart, so that a high cliff
 * does not make the water at its foot look shallow.
 */
export const BED_STEPS_MAX = 32;
export function smoothBed(field: GroundField): Uint8Array {
  const { width, height, steps } = field;
  const bed = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const own = steps[y * width + x] ?? 0;
      let sum = 0;
      let weights = 0;
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          const tx = x + ox;
          const ty = y + oy;
          if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
          const weight = (3 - Math.abs(ox)) * (3 - Math.abs(oy));
          sum += Math.min(own + 2, Math.max(own - 2, steps[ty * width + tx] ?? 0)) * weight;
          weights += weight;
        }
      }
      bed.fill(Math.min(255, Math.round((sum / weights / BED_STEPS_MAX) * 255)), (y * width + x) * 4, (y * width + x) * 4 + 4);
    }
  }
  return bed;
}
