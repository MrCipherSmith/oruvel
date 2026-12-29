// The parts of a hippo and its pen (pure; D_hippo_pen), made by code like the figures and in palette colours: a barrel of a
// trunk, a head whose muzzle is wider than its brow, a jaw that opens, one leg for all four; and a fence of
// poles about trodden mud with a pool in it. Each part of the animal has its joint at the origin (`hippoPose.ts`).

import { Builder, only, ring, type RingVertex } from "./figure/builder.js";
import { plain } from "./figure/wear.js";
import type { SourceGeometry } from "./instanceSet.js";
import { slotHex } from "./look.js";

const STILL = only(0);
const [HIDE, BELLY, DARK, EYE, MOUTH, TOOTH] = [slotHex("granite_dark"), slotHex("granite_pink"), slotHex("opening_dark"), slotHex("hair_dark"), slotHex("blossom_pink"), slotHex("lime_wash")];

/** A ring that stands upright across the length of the animal: its middle at (0, y, z). */
function hoop(sides: number, y: number, z: number, wide: number, tall: number, square = 1): RingVertex[] {
  return ring(sides, 0, 0, 0, wide, tall, STILL, square).map(({ at, weight }) => ({ at: [at[0], y - at[2], z], weight }));
}

/** Joins hoops from the front one to the last and closes both ends; the lower sides may have a colour of their own. */
function tube(b: Builder, hoops: readonly RingVertex[][], back: string, under = back): void {
  const group = b.group();
  const [first, last] = [hoops[0], hoops[hoops.length - 1]];
  if (first === undefined || last === undefined) return;
  const middle = (loop: readonly RingVertex[]): number => loop.reduce((sum, { at }) => sum + at[1], 0) / loop.length;
  for (let i = 1; i < hoops.length; i++) {
    const [ahead, behind] = [hoops[i - 1] ?? [], hoops[i] ?? []];
    const low = middle(ahead);
    const reach = Math.max(...ahead.map(({ at }) => at[1])) - low;
    b.sleeve(ahead, behind, (side) => {
      const y = ((ahead[side]?.at[1] ?? 0) + (ahead[(side + 1) % ahead.length]?.at[1] ?? 0)) / 2;
      return y < low - reach * 0.55 ? under : back;
    }, group);
  }
  b.lid(first, back, true, group);
  b.lid(last, back, false, group);
}

function knob(b: Builder, x: number, y: number, z: number, r: number, tall: number, color: string): void {
  const level = (share: number, wide: number): RingVertex[] => ring(6, x, y + tall * share, z, r * wide, r * wide, STILL);
  const group = b.group();
  const [top, middle, foot] = [level(1, 0.55), level(0.55, 1), level(0, 0.9)];
  b.lid(top, color, true, group);
  b.sleeve(top, middle, () => color, group);
  b.sleeve(middle, foot, () => color, group);
}

export function hippoBody(): SourceGeometry {
  const b = new Builder();
  tube(b, [
    hoop(12, 0.39, 0.37, 0.13, 0.13), hoop(12, 0.38, 0.29, 0.21, 0.2), hoop(12, 0.36, 0.12, 0.265, 0.235), hoop(12, 0.35, -0.08, 0.285, 0.25),
    hoop(12, 0.36, -0.26, 0.255, 0.235), hoop(12, 0.38, -0.39, 0.17, 0.165), hoop(12, 0.39, -0.44, 0.08, 0.08),
  ], HIDE, BELLY);
  // The tail: a short stub that hangs.
  b.block([-0.018, 0.29, -0.475], [0.018, 0.44, -0.435], HIDE, STILL);
  return plain(b);
}

export function hippoHead(): SourceGeometry {
  const b = new Builder();
  tube(b, [
    hoop(12, 0.0, 0.42, 0.12, 0.06), hoop(12, 0.0, 0.39, 0.175, 0.095, 1.3), hoop(12, 0.01, 0.3, 0.18, 0.1, 1.2), hoop(12, 0.035, 0.18, 0.135, 0.1), hoop(12, 0.045, 0.06, 0.155, 0.13), hoop(12, 0.02, -0.07, 0.12, 0.12),
  ], HIDE, MOUTH);
  for (const side of [-1, 1]) {
    // Ears, eyes on their bumps, nostrils, and the two large teeth.
    knob(b, side * 0.115, 0.13, 0.0, 0.034, 0.085, HIDE);
    knob(b, side * 0.115, 0.17, 0.018, 0.02, 0.035, MOUTH);
    knob(b, side * 0.085, 0.115, 0.13, 0.042, 0.06, HIDE);
    b.block([side * 0.118 - 0.014, 0.13, 0.135], [side * 0.118 + 0.014, 0.166, 0.17], EYE, STILL);
    knob(b, side * 0.075, 0.08, 0.35, 0.034, 0.03, HIDE);
    b.block([side * 0.075 - 0.016, 0.105, 0.34], [side * 0.075 + 0.016, 0.115, 0.37], DARK, STILL);
    b.block([side * 0.1 - 0.018, -0.125, 0.33], [side * 0.1 + 0.018, -0.06, 0.366], TOOTH, STILL);
  }
  return plain(b);
}

export function hippoJaw(): SourceGeometry {
  const b = new Builder();
  const slab = (z: number, wide: number): RingVertex[] => hoop(8, -0.045, z, wide, 0.038, 1.6);
  tube(b, [slab(0.325, 0.12), slab(0.3, 0.155), slab(0.16, 0.14), slab(0, 0.11)], BELLY);
  b.block([-0.1, -0.012, 0.05], [0.1, -0.003, 0.29], MOUTH, STILL);
  for (const side of [-1, 1]) b.block([side * 0.06 - 0.016, -0.01, 0.27], [side * 0.06 + 0.016, 0.05, 0.3], TOOTH, STILL);
  return plain(b);
}

export function hippoLeg(): SourceGeometry {
  const b = new Builder();
  const level = (y: number, r: number): RingVertex[] => ring(8, 0, y, 0, r, r, STILL);
  const group = b.group();
  const [top, knee, foot, sole] = [level(0.08, 0.075), level(-0.08, 0.078), level(-0.15, 0.07), level(-0.2, 0.09)];
  b.lid(top, HIDE, true, group);
  b.sleeve(top, knee, () => HIDE, group);
  b.sleeve(knee, foot, () => HIDE, group);
  b.sleeve(foot, sole, () => DARK, 0);
  b.lid(sole, DARK, false, 0);
  return plain(b);
}

/** Middle and size of the pool, from the middle of a pen of three tiles: in its north-east corner. */
export const POOL = { x: 0.62, z: 0.62, r: 0.62 } as const;
/** The fence stands so far inside the pen's edge. */
const INSET = 0.12;

/** Its middle at the origin, on the ground. */
export function hippoPenGround(side: number): SourceGeometry {
  const b = new Builder();
  const edge = side / 2 - INSET;
  const flat = (points: readonly (readonly [number, number])[], y: number, color: string): void =>
    b.faceToward(points.map(([x, z]) => ({ at: [x, y, z], weight: STILL })), [0, 1, 0], color, 0);
  const around = (x: number, z: number, r: number, sides: number, wobble: number): [number, number][] =>
    Array.from({ length: sides }, (_, i) => {
      const angle = (i / sides) * Math.PI * 2;
      const far = r * (1 + wobble * Math.sin(i * 2.4));
      return [x + Math.cos(angle) * far, z + Math.sin(angle) * far];
    });
  flat([[-edge, -edge], [edge, -edge], [edge, edge], [-edge, edge]], 0.012, slotHex("soil_dry"));
  flat(around(-0.1, -0.1, 1.02, 14, 0.09), 0.018, slotHex("packed_earth"));
  // The pool: a low rim of wet earth, the water inside it over the ground.
  const rim = (y: number, r: number): RingVertex[] => ring(14, POOL.x, y, POOL.z, r, r, STILL);
  const [inner, crest, outer] = [rim(0.045, POOL.r - 0.05), rim(0.065, POOL.r), rim(0, POOL.r + 0.09)];
  b.sleeve(inner, crest, () => slotHex("soil_wet"), 0);
  b.sleeve(crest, outer, () => slotHex("soil_wet"), 0);
  b.lid(inner, slotHex("river_clear"), true, 0);
  const pole = (x: number, z: number, tall: number): void => {
    const level = (y: number, r: number): RingVertex[] => ring(5, x, y, z, r, r, STILL);
    const top = level(tall, 0.036);
    b.lid(top, slotHex("wood_warm"), true, 0);
    b.sleeve(top, level(0, 0.042), () => slotHex("wood_dark"), 0);
  };
  const posts = side * 2;
  for (let i = 0; i < posts; i++) {
    const along = -edge + (i / posts) * edge * 2;
    const tall = i === 0 ? 0.46 : 0.36;
    pole(along, -edge, tall);
    pole(edge, along, tall);
    pole(-along, edge, tall);
    pole(-edge, -along, tall);
  }
  for (const y of [0.13, 0.27]) {
    for (const s of [-1, 1]) {
      b.block([-edge, y, s * edge - 0.016], [edge, y + 0.04, s * edge + 0.016], slotHex("wood_warm"), STILL);
      b.block([s * edge - 0.016, y, -edge], [s * edge + 0.016, y + 0.04, edge], slotHex("wood_warm"), STILL);
    }
  }
  return plain(b);
}
