// What four trades of the second town carry (pure): the great white jars of the water carrier, the healer's basket of
// herbs and her bowl, the mender's ladder and pail of clay, the reckoner's rack of counting cords. Made by code like the
// rest of the figures, in palette colours, after the buildings these people come out of and nothing else. Each is the one
// large shape its bearer is known by from every side; all but the jars, the pail and the bowl sit fast on the back or the shoulder.
//
// Places are in body heights, in the frame of the standing figure: x to its right, y up, z ahead.

import type { FigureMeasures } from "@rc/content";

import type { SourceGeometry } from "../instanceSet.js";
import { Builder, only, ring, type Point, type RingVertex, type Weight } from "./builder.js";
import { plain } from "./wear.js";

const STILL: Weight = only(0);
/** Where what is on a back is fastened: the origin of the basket and of the rack, between the shoulder blades. */
export const ON_BACK = { y: 0.6, z: -0.14 } as const;

/** What was built in the frame of the figure, seen from where it is fastened. */
function fromBack(b: Builder): SourceGeometry {
  const built = plain(b);
  return { ...built, positions: built.positions.map((v, i) => v - (i % 3 === 1 ? ON_BACK.y : i % 3 === 2 ? ON_BACK.z : 0)) };
}
const level = (sides: number, y: number, r: number, x = 0, z = 0): RingVertex[] => ring(sides, x, y, z, r, r, STILL);

/** A square bar between two points, `wide` across and `thick` along `flat`, a direction square to it. The ends are closed. */
function bar(b: Builder, from: Point, to: Point, wide: number, thick: number, flat: Point, color: string, ends = true): void {
  const along: Point = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const cross: Point = [along[1] * flat[2] - along[2] * flat[1], along[2] * flat[0] - along[0] * flat[2], along[0] * flat[1] - along[1] * flat[0]];
  const length = Math.hypot(...cross) || 1;
  const side: Point = [cross[0] / length, cross[1] / length, cross[2] / length];
  const at = (end: Point, s: number, f: number): RingVertex => ({
    at: [0, 1, 2].map((k) => (end[k] ?? 0) + ((side[k] ?? 0) * s * wide) / 2 + ((flat[k] ?? 0) * f * thick) / 2) as unknown as Point, weight: STILL,
  });
  const back = (d: Point): Point => [-d[0], -d[1], -d[2]];
  for (const s of [-1, 1]) {
    b.faceToward([at(from, s, -1), at(from, s, 1), at(to, s, 1), at(to, s, -1)], s > 0 ? side : back(side), color, 0);
    b.faceToward([at(from, -1, s), at(from, 1, s), at(to, 1, s), at(to, -1, s)], s > 0 ? flat : back(flat), color, 0);
  }
  if (!ends) return;
  for (const [end, out] of [[from, back(along)], [to, along]] as const) b.faceToward([at(end, -1, -1), at(end, 1, -1), at(end, 1, 1), at(end, -1, 1)], out, color, 0);
}

/** A jar as wide as its bearer's chest, whitewashed, with a band and an open mouth full of water. It hangs by a cord from the origin, its foot `drop` below. */
export function greatJar(colors: { readonly clay: string; readonly band: string; readonly water: string; readonly cord: string }, drop: number): SourceGeometry {
  const b = new Builder();
  const at = (y: number, r: number): RingVertex[] => level(8, y - drop, r);
  const [foot, belly, shoulder, neck, lip] = [at(0, 0.08), at(0.13, 0.172), at(0.235, 0.166), at(0.315, 0.1), at(0.355, 0.122)];
  const wall = b.group();
  b.lid(foot, colors.clay, false, 0);
  b.sleeve(belly, foot, () => colors.clay, wall);
  b.sleeve(shoulder, belly, () => colors.band, 0);
  b.sleeve(neck, shoulder, () => colors.clay, wall);
  b.sleeve(lip, neck, () => colors.clay, 0);
  b.lid(at(0.348, 0.113), colors.water, true, 0);
  for (const x of [-0.11, 0.11]) bar(b, [x, 0.335 - drop, 0], [0, 0, 0], 0.014, 0.014, [0, 0, 1], colors.cord, false);
  return plain(b);
}

/** The pole of the great jars, longer and thicker than a household's. */
export function longYoke(half: number, wood: string, end: string): SourceGeometry {
  const b = new Builder();
  b.block([-half, -0.018, -0.022], [half, 0.018, 0.022], wood, STILL);
  for (const side of [-1, 1]) b.block([side * half - 0.024, -0.026, -0.03], [side * half + 0.024, 0.026, 0.03], end, STILL);
  return plain(b);
}

/** Two straps from the top of what is on the back over the shoulders and down the chest. */
function straps(b: Builder, m: FigureMeasures, back: number, color: string): void {
  for (const side of [-1, 1]) {
    const x = side * 0.115;
    bar(b, [x, m.shoulder + 0.05, back], [x, m.shoulder + 0.044, 0.07], 0.036, 0.014, [0, 1, 0], color, false);
    bar(b, [x, m.shoulder + 0.044, 0.07], [x, m.waist + 0.05, 0.128], 0.036, 0.014, [0, 0.2, 1], color, false);
  }
}

/** The healer's back basket: woven, wider above, and out of it a bush of herbs higher than her shoulders, in two greens with some flowers. */
export function herbBasket(m: FigureMeasures, colors: { readonly reed: string; readonly rim: string; readonly strap: string; readonly leaf: string; readonly young: string; readonly bloom: string }): SourceGeometry {
  const b = new Builder();
  const z = -0.25;
  const at = (y: number, r: number): RingVertex[] => ring(8, 0, y, z, r, r * 0.8, STILL, 1.2);
  const [foot, rim, lip] = [at(0.36, 0.125), at(0.64, 0.19), at(0.675, 0.2)];
  b.lid(foot, colors.reed, false, 0);
  b.sleeve(rim, foot, (side) => (side % 2 === 0 ? colors.reed : colors.rim), -1);
  b.sleeve(lip, rim, () => colors.rim, 0);
  // Round tufts, large enough to be one bush from afar and several from near.
  const tuft = (x: number, y: number, dz: number, r: number, color: string): void => {
    const g = b.group();
    const [low, mid, top] = [level(6, y - r * 0.8, r * 0.6, x, z + dz), level(6, y, r, x, z + dz), level(6, y + r * 0.72, r * 0.52, x, z + dz)];
    b.sleeve(mid, low, () => color, g);
    b.sleeve(top, mid, () => color, g);
    b.lid(top, color, true, g);
  };
  tuft(-0.165, 0.77, 0.02, 0.145, colors.leaf);
  tuft(0.17, 0.79, 0, 0.145, colors.young);
  tuft(0.01, 0.84, -0.06, 0.15, colors.leaf);
  tuft(-0.2, 0.915, -0.03, 0.055, colors.bloom);
  tuft(0.15, 0.945, -0.05, 0.055, colors.bloom);
  tuft(-0.02, 0.995, -0.1, 0.05, colors.bloom);
  straps(b, m, z + 0.12, colors.strap);
  return fromBack(b);
}

/** A whitewashed bowl with something green in it, as wide as two hands. */
export function healersBowl(clay: string, drink: string): SourceGeometry {
  const b = new Builder();
  const [lip, foot] = [level(7, 0.062, 0.082), level(7, -0.004, 0.042)];
  b.sleeve(lip, foot, () => clay, 0);
  b.lid(foot, clay, false, 0);
  b.lid(level(7, 0.05, 0.074), drink, true, 0);
  return plain(b);
}

/** The mender's ladder, half again as long as its bearer. The origin is the hand that holds its inner rail; it lies on the right shoulder and rises behind. */
export function shoulderLadder(rail: string, rung: string): SourceGeometry {
  const b = new Builder();
  const [ahead, behind, rise, width, roll] = [0.3, 1.08, 0.36, 0.29, 0.6];
  // Along the ladder, across it from the inner rail outwards and down, and square to both.
  const u: Point = [0, Math.sin(rise), -Math.cos(rise)];
  const v: Point = [Math.cos(roll), -Math.sin(roll) * Math.cos(rise), -Math.sin(roll) * Math.sin(rise)];
  const n: Point = [Math.sin(roll), Math.cos(roll) * Math.cos(rise), Math.cos(roll) * Math.sin(rise)];
  const at = (along: number, across: number): Point => [u[0] * along + v[0] * across, u[1] * along + v[1] * across, u[2] * along + v[2] * across];
  for (const across of [0, width]) bar(b, at(-ahead, across), at(behind, across), 0.056, 0.05, n, rail);
  const rungs = 5;
  for (let i = 0; i < rungs; i++) {
    const along = -ahead + ((i + 0.5) / rungs) * (ahead + behind);
    bar(b, at(along, 0.02), at(along, width - 0.02), 0.054, 0.034, n, rung, false);
  }
  return plain(b);
}

/** A pail of wet clay that hangs from the hand at the origin, its foot `drop` below, a wooden float stuck in it. */
export function clayPail(colors: { readonly wood: string; readonly rim: string; readonly clay: string }, drop: number): SourceGeometry {
  const b = new Builder();
  const [foot, rim] = [level(6, -drop, 0.075), level(6, -0.05, 0.1)];
  b.lid(foot, colors.wood, false, 0);
  b.sleeve(rim, foot, () => colors.wood, 0);
  b.lid(level(6, -0.058, 0.09), colors.clay, true, 0);
  for (const x of [-0.092, 0.092]) bar(b, [x, -0.05, 0], [0, 0.004, 0], 0.014, 0.014, [0, 0, 1], colors.rim, false);
  return plain(b);
}

/** The reckoner's rack: a light frame on the back, wider than the shoulders and higher than the head, with the town's cords hung from its beam and copper rings tied into them. */
export function cordFrame(m: FigureMeasures, colors: { readonly wood: string; readonly cords: readonly string[]; readonly ring: string; readonly strap: string }): SourceGeometry {
  const b = new Builder();
  const [z, half, top, foot] = [-0.2, 0.33, 1.15, 0.38];
  for (const side of [-1, 1]) b.block([side * (half - 0.05) - 0.025, foot, z - 0.022], [side * (half - 0.05) + 0.025, top, z + 0.022], colors.wood, STILL, ["+y"]);
  b.block([-half, top - 0.03, z - 0.034], [half, top + 0.032, z + 0.034], colors.wood, STILL);
  const hung: readonly (readonly [length: number, rings: readonly number[]])[] = [[0.6, [0.2, 0.46]], [0.74, [0.34, 0.63]], [0.54, [0.16, 0.41]], [0.68, [0.28, 0.55]]];
  hung.forEach(([length, rings], i) => {
    const x = (i - (hung.length - 1) / 2) * 0.126;
    const at = z - 0.036;
    b.block([x - 0.026, top - length, at - 0.012], [x + 0.026, top, at + 0.012], colors.cords[i % colors.cords.length] ?? colors.wood, STILL, ["+y"]);
    for (const down of rings) b.block([x - 0.048, top - down - 0.036, at - 0.034], [x + 0.048, top - down + 0.036, at + 0.03], colors.ring, STILL);
  });
  straps(b, m, z, colors.strap);
  return fromBack(b);
}
