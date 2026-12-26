// What the guests from far lands have with them (pure; docs/design/far-guests.md): the lamp of horn, the wide flat
// hat of bark, the seed that has begun to grow, the cup of bark, and the cloth each people lays on the ground where it
// waits. Made here by code like the rest of the figures, in palette colours, after the project's own sheet alone.

import type { FigureMeasures } from "@rc/content";

import type { SourceGeometry } from "../instanceSet.js";
import { bent, Builder, only, ring, type RingVertex, type Weight } from "./builder.js";
import { plain } from "./wear.js";

const STILL: Weight = only(0);

/** Hangs from the hand at the origin, its foot `drop` below: a bow of cord, a dark lid, a pane of horn that is lightest in its middle, a dark foot. */
export function handLamp(colors: { readonly frame: string; readonly horn: string; readonly light: string; readonly cord: string }, drop: number): SourceGeometry {
  const b = new Builder();
  const level = (y: number, r: number): RingVertex[] => ring(6, 0, y, 0, r, r, STILL);
  const [peak, lid, top] = [level(-0.045, 0.022), level(-0.085, 0.076), level(-0.092, 0.06)];
  const [high, low, foot, end] = [level(-0.125, 0.064), level(-0.175, 0.064), level(-0.212, 0.06), level(-drop, 0.074)];
  b.lid(peak, colors.frame, true, 0);
  b.sleeve(peak, lid, () => colors.frame, 0);
  b.sleeve(lid, top, () => colors.frame, 0);
  b.sleeve(top, high, () => colors.horn, 0);
  b.sleeve(high, low, () => colors.light, 0);
  b.sleeve(low, foot, () => colors.horn, 0);
  b.sleeve(foot, end, () => colors.frame, 0);
  b.lid(end, colors.frame, false, 0);
  for (const x of [-0.022, 0.022]) b.block([x - 0.006, -0.05, -0.006], [x + 0.006, 0.006, 0.006], colors.cord, STILL, ["-y"]);
  return plain(b);
}

/** The hat of the Dorruvan: a flat round of broad strips of bark laid over and under each other, wider than the shoulders, with a step no higher than the head needs; the ends of the strips stand out at its edge. */
export function barkHat(m: FigureMeasures, strip: string, other: string, under: string): SourceGeometry {
  const b = new Builder();
  const sides = 14;
  const wide = m.headWide * 2.35;
  const level = (y: number, r: number, ends = 0): RingVertex[] => {
    let i = 0;
    return bent(ring(sides, 0, y, -0.004, r, r, STILL), (x, h, z) => {
      const out = i++ % 2 === 0 ? 1 - ends : 1;
      return [x * out, h, z * out];
    });
  };
  const [middle, top, foot, half, brim, edge] = [level(1.036, 0.07), level(1.03, 0.15), level(0.985, 0.172), level(0.965, wide * 0.72), level(0.935, wide, 0.11), level(0.91, wide * 0.99, 0.11)];
  const weave = (band: number) => (side: number): string => ((side + band) % 2 === 0 ? strip : other);
  b.lid(middle, other, true, 0);
  b.sleeve(middle, top, weave(1), -1);
  b.sleeve(top, foot, () => under, -1);
  b.sleeve(foot, half, weave(0), -1);
  b.sleeve(half, brim, weave(1), -1);
  b.sleeve(brim, edge, () => under, 0);
  b.lid(edge, under, false, 0);
  return plain(b);
}

/** A seed as large as the palm, two leaves out of it. */
export function sproutInHand(seed: string, leaf: string): SourceGeometry {
  const b = new Builder();
  const level = (y: number, r: number): RingVertex[] => ring(5, 0, y, 0, r, r, STILL);
  const [top, middle, foot] = [level(0.036, 0.014), level(0.012, 0.036), level(-0.012, 0.014)];
  b.sleeve(top, middle, () => seed, 0);
  b.sleeve(middle, foot, () => seed, 0);
  b.lid(foot, seed, false, 0);
  for (const side of [-1, 1]) {
    const at = (x: number, y: number, z: number): RingVertex => ({ at: [side * x, y, z], weight: STILL });
    const shape = [at(0, 0.02, 0), at(0.05, 0.1, -0.034), at(0.115, 0.125, 0), at(0.055, 0.085, 0.036)];
    b.faceToward(shape, [0, 1, 0], leaf, 0);
    b.faceToward(shape, [0, -1, 0], leaf, 0);
  }
  return plain(b);
}

/** A cup folded of birch bark, a dark stroke round it, with water in it. */
export function barkCup(bark: string, stroke: string, water: string): SourceGeometry {
  const b = new Builder();
  const level = (y: number, r: number): RingVertex[] => ring(6, 0, y, 0, r, r, STILL);
  const [lip, high, low, foot] = [level(0.07, 0.052), level(0.036, 0.046), level(0.02, 0.043), level(-0.012, 0.036)];
  b.sleeve(lip, high, () => bark, 0);
  b.sleeve(high, low, () => stroke, 0);
  b.sleeve(low, foot, () => bark, 0);
  b.lid(foot, bark, false, 0);
  b.lid(level(0.058, 0.05), water, true, 0);
  return plain(b);
}

/** Half the length of the cloth to either side and half its depth, in heights of an adult: room for two who stand side by side. */
const CLOTH = { long: 0.6, deep: 0.36, lift: 0.009 } as const;

/** A cloth on the ground: a border, a field, and two narrow stripes across it. */
export function groundCloth(border: string, field: string, stripe: string): SourceGeometry {
  const b = new Builder();
  const { long, deep, lift } = CLOTH;
  const [edge, narrow] = [0.045, 0.028];
  const lay = (x0: number, x1: number, z0: number, z1: number, color: string): void => {
    const at = (x: number, z: number): RingVertex => ({ at: [x, lift, z], weight: STILL });
    b.faceToward([at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)], [0, 1, 0], color, 0);
  };
  for (const side of [-1, 1]) {
    lay(-long, long, Math.min(side * deep, side * (deep - edge)), Math.max(side * deep, side * (deep - edge)), border);
    lay(Math.min(side * long, side * (long - edge)), Math.max(side * long, side * (long - edge)), edge - deep, deep - edge, border);
  }
  const inside = deep - edge;
  let x = edge - long;
  for (const middle of [-long * 0.62, long * 0.62]) {
    lay(x, middle - narrow, -inside, inside, field);
    lay(middle - narrow, middle + narrow, -inside, inside, stripe);
    x = middle + narrow;
  }
  lay(x, long - edge, -inside, inside, field);
  return plain(b);
}
