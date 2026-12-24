// The boat on the title's river, built in code: a long hull with raised ends, a mast and a sail.

import type { KitModel } from "./kitModel";
import { MODEL_FLOATS } from "./kitModel";
import { linear, type Rgb } from "./paletteColours";
import { cross, normalise, type Vec3 } from "./sceneMaths";

export function boatModel(wood: Rgb, light: Rgb, cloth: Rgb): KitModel {
  const rows: number[] = [];
  const indices: number[] = [];
  const quad = (points: readonly Vec3[], colour: Rgb): void => {
    const [a, b, c] = points;
    if (a === undefined || b === undefined || c === undefined) return;
    const n = normalise(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const first = rows.length / MODEL_FLOATS;
    for (const p of points) rows.push(...p, ...n, ...linear(colour));
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const steps = 9;
  const rib = (i: number): { x: number; top: number; low: number; w: number } => {
    const t = (i / steps) * 2 - 1;
    return { x: t * 1.35, top: 0.2 + 0.5 * Math.abs(t) ** 3.2, low: -0.08 + 0.46 * Math.abs(t) ** 3.6, w: 0.3 * (1 - Math.abs(t) ** 2.6) + 0.02 };
  };
  for (let i = 0; i < steps; i++) {
    const a = rib(i);
    const b = rib(i + 1);
    for (const side of [1, -1]) {
      quad([[a.x, a.low, side * a.w * 0.5], [b.x, b.low, side * b.w * 0.5], [b.x, b.top, side * b.w], [a.x, a.top, side * a.w]], wood);
      quad([[a.x, a.top - 0.05, side * a.w * 1.03], [b.x, b.top - 0.05, side * b.w * 1.03], [b.x, b.top + 0.02, side * b.w * 1.03], [a.x, a.top + 0.02, side * a.w * 1.03]], light);
    }
    quad([[a.x, a.low + 0.12, -a.w * 0.8], [b.x, b.low + 0.12, -b.w * 0.8], [b.x, b.low + 0.12, b.w * 0.8], [a.x, a.low + 0.12, a.w * 0.8]], light);
  }
  const post = (x: number, y0: number, y1: number, r: number, colour: Rgb): void => {
    quad([[x - r, y0, r], [x + r, y0, r], [x + r, y1, r], [x - r, y1, r]], colour);
    quad([[x - r, y0, -r], [x + r, y0, -r], [x + r, y1, -r], [x - r, y1, -r]], colour);
    quad([[x + r, y0, -r], [x + r, y0, r], [x + r, y1, r], [x + r, y1, -r]], colour);
    quad([[x - r, y0, -r], [x - r, y0, r], [x - r, y1, r], [x - r, y1, -r]], colour);
  };
  post(0.12, 0, 1.75, 0.022, wood);
  // The sail: a bellied sheet, narrow above and wide below.
  const sail = 7;
  for (let i = 0; i < sail; i++) {
    const at = (k: number): { x: number; z: number } => ({ x: 0.12 + ((k / sail) * 2 - 1) * 0.62, z: 0.05 + 0.16 * (1 - ((k / sail) * 2 - 1) ** 2) });
    const a = at(i);
    const b = at(i + 1);
    const narrow = (x: number): number => 0.12 + (x - 0.12) * 0.72;
    quad([[a.x, 0.55, a.z], [b.x, 0.55, b.z], [narrow(b.x), 1.66, b.z * 0.4], [narrow(a.x), 1.66, a.z * 0.4]], cloth);
  }
  return { vertices: new Float32Array(rows), indices: new Uint32Array(indices) };
}

/** Where the boat lies at a time, in seconds. */
export function boatPlace(time: number): { x: number; y: number; z: number; size: number; turn: number; light: number; sway: number } {
  return { x: 1.5 + Math.sin(time * 0.03) * 0.6, y: -0.04 + Math.sin(time * 0.9) * 0.02, z: -7, size: 1.05, turn: 0.85 + Math.sin(time * 0.05) * 0.06, light: -1, sway: 0 };
}
