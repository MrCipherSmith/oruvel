// Shared helpers for part functions, and the part definition type.
//
// Local frame of every part: +Y up, base on y = 0, centred on the origin in X and Z unless the
// part's doc says otherwise, front towards +Z. Dimensions are in world units (1 = one tile).
// Parts never draw a face that lies on the ground looking down.

import { Soup, type Vec3 } from "../geometry.js";
import type { SlotName } from "../palette.js";
import type { Rng } from "../rng.js";

export interface ParamSpec {
  readonly min: number;
  readonly max: number;
  readonly def: number;
  /** Whole numbers only (counts and 0/1 switches). */
  readonly int?: boolean;
  readonly doc: string;
}

export interface PartDef {
  readonly name: string;
  readonly doc: string;
  readonly params: Readonly<Record<string, ParamSpec>>;
  /** Colour roles of the part and the palette slot each uses by default. */
  readonly slots: Readonly<Record<string, SlotName>>;
  /** `p` and `s` are complete and validated: every declared key is present. */
  build(p: Readonly<Record<string, number>>, s: Readonly<Record<string, number>>, rng: Rng): Soup;
}

export function definePart<P extends Record<string, ParamSpec>, S extends Record<string, SlotName>>(def: {
  name: string;
  doc: string;
  params: P;
  slots: S;
  build(p: { readonly [K in keyof P]: number }, s: { readonly [K in keyof S]: number }, rng: Rng): Soup;
}): PartDef {
  return def as unknown as PartDef;
}

/** Four corners of an axis-aligned rectangle at height y, in the ring order `sides` expects. */
export function rectRing(x0: number, x1: number, z0: number, z1: number, y: number): Vec3[] {
  return [[x1, y, z1], [x0, y, z1], [x0, y, z0], [x1, y, z0]];
}

/** A regular ring of `segs` points of radius r at height y, centred on (cx, cz). */
export function circleRing(r: number, y: number, segs: number, cx = 0, cz = 0, phase = 0): Vec3[] {
  const ring: Vec3[] = [];
  for (let i = 0; i < segs; i++) {
    const a = phase + (i / segs) * Math.PI * 2;
    ring.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
  }
  return ring;
}

function at(ring: readonly Vec3[], i: number): Vec3 {
  const p = ring[i % ring.length];
  if (p === undefined) throw new Error("Empty ring");
  return p;
}

/** Outward-facing side faces between a lower and an upper ring with the same point count. */
export function sides(soup: Soup, lower: readonly Vec3[], upper: readonly Vec3[], slot: number, smooth = 0): void {
  for (let i = 0; i < lower.length; i++) {
    soup.poly([at(lower, i), at(upper, i), at(upper, i + 1), at(lower, i + 1)], slot, smooth);
  }
}

/** Inward-facing side faces (the inside of a ring wall or parapet). */
export function sidesInward(soup: Soup, lower: readonly Vec3[], upper: readonly Vec3[], slot: number, smooth = 0): void {
  for (let i = 0; i < lower.length; i++) {
    soup.poly([at(lower, i + 1), at(upper, i + 1), at(upper, i), at(lower, i)], slot, smooth);
  }
}

/** An upward-facing cap over a ring. */
export function capUp(soup: Soup, ring: readonly Vec3[], slot: number): void {
  soup.poly([...ring].reverse(), slot);
}

/** An upward-facing flat band between an outer ring and an inner ring at the same height. */
export function ledgeUp(soup: Soup, outer: readonly Vec3[], inner: readonly Vec3[], slot: number): void {
  for (let i = 0; i < outer.length; i++) {
    soup.poly([at(outer, i), at(inner, i), at(inner, i + 1), at(outer, i + 1)], slot);
  }
}

/** An axis-aligned box without a bottom. `top` is a slot, or null for no top face. */
export function box(
  soup: Soup, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number,
  side: number, top: number | null,
): void {
  sides(soup, rectRing(x0, x1, z0, z1, y0), rectRing(x0, x1, z0, z1, y1), side);
  if (top !== null) capUp(soup, rectRing(x0, x1, z0, z1, y1), top);
}

/** Surface of revolution about the Y axis through a profile of [radius, height] points, bottom to top. */
export function lathe(
  soup: Soup, profile: readonly (readonly [number, number])[], segs: number, slot: number, smooth: number,
  cx = 0, cz = 0,
): void {
  for (let k = 0; k + 1 < profile.length; k++) {
    const lo = profile[k];
    const hi = profile[k + 1];
    if (lo === undefined || hi === undefined) continue;
    sides(soup, circleRing(lo[0], lo[1], segs, cx, cz), circleRing(hi[0], hi[1], segs, cx, cz), slot, smooth);
  }
}

export function requireFeature(value: number, min: number, what: string): void {
  if (value < min) throw new Error(`${what} is ${value.toFixed(3)}, below the minimum feature size ${min}`);
}
