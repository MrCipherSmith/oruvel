// Plant parts: palms and reed clumps. Shapes vary with the seed; the same seed gives the same plant.

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { capUp, circleRing, definePart, requireFeature, sides } from "./common.js";

export const palm = definePart({
  name: "palm",
  doc: "A palm: a tapering, slightly leaning trunk and a crown of drooping two-sided fronds.",
  params: {
    h: { min: 0.3, max: 3, def: 1.1, doc: "trunk height" },
    spread: { min: 0.15, max: 1.5, def: 0.42, doc: "frond length (keep the crown inside the footprint)" },
    fronds: { min: 4, max: 10, def: 7, int: true, doc: "number of fronds" },
    lean: { min: 0, max: 0.6, def: 0.08, doc: "how far the crown leans from the foot" },
    trunk: { min: 0.035, max: 0.3, def: 0.06, doc: "trunk radius at the foot" },
  },
  slots: { trunk: "wood_dark", frond: "palm_green", frondAlt: "palm_green_dark" },
  build(p, s, rng) {
    const soup = new Soup();
    const leanAngle = rng.range(0, Math.PI * 2);
    const lx = Math.cos(leanAngle) * p.lean;
    const lz = Math.sin(leanAngle) * p.lean;
    const sections = 3;
    const smooth = soup.group();
    const centre = (k: number): readonly [number, number] => {
      const f = (k / sections) * (k / sections);
      return [lx * f, lz * f];
    };
    for (let k = 0; k < sections; k++) {
      const [x0, z0] = centre(k);
      const [x1, z1] = centre(k + 1);
      const r0 = p.trunk * (1 - (0.3 * k) / sections);
      const r1 = p.trunk * (1 - (0.3 * (k + 1)) / sections);
      sides(soup, circleRing(r0, (k * p.h) / sections, 5, x0, z0), circleRing(r1, ((k + 1) * p.h) / sections, 5, x1, z1), s.trunk, smooth);
    }
    const [cx, cz] = centre(sections);
    capUp(soup, circleRing(p.trunk * 0.7, p.h, 5, cx, cz), s.trunk);
    const start = rng.range(0, Math.PI * 2);
    for (let i = 0; i < p.fronds; i++) {
      const a = start + (i / p.fronds) * Math.PI * 2 + rng.range(-0.15, 0.15);
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      // Horizontal direction across the frond.
      const sx = -dz;
      const sz = dx;
      const len = p.spread * rng.range(0.85, 1);
      const baseHalf = 0.03;
      const midHalf = len * 0.2;
      const mid: Vec3 = [cx + dx * len * 0.55, p.h + len * 0.24, cz + dz * len * 0.55];
      const tip: Vec3 = [cx + dx * len, p.h - len * rng.range(0.1, 0.28), cz + dz * len];
      const b0: Vec3 = [cx - sx * baseHalf, p.h, cz - sz * baseHalf];
      const b1: Vec3 = [cx + sx * baseHalf, p.h, cz + sz * baseHalf];
      const m0: Vec3 = [mid[0] - sx * midHalf, mid[1], mid[2] - sz * midHalf];
      const m1: Vec3 = [mid[0] + sx * midHalf, mid[1], mid[2] + sz * midHalf];
      const slot = i % 2 === 0 ? s.frond : s.frondAlt;
      soup.polyTwoSided([b0, b1, m1, m0], slot);
      soup.polyTwoSided([m0, m1, tip], slot);
    }
    return soup;
  },
});

export const reedClump = definePart({
  name: "reed_clump",
  doc: "A clump of reed blades leaning outwards, some with a coloured tip.",
  params: {
    r: { min: 0.08, max: 1, def: 0.2, doc: "radius of the clump at the ground" },
    h: { min: 0.15, max: 2, def: 0.55, doc: "height of the tallest blade" },
    blades: { min: 3, max: 16, def: 7, int: true, doc: "number of blades" },
    blade: { min: 0.03, max: 0.2, def: 0.035, doc: "radius of a blade at the ground" },
    tuft: { min: 0, max: 1, def: 0, doc: "height of a low mound of growth at the foot (0 for none): the mass that reads from far away" },
  },
  slots: { blade: "reed_green", tip: "reed_dry", tuft: "marsh_olive" },
  build(p, s, rng) {
    const soup = new Soup();
    const baseR = p.blade;
    if (p.r - baseR < STYLE.minFeature / 2) throw new Error("reed_clump: the blades are too thick for the clump");
    if (p.tuft > 0) {
      requireFeature(p.tuft, STYLE.minFeature, "reed_clump tuft height");
      if (p.tuft >= p.h) throw new Error("reed_clump: the tuft is as tall as the blades");
      sides(soup, circleRing(p.r, 0, 6), circleRing(p.r * 0.55, p.tuft, 6), s.tuft);
      capUp(soup, circleRing(p.r * 0.55, p.tuft, 6), s.tuft);
    }
    for (let i = 0; i < p.blades; i++) {
      const a = (i / p.blades) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const dist = (p.r - baseR) * rng.range(0.25, 1);
      const bx = Math.cos(a) * dist;
      const bz = Math.sin(a) * dist;
      const height = p.h * rng.range(0.65, 1);
      const out = height * rng.range(0.06, 0.2);
      const neckY = height * 0.7;
      const nx = bx + Math.cos(a) * out * 0.6;
      const nz = bz + Math.sin(a) * out * 0.6;
      const tipPoint: Vec3 = [bx + Math.cos(a) * out, height, bz + Math.sin(a) * out];
      const phase = rng.range(0, Math.PI * 2);
      const lower = circleRing(baseR, 0, 3, bx, bz, phase);
      const neck = circleRing(baseR * 0.7, neckY, 3, nx, nz, phase);
      sides(soup, lower, neck, s.blade);
      sides(soup, neck, [tipPoint, tipPoint, tipPoint], i % 2 === 0 ? s.tip : s.blade);
    }
    return soup;
  },
});
