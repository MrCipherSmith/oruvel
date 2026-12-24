// Integer value noise (MAP-M3): random bytes on a lattice, joined by a cubic ease that is
// computed in whole numbers. No floating-point function is used, so a noise field is the
// same on every machine.
import { mix32 } from "./rng";

/** Lattice value 0..255 at an integer lattice point. */
function lattice(salt: number, ix: number, iy: number): number {
  return mix32(salt ^ Math.imul(ix, 0x27d4eb2f) ^ Math.imul(iy, 0x165667b1)) & 0xff;
}

/** Ease 3t^2 - 2t^3 for t = k / cell, as a weight 0..256. */
function ease(k: number, cell: number): number {
  return Math.floor((k * k * (3 * cell - 2 * k) * 256) / (cell * cell * cell));
}

/** Two-dimensional value noise, 0..255. `cell` is the lattice spacing in tiles. */
export function valueNoise2(salt: number, x: number, y: number, cell: number): number {
  const ix = Math.floor(x / cell);
  const iy = Math.floor(y / cell);
  const wx = ease(x - ix * cell, cell);
  const wy = ease(y - iy * cell, cell);
  const a = lattice(salt, ix, iy);
  const b = lattice(salt, ix + 1, iy);
  const c = lattice(salt, ix, iy + 1);
  const d = lattice(salt, ix + 1, iy + 1);
  const top = a * (256 - wx) + b * wx;
  const bottom = c * (256 - wx) + d * wx;
  return (top * (256 - wy) + bottom * wy) >> 16;
}

/** One-dimensional value noise, 0..255. */
export function valueNoise1(salt: number, v: number, cell: number): number {
  const iv = Math.floor(v / cell);
  const w = ease(v - iv * cell, cell);
  return (lattice(salt, iv, 0x5bd1) * (256 - w) + lattice(salt, iv + 1, 0x5bd1) * w) >> 8;
}

/**
 * Layered value noise, 0..255: one layer per cell size, each with half the weight of the
 * one before. The first cell size sets the size of the largest features.
 */
export function layeredNoise2(salt: number, x: number, y: number, cells: readonly number[]): number {
  let sum = 0;
  let total = 0;
  let weight = 1 << cells.length;
  for (let i = 0; i < cells.length; i++) {
    weight >>= 1;
    sum += valueNoise2(salt + Math.imul(i, 0x9e3779b1), x, y, cells[i] as number) * weight;
    total += weight;
  }
  return Math.floor(sum / total);
}
