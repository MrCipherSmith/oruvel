// Parts of the mission 2 town: the reckoner's rack of knotted cords, the scales of the trading court, the
// mender's ladder, the hall's pennant and the slabs of the paved road.

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { box, capUp, circleRing, definePart, lathe, ledgeUp, requireFeature } from "./common.js";
import { drawPath, pathCells } from "./ground.js";

const DIM = { min: STYLE.minFeature, max: 12 } as const;

/** A straight square bar between two points that differ in height and in z only. The ends are left open where they lie on the ground. */
function slopedBar(soup: Soup, x: number, half: number, foot: readonly [number, number], head: readonly [number, number], slot: number): void {
  const length = Math.hypot(head[0] - foot[0], head[1] - foot[1]);
  // How far the bar reaches in y for its thickness, so that the foot can be cut level.
  const dz = (half * length) / (head[0] - foot[0]);
  const at = (side: number, end: readonly [number, number], out: number): Vec3 => [x + side * half, end[0], end[1] + out * dz];
  const front = [at(-1, foot, 1), at(1, foot, 1), at(1, head, 1), at(-1, head, 1)];
  const back = [at(-1, foot, -1), at(1, foot, -1), at(1, head, -1), at(-1, head, -1)];
  soup.polyToward(front, [0, 0.3, 1], slot);
  soup.polyToward(back, [0, -0.3, -1], slot);
  for (const side of [-1, 1]) {
    soup.polyToward([at(side, foot, 1), at(side, foot, -1), at(side, head, -1), at(side, head, 1)], [side, 0, 0], slot);
  }
  soup.polyToward([at(-1, head, 1), at(1, head, 1), at(1, head, -1), at(-1, head, -1)], [0, 1, 0], slot);
}

export const ladder = definePart({
  name: "ladder",
  doc: "A ladder that leans back: its feet stand on the ground at z = `run`, its rails end over z = 0 (put that on a wall's face or a roof's edge).",
  params: {
    w: { min: 0.14, max: 2, def: 0.26, doc: "width over both rails" },
    h: { ...DIM, def: 0.9, doc: "height of the upper end" },
    run: { min: 0.02, max: 4, def: 0.24, doc: "how far the feet stand in front of the upper end" },
    rungs: { min: 2, max: 14, def: 5, int: true, doc: "number of rungs, evenly spaced" },
    t: { min: STYLE.minFeature, max: 0.2, def: 0.045, doc: "thickness of rails and rungs" },
  },
  slots: { rail: "wood_warm", rung: "wood_dark" },
  build(p, s) {
    const soup = new Soup();
    const half = p.t / 2;
    const xr = p.w / 2 - half;
    requireFeature(2 * (xr - half), STYLE.minFeature, "ladder width between the rails");
    requireFeature(p.h / (p.rungs + 1) - p.t, STYLE.minFeature / 2, "ladder gap between rungs");
    for (const side of [-1, 1]) slopedBar(soup, side * xr, half, [0, p.run], [p.h, 0], s.rail);
    for (let i = 1; i <= p.rungs; i++) {
      const y = (i * p.h) / (p.rungs + 1);
      const z = p.run * (1 - y / p.h);
      const x = xr - half;
      // Front, top and back; the ends disappear in the rails.
      soup.polyToward([[-x, y - half, z + half], [x, y - half, z + half], [x, y + half, z + half], [-x, y + half, z + half]], [0, 0, 1], s.rung);
      soup.polyToward([[-x, y + half, z + half], [x, y + half, z + half], [x, y + half, z - half], [-x, y + half, z - half]], [0, 1, 0], s.rung);
      soup.polyToward([[-x, y - half, z - half], [x, y - half, z - half], [x, y + half, z - half], [-x, y + half, z - half]], [0, 0, -1], s.rung);
    }
    return soup;
  },
});

export const cordRack = definePart({
  name: "cord_rack",
  doc: "A timber rack with counting cords hung from its beam, each with rings tied into it: the town's books. Lengths and the places of the rings are seeded.",
  params: {
    w: { ...DIM, def: 0.9, doc: "span along X" },
    h: { ...DIM, def: 1, doc: "height" },
    t: { min: STYLE.minFeature, max: 0.5, def: 0.07, doc: "timber thickness" },
    cords: { min: 0, max: 16, def: 6, int: true, doc: "number of cords (0 for a bare rack)" },
    cord: { min: STYLE.minFeature, max: 0.2, def: 0.045, doc: "thickness of a cord" },
    len: { min: 0.1, max: 6, def: 0.7, doc: "length of the longest cord" },
    knots: { min: 0, max: 6, def: 2, int: true, doc: "rings tied into a cord" },
    knot: { min: STYLE.minFeature, max: 0.3, def: 0.095, doc: "width of a ring" },
  },
  slots: { wood: "wood_warm", cord: "linen_undyed", alt: "accent_copper_green", ring: "copper_metal" },
  build(p, s, rng) {
    const soup = new Soup();
    if (p.w < 3 * p.t || p.h <= 2 * p.t) throw new Error("cord_rack: too small for its timber");
    if (p.len > p.h - p.t) throw new Error("cord_rack: the cords would reach below the ground");
    if (p.knot <= p.cord) throw new Error("cord_rack: the rings are no wider than the cord");
    const half = p.t / 2;
    const xp = p.w / 2 - half;
    const under = p.h - p.t;
    for (const side of [-1, 1]) box(soup, side * xp - half, side * xp + half, 0, under, -half, half, s.wood, null);
    // The beam sticks out past the posts.
    box(soup, -p.w / 2 - half, p.w / 2 + half, under, p.h, -half, half, s.wood, s.wood);
    const room = p.w - 2 * p.t;
    if (p.cords > 0 && room / p.cords < p.knot) throw new Error("cord_rack: the cords touch each other");
    for (let i = 0; i < p.cords; i++) {
      const x = -room / 2 + ((i + 0.5) * room) / p.cords;
      const length = p.len * rng.range(0.66, 1);
      const foot = under - length;
      const c = p.cord / 2;
      const k = p.knot / 2;
      box(soup, x - c, x + c, foot, under, -c, c, i % 2 === 0 ? s.cord : s.alt, null);
      const high = 0.62 * p.knot;
      for (let j = 0; j < p.knots; j++) {
        // The lowest ring closes the cord; the others are spread over the rest of it.
        const y = foot + (j === 0 ? -0.3 * high : ((j + rng.range(-0.2, 0.2)) * (length - high)) / p.knots);
        box(soup, x - k, x + k, Math.max(0, y), y + high, -k, k, s.ring, s.ring);
      }
    }
    return soup;
  },
});

export const balance = definePart({
  name: "balance",
  doc: "A pair of scales taller than a person: a post on a foot, a beam along X, a pan hung from each end by two lines. The sign of a place where goods are weighed and sold.",
  params: {
    w: { min: 0.3, max: 3, def: 0.8, doc: "length of the beam" },
    h: { min: 0.3, max: 3, def: 0.95, doc: "height" },
    t: { min: STYLE.minFeature, max: 0.3, def: 0.055, doc: "thickness of post and beam" },
    pan: { min: 0.06, max: 0.6, def: 0.15, doc: "radius of a pan" },
    drop: { min: 0.08, max: 2, def: 0.46, doc: "length of the lines" },
    tip: { min: 0, max: 0.3, def: 0.05, doc: "how much lower the right pan hangs" },
    segs: { min: 5, max: 10, def: 7, int: true, doc: "sides of a pan" },
  },
  slots: { wood: "wood_dark", beam: "wood_warm", line: "reed_dark", pan: "copper_metal", inside: "terracotta" },
  build(p, s) {
    const soup = new Soup();
    const half = p.t / 2;
    const deep = 0.45 * p.pan;
    const under = p.h - p.t;
    if (under - p.drop - p.tip - deep < 0) throw new Error("balance: a pan would hang below the ground");
    const xe = p.w / 2 - half;
    if (xe - p.pan < 1.6 * p.t) throw new Error("balance: the pans touch the post");
    box(soup, -1.6 * p.t, 1.6 * p.t, 0, p.t, -1.6 * p.t, 1.6 * p.t, s.wood, s.wood);
    box(soup, -half, half, p.t, p.h + p.t, -half, half, s.wood, s.wood);
    for (const side of [-1, 1]) {
      box(soup, Math.min(side * half, (side * p.w) / 2), Math.max(side * half, (side * p.w) / 2), under, p.h, -half, half, s.beam, s.beam);
      // The beam is seen from below under the pans' lines.
      const x = side * xe;
      const rim = under - p.drop - (side > 0 ? p.tip : 0);
      const q = STYLE.minFeature / 2;
      // Two lines that spread from the beam to the rim.
      for (const way of [-1, 1]) {
        const zr = way * (p.pan - q);
        soup.polyTwoSided([[x - q, under, 0], [x + q, under, 0], [x + q, rim, zr], [x - q, rim, zr]], s.line);
      }
      lathe(soup, [[0.5 * p.pan, rim - deep], [p.pan, rim]], p.segs, s.pan, soup.group(), x, 0);
      soup.polyToward(circleRing(0.5 * p.pan, rim - deep, p.segs, x, 0), [0, -1, 0], s.pan);
      const inner = 0.76 * p.pan;
      ledgeUp(soup, circleRing(p.pan, rim, p.segs, x, 0), circleRing(inner, rim, p.segs, x, 0), s.pan);
      capUp(soup, circleRing(inner, rim, p.segs, x, 0), s.inside);
    }
    return soup;
  },
});

export const pennant = definePart({
  name: "pennant",
  doc: "A pole with a long cloth that hangs from a short arm at its top, towards +X: seen from every heading and never edge on for long, because it hangs in a shallow fold.",
  params: {
    h: { ...DIM, def: 1.6, doc: "height of the pole" },
    t: { min: STYLE.minFeature, max: 0.3, def: 0.055, doc: "thickness of the pole" },
    w: { min: 0.08, max: 1, def: 0.22, doc: "width of the cloth" },
    len: { min: 0, max: 4, def: 0.8, doc: "length of the cloth (0 for a bare pole)" },
    fold: { min: 0, max: 0.4, def: 0.07, doc: "depth of the fold down the middle of the cloth" },
  },
  slots: { pole: "wood_warm", cap: "copper_metal", cloth: "accent_copper_green", hem: "linen_undyed" },
  build(p, s) {
    const soup = new Soup();
    const half = p.t / 2;
    const cap = 1.3 * p.t;
    if (p.len > p.h - cap - 2 * p.t) throw new Error("pennant: the cloth is longer than the pole");
    box(soup, -half, half, 0, p.h - cap, -half, half, s.pole, null);
    box(soup, -0.8 * p.t, 0.8 * p.t, p.h - cap, p.h, -0.8 * p.t, 0.8 * p.t, s.cap, s.cap);
    soup.polyToward([[-0.8 * p.t, p.h - cap, 0.8 * p.t], [0.8 * p.t, p.h - cap, 0.8 * p.t], [0.8 * p.t, p.h - cap, -0.8 * p.t], [-0.8 * p.t, p.h - cap, -0.8 * p.t]], [0, -1, 0], s.cap);
    if (p.len === 0) return soup;
    const top = p.h - cap - 0.5 * p.t;
    box(soup, half, half + p.w, top - 0.8 * p.t, top, -0.4 * p.t, 0.4 * p.t, s.pole, s.pole);
    const y1 = top - 0.8 * p.t;
    const y0 = y1 - p.len;
    const hem = y0 + Math.max(STYLE.minFeature, 0.12 * p.len);
    const xs: readonly (readonly [number, number])[] = [[half, 0], [half + p.w / 2, p.fold], [half + p.w, 0]];
    for (let i = 0; i < 2; i++) {
      const a = xs[i];
      const b = xs[i + 1];
      if (a === undefined || b === undefined) continue;
      soup.polyTwoSided([[a[0], hem, a[1]], [b[0], hem, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], s.cloth);
      soup.polyTwoSided([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], hem, b[1]], [a[0], hem, a[1]]], s.hem);
    }
    return soup;
  },
});

export const pavedTile = definePart({
  name: "paved_tile",
  doc: "One tile of a paved road with the outline of `path_tile`, so that it takes the place of a dirt path piece: stone slabs of two tones, about two of the first to one of the second, laid with open joints between two kerbs. The tones are seeded.",
  params: {
    pz: { min: 0, max: 1, def: 1, int: true, doc: "1 for an arm to the +Z edge" },
    px: { min: 0, max: 1, def: 0, int: true, doc: "1 for an arm to the +X edge" },
    nz: { min: 0, max: 1, def: 1, int: true, doc: "1 for an arm to the -Z edge" },
    nx: { min: 0, max: 1, def: 0, int: true, doc: "1 for an arm to the -X edge" },
    size: { min: 0.5, max: 4, def: STYLE.tile, doc: "tile size: arms reach size / 2" },
    w: { min: 0.2, max: 4, def: 0.68, doc: "road width, kerbs included" },
    verge: { min: STYLE.minFeature, max: 1, def: 0.09, doc: "width of the kerb on each side" },
    h: { ...DIM, def: STYLE.minFeature, doc: "height of the kerbs and of the bed between them" },
    lift: { min: 0.006, max: 0.04, def: 0.012, doc: "how far the slabs stand out of the bed" },
    joint: { min: 0.01, max: 0.1, def: 0.03, doc: "width of the joints between slabs" },
    chamfer: { min: 0, max: 1, def: 0.16, doc: "as in path_tile" },
    fillet: { min: 0, max: 1, def: 0.07, doc: "as in path_tile" },
  },
  slots: { slab: "chalkstone_shade", slabAlt: "lime_wash_shade", joint: "mud_brick_dark", kerb: "granite_pink", side: "granite_dark" },
  build(p, s, rng) {
    const soup = new Soup();
    drawPath(soup, p, { track: s.joint, verge: s.kerb, side: s.side });
    const tones = [s.slab, s.slab, s.slabAlt];
    const y = p.h + p.lift;
    for (const slab of pathCells(p, p.joint)) {
      soup.polyToward(slab.map(([x, z]): Vec3 => [x, y, z]), [0, 1, 0], tones[Math.floor(rng.next() * tones.length)] ?? s.slab);
    }
    return soup;
  },
});
