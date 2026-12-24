// Parts of the river trades: the cistern, water sweep and carrying yoke, reed bundles, woven baskets and the
// clay bank.

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { box, capUp, circleRing, definePart, lathe, ledgeUp, rectRing, requireFeature, sides, sidesInward } from "./common.js";

const DIM = { min: STYLE.minFeature, max: 12 } as const;
const SEGS = { min: 5, max: 10, int: true } as const;

export const trough = definePart({
  name: "trough",
  doc: "A rectangular basin with a filled inside: cisterns, soaking troughs, slip pits.",
  params: {
    w: { ...DIM, def: 0.8, doc: "outer width along X" },
    d: { ...DIM, def: 0.5, doc: "outer depth along Z" },
    h: { ...DIM, def: 0.2, doc: "height of the rim" },
    t: { min: STYLE.minFeature, max: 2, def: 0.07, doc: "wall thickness" },
    fill: { min: 0.02, max: 12, def: 0.14, doc: "height of the surface inside (water, slip, soaking reeds)" },
  },
  slots: { wall: "chalkstone_shade", top: "chalkstone_pale", fill: "river_clear" },
  build(p, s) {
    const soup = new Soup();
    const x = p.w / 2;
    const z = p.d / 2;
    const xi = x - p.t;
    const zi = z - p.t;
    requireFeature(2 * Math.min(xi, zi), STYLE.minFeature, "trough inside width");
    if (p.fill > p.h) throw new Error("trough fill is above the rim");
    sides(soup, rectRing(-x, x, -z, z, 0), rectRing(-x, x, -z, z, p.h), s.wall);
    ledgeUp(soup, rectRing(-x, x, -z, z, p.h), rectRing(-xi, xi, -zi, zi, p.h), s.top);
    if (p.fill < p.h) sidesInward(soup, rectRing(-xi, xi, -zi, zi, p.fill), rectRing(-xi, xi, -zi, zi, p.h), s.wall);
    capUp(soup, rectRing(-xi, xi, -zi, zi, p.fill), s.fill);
    return soup;
  },
});

export const sweep = definePart({
  name: "sweep",
  doc: "A water sweep: a post with a long beam balanced on it along Z. A weight hangs at the short low end (-Z); a line with a bucket hangs from the long high end (+Z). The cue of lifted water.",
  params: {
    post: { min: 0.2, max: 3, def: 0.7, doc: "height of the post, where the beam rests" },
    beam: { min: 0.3, max: 4, def: 1.1, doc: "length of the beam" },
    back: { min: 0.1, max: 0.5, def: 0.28, doc: "share of the beam behind the post" },
    tilt: { min: 0, max: 50, def: 24, doc: "how steeply the beam rises towards the bucket end, in degrees" },
    t: { min: STYLE.minFeature, max: 0.3, def: 0.05, doc: "thickness of the beam" },
    line: { min: 0.05, max: 4, def: 0.55, doc: "length of the line down to the rim of the bucket" },
    bucket: { min: 0.05, max: 0.5, def: 0.08, doc: "radius of the bucket (its height is 1.2 times that)" },
    weight: { min: STYLE.minFeature, max: 0.6, def: 0.18, doc: "size of the weight" },
    segs: { ...SEGS, def: 6, doc: "sides of the bucket" },
  },
  slots: { post: "wood_dark", beam: "wood_warm", weight: "rock_umber", line: "reed_dark", bucket: "wood_warm", rim: "wood_dark", water: "river_clear" },
  build(p, s) {
    const soup = new Soup();
    const rad = (p.tilt * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const za = -p.beam * p.back * cos;
    const ya = p.post - p.beam * p.back * sin;
    const zb = p.beam * (1 - p.back) * cos;
    const yb = p.post + p.beam * (1 - p.back) * sin;
    const hx = p.t / 2;
    // Upright ends, stretched so that the beam keeps its thickness.
    const hy = hx / cos;
    const half = p.weight / 2;
    if (ya - hy - p.weight < 0) throw new Error("sweep: the weight would hang below the ground");
    const bucketH = 1.2 * p.bucket;
    const bucketFoot = yb - hy - p.line - bucketH;
    if (bucketFoot < 0) throw new Error("sweep: the bucket would hang below the ground");
    // Post, a little thicker than the beam.
    const pt = 0.7 * p.t;
    box(soup, -pt, pt, 0, p.post, -pt, pt, s.post, null);
    // Beam.
    soup.polyToward([[-hx, ya + hy, za], [hx, ya + hy, za], [hx, yb + hy, zb], [-hx, yb + hy, zb]], [0, 1, 0], s.beam);
    soup.polyToward([[-hx, ya - hy, za], [hx, ya - hy, za], [hx, yb - hy, zb], [-hx, yb - hy, zb]], [0, -1, 0], s.beam);
    for (const side of [-1, 1]) {
      const x = side * hx;
      soup.polyToward([[x, ya - hy, za], [x, ya + hy, za], [x, yb + hy, zb], [x, yb - hy, zb]], [side, 0, 0], s.beam);
    }
    soup.polyToward([[-hx, ya - hy, za], [hx, ya - hy, za], [hx, ya + hy, za], [-hx, ya + hy, za]], [0, 0, -1], s.beam);
    soup.polyToward([[-hx, yb - hy, zb], [hx, yb - hy, zb], [hx, yb + hy, zb], [-hx, yb + hy, zb]], [0, 0, 1], s.beam);
    // Weight, hung under the low end.
    box(soup, -half, half, ya - hy - p.weight, ya - hy, za - half, za + half, s.weight, s.weight);
    // Line and bucket under the high end.
    const q = STYLE.minFeature / 2;
    const zl = zb - q;
    const rimY = bucketFoot + bucketH;
    box(soup, -q, q, rimY, yb - hy, zl - q, zl + q, s.line, null);
    const lip = Math.max(0.02, 0.22 * p.bucket);
    lathe(soup, [[0.72 * p.bucket, bucketFoot], [p.bucket, rimY]], p.segs, s.bucket, soup.group(), 0, zl);
    ledgeUp(soup, circleRing(p.bucket, rimY, p.segs, 0, zl), circleRing(p.bucket - lip, rimY, p.segs, 0, zl), s.rim);
    capUp(soup, circleRing(p.bucket - lip, rimY, p.segs, 0, zl), s.water);
    return soup;
  },
});

export const yoke = definePart({
  name: "yoke",
  doc: "A carrying yoke: a pole along X with a jar hung from each end. With posts it rests on a stand, the way a water carrier leaves it; without posts it is the carried thing itself, its jars' feet at y = 0.",
  params: {
    w: { min: 0.2, max: 3, def: 0.6, doc: "length of the pole" },
    h: { min: 0.1, max: 2, def: 0.44, doc: "height of the top of the pole" },
    t: { min: STYLE.minFeature, max: 0.2, def: 0.045, doc: "thickness of the pole and the posts" },
    jar: { min: 0.04, max: 0.5, def: 0.085, doc: "radius of a jar at the belly" },
    jarH: { min: 0.06, max: 1, def: 0.2, doc: "height of a jar" },
    drop: { min: 0, max: 1, def: 0.06, doc: "length of the line between the pole and a jar" },
    posts: { min: 0, max: 1, def: 1, int: true, doc: "1 draws the two posts of a stand" },
    segs: { ...SEGS, def: 6, doc: "sides of a jar" },
  },
  slots: { pole: "wood_warm", post: "wood_dark", line: "reed_dark", jar: "terracotta", mouth: "opening_dark" },
  build(p, s) {
    const soup = new Soup();
    const foot = p.h - p.t - p.drop - p.jarH;
    if (foot < -1e-9) throw new Error("yoke: the jars would hang below the ground");
    const xj = p.w / 2 - Math.max(p.t, 0.5 * p.jar);
    if (xj - p.jar < p.t) throw new Error("yoke: the pole is too short for two jars");
    const y0 = Math.max(0, foot);
    box(soup, -p.w / 2, p.w / 2, p.h - p.t, p.h, -p.t / 2, p.t / 2, s.pole, s.pole);
    for (const side of [-1, 1]) {
      const x = side * xj;
      const smooth = soup.group();
      lathe(soup, [[0.55 * p.jar, y0], [p.jar, y0 + 0.45 * p.jarH], [0.6 * p.jar, y0 + 0.85 * p.jarH], [0.7 * p.jar, y0 + p.jarH]], p.segs, s.jar, smooth, x, 0);
      capUp(soup, circleRing(0.7 * p.jar, y0 + p.jarH, p.segs, x, 0), s.mouth);
      if (p.drop > 0) {
        const q = STYLE.minFeature / 2;
        box(soup, x - q, x + q, y0 + p.jarH, p.h - p.t, -q, q, s.line, null);
      }
    }
    if (p.posts === 1) {
      const xp = 0.1 * p.w;
      requireFeature(p.h - p.t, STYLE.minFeature, "yoke post height");
      for (const side of [-1, 1]) {
        box(soup, side * xp - p.t / 2, side * xp + p.t / 2, 0, p.h - p.t, -p.t / 2, p.t / 2, s.post, null);
      }
    }
    return soup;
  },
});

export const reedStook = definePart({
  name: "reed_stook",
  doc: "Bundles of cut reeds leaned together to dry: a tall pleated cone, tied near the top, with the plumes flaring above the tie.",
  params: {
    r: { min: 0.1, max: 2, def: 0.28, doc: "radius at the ground" },
    h: { min: 0.2, max: 3, def: 0.95, doc: "height" },
    bundles: { min: 4, max: 9, def: 6, int: true, doc: "bundles around the cone" },
    waist: { min: 0.4, max: 0.9, def: 0.68, doc: "height of the tie as a share of the height" },
    neck: { min: 0.15, max: 0.6, def: 0.27, doc: "radius at the tie as a share of the foot's" },
    plume: { min: 0.2, max: 1, def: 0.62, doc: "radius of the plumes as a share of the foot's" },
  },
  slots: { reed: "reed_dry", shade: "reed_dark", band: "wood_dark", plume: "crop_gold" },
  build(p, s) {
    const soup = new Soup();
    const n = p.bundles * 2;
    requireFeature(2 * p.neck * p.r, STYLE.minFeature, "reed_stook tie");
    /** A star: every second point pulled in, so that each bundle has two faces. */
    const star = (r: number, y: number, pull: number): Vec3[] => {
      const outer = circleRing(r, y, n);
      const inner = circleRing(r * pull, y, n);
      return outer.map((point, i) => (i % 2 === 0 ? point : inner[i] ?? point));
    };
    const tie = p.waist * p.h;
    const bandH = Math.max(STYLE.minFeature, 0.06 * p.h);
    const foot = star(p.r, 0, 0.72);
    const neck = star(p.neck * p.r, tie, 0.85);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = foot[i], b = foot[j], c = neck[j], d = neck[i];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      soup.poly([a, d, c, b], i % 4 < 2 ? s.reed : s.shade);
    }
    const bandR = p.neck * p.r * 1.12;
    lathe(soup, [[bandR, tie], [bandR, tie + bandH]], 6, s.band, soup.group());
    capUp(soup, circleRing(bandR, tie + bandH, 6), s.band);
    const low = star(p.neck * p.r, tie + bandH, 0.85);
    const high = star(p.plume * p.r, p.h, 0.6);
    sides(soup, low, high, s.plume);
    // The top is a shallow bowl: the plumes stand out, the middle lies lower.
    const mid: Vec3 = [0, p.h - 0.4 * (p.h - tie - bandH), 0];
    for (let i = 0; i < n; i++) {
      const a = high[i], b = high[(i + 1) % n];
      if (a !== undefined && b !== undefined) soup.polyToward([a, b, mid], [0, 1, 0], s.reed);
    }
    return soup;
  },
});

export const reedStack = definePart({
  name: "reed_stack",
  doc: "Bundles of reeds lying along X, piled like logs: each layer has one bundle fewer. One bundle for a single lying one.",
  params: {
    len: { min: 0.1, max: 3, def: 0.8, doc: "length of a bundle along X" },
    r: { min: STYLE.minFeature, max: 0.5, def: 0.1, doc: "radius of a bundle" },
    base: { min: 1, max: 6, def: 3, int: true, doc: "bundles in the lowest layer" },
    layers: { min: 1, max: 6, def: 2, int: true, doc: "layers" },
  },
  slots: { reed: "reed_dry", alt: "reed_dark", band: "wood_dark", end: "linen_undyed" },
  build(p, s) {
    const soup = new Soup();
    if (p.layers > p.base) throw new Error("reed_stack: more layers than bundles in the lowest one");
    const x = p.len / 2;
    const half = Math.max(STYLE.minFeature, 0.07 * p.len) / 2;
    const wide = p.r * Math.cos(Math.PI / 6);
    // Six-sided with a corner down; the two faces that look down are left out.
    const hex: readonly (readonly [number, number])[] = [[0, -p.r], [wide, -p.r / 2], [wide, p.r / 2], [0, p.r], [-wide, p.r / 2], [-wide, -p.r / 2]];
    for (let l = 0; l < p.layers; l++) {
      const count = p.base - l;
      for (let k = 0; k < count; k++) {
        const cy = p.r + l * 1.5 * p.r;
        const cz = (k - (count - 1) / 2) * 2 * wide;
        const body = (k + l) % 2 === 0 ? s.reed : s.alt;
        const pieces: readonly (readonly [number, number, number])[] = [[-x, -half, body], [-half, half, s.band], [half, x, body]];
        for (const [x0, x1, slot] of pieces) {
          for (let e = 1; e < 5; e++) {
            const a = hex[e], b = hex[e + 1];
            if (a === undefined || b === undefined) continue;
            soup.polyToward(
              [[x0, cy + a[1], cz + a[0]], [x1, cy + a[1], cz + a[0]], [x1, cy + b[1], cz + b[0]], [x0, cy + b[1], cz + b[0]]],
              [0, a[1] + b[1], a[0] + b[0]], slot,
            );
          }
        }
        for (const side of [-1, 1]) {
          // A pale core inside a rim of the bundle's colour, so that piled ends stay separate.
          const rim = hex.map(([hz, hy]): Vec3 => [side * x, cy + hy, cz + hz]);
          const core = hex.map(([hz, hy]): Vec3 => [side * x, cy + 0.68 * hy, cz + 0.68 * hz]);
          for (let e = 0; e < 6; e++) {
            const a = rim[e], b = rim[(e + 1) % 6], c = core[(e + 1) % 6], d = core[e];
            if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) soup.polyToward([a, b, c, d], [side, 0, 0], body);
          }
          soup.polyToward(core, [side, 0, 0], s.end);
        }
      }
    }
    return soup;
  },
});

export const wovenBasket = definePart({
  name: "woven_basket",
  doc: "A big-bellied storage basket woven in bands of two colours: with a lid, open and empty, or unfinished, its bare stakes still standing around the rim.",
  params: {
    r: { min: 0.08, max: 1.5, def: 0.22, doc: "radius at the belly" },
    h: { min: 0.08, max: 3, def: 0.34, doc: "height of the woven body" },
    courses: { min: 2, max: 6, def: 4, int: true, doc: "woven bands; every second band uses the alt slot" },
    segs: { min: 6, max: 12, def: 8, int: true, doc: "sides" },
    lid: { min: 0, max: 1, def: 0, doc: "height of a pointed lid (0 for an open basket)" },
    stakes: { min: 0, max: 2, def: 0, doc: "length of the bare stakes above the rim (0 for a finished basket)" },
    stake: { min: STYLE.minFeature, max: 0.2, def: 0.05, doc: "thickness of a stake at the rim" },
  },
  slots: { body: "reed_dry", alt: "reed_dark", inside: "opening_dark", lid: "reed_dark", stake: "reed_dry" },
  build(p, s) {
    const soup = new Soup();
    if (p.lid > 0 && p.stakes > 0) throw new Error("woven_basket: an unfinished basket has no lid");
    /** Narrow foot, belly just over the middle, a slightly narrower mouth. */
    const radius = (t: number): number => p.r * (1 - 0.95 * (t - 0.58) * (t - 0.58));
    for (let k = 0; k < p.courses; k++) {
      const t0 = k / p.courses;
      const t1 = (k + 1) / p.courses;
      lathe(soup, [[radius(t0), t0 * p.h], [radius(t1), t1 * p.h]], p.segs, k % 2 === 0 ? s.body : s.alt, soup.group());
    }
    const mouth = radius(1);
    if (p.lid > 0) {
      requireFeature(p.lid, STYLE.minFeature, "woven_basket lid height");
      const brim = Math.min(p.r, mouth * 1.12);
      lathe(soup, [[brim, p.h], [0.3 * p.r, p.h + p.lid]], p.segs, s.lid, soup.group());
      capUp(soup, circleRing(0.3 * p.r, p.h + p.lid, p.segs), s.body);
      return soup;
    }
    const rim = Math.max(0.025, 0.14 * p.r);
    const inner = mouth - rim;
    const depth = Math.min(0.5 * p.h, 0.7 * p.r);
    ledgeUp(soup, circleRing(mouth, p.h, p.segs), circleRing(inner, p.h, p.segs), s.body);
    sidesInward(soup, circleRing(0.8 * inner, p.h - depth, p.segs), circleRing(inner, p.h, p.segs), s.alt, soup.group());
    capUp(soup, circleRing(0.8 * inner, p.h - depth, p.segs), s.inside);
    if (p.stakes > 0) {
      requireFeature(p.stakes, STYLE.minFeature, "woven_basket stake length");
      const at = mouth - rim / 2;
      const e = p.stake / 2;
      for (let i = 0; i < p.segs; i++) {
        const a = ((i + 0.5) / p.segs) * Math.PI * 2;
        const c = Math.cos(a);
        const q = Math.sin(a);
        const lean = 0.22 * p.stakes;
        const ring = (r: number, y: number, k: number): Vec3[] =>
          circleRing(k, y, 3, c * r, q * r, a);
        sides(soup, ring(at, p.h, e), ring(at + lean, p.h + p.stakes, 0.7 * e), s.stake);
        capUp(soup, ring(at + lean, p.h + p.stakes, 0.7 * e), s.stake);
      }
    }
    return soup;
  },
});

export const cutBank = definePart({
  name: "cut_bank",
  doc: "A horseshoe of raised ground dug out in the middle and open towards +Z: turf on top, a cut face, one working ledge, a lower face of wet clay. Highest at `peak`, low at both open ends, so that the camera sees into the pit. Seeded.",
  params: {
    w: { ...DIM, def: 1.9, doc: "outer width along X" },
    d: { ...DIM, def: 1.9, doc: "outer depth along Z" },
    h: { ...DIM, def: 0.8, doc: "greatest height" },
    low: { ...DIM, def: 0.12, doc: "least height" },
    peak: { min: -135, max: 135, def: -45, doc: "direction of the highest point: 0 is the back (-Z), positive towards +X, in degrees" },
    open: { min: 30, max: 180, def: 90, doc: "width of the opening at the front, in degrees" },
    segs: { min: 6, max: 16, def: 12, int: true, doc: "facets around the horseshoe" },
    top: { min: 0.08, max: 0.6, def: 0.26, doc: "width of the turf as a share of the way to the middle" },
    ledge: { min: 0.05, max: 0.5, def: 0.16, doc: "width of the ledge as a share of the way to the middle" },
    ledgeAt: { min: 0.2, max: 0.8, def: 0.5, doc: "height of the ledge as a share of the bank's" },
    rough: { min: 0, max: 0.3, def: 0.1, doc: "how uneven the edges are" },
  },
  slots: { bank: "rock_umber", turf: "floodplain_green", upper: "rock_umber", ledge: "mud_brick_mid", clay: "terracotta" },
  build(p, s, rng) {
    const soup = new Soup();
    if (p.low > p.h) throw new Error("cut_bank: the least height is above the greatest");
    if (p.top + p.ledge > 0.75) throw new Error("cut_bank: the bank leaves no pit");
    const range = 180 - p.open / 2;
    // Per station around the horseshoe: six points from the outer foot to the foot of the clay.
    const stations: Vec3[][] = [];
    for (let i = 0; i <= p.segs; i++) {
      const deg = -range + (2 * range * i) / p.segs;
      const a = (deg * Math.PI) / 180;
      const dx = Math.sin(a);
      const dz = -Math.cos(a);
      const reach = 1 / Math.max(Math.abs(dx) / (p.w / 2), Math.abs(dz) / (p.d / 2));
      const round = Math.min(p.w, p.d) / 2;
      // Corners are cut back towards a circle.
      const outer = Math.min(reach, round + 0.55 * (reach - round));
      const fall = (1 + Math.cos(((deg - p.peak) * Math.PI) / 180)) / 2;
      const height = Math.max(p.low, (p.low + (p.h - p.low) * fall) * (1 - p.rough * rng.next()));
      const jitter = (): number => rng.range(-0.5, 0.5) * p.rough;
      const edge = 1 - p.top + jitter() * 0.8;
      const step = edge - 0.05;
      const inner = step - p.ledge + jitter() * 0.5;
      const ledgeY = height * p.ledgeAt;
      const point = (share: number, y: number): Vec3 => [dx * outer * share, y, dz * outer * share];
      stations.push([point(1, 0), point(0.95, height), point(edge, height), point(step, ledgeY), point(inner, ledgeY), point(inner - 0.06, 0)]);
    }
    const slots = [s.bank, s.turf, s.upper, s.ledge, s.clay];
    for (let i = 0; i < p.segs; i++) {
      const lo = stations[i];
      const hi = stations[i + 1];
      if (lo === undefined || hi === undefined) continue;
      for (let k = 0; k < slots.length; k++) {
        const a = lo[k], b = lo[k + 1], c = hi[k + 1], e = hi[k];
        const slot = slots[k];
        if (a === undefined || b === undefined || c === undefined || e === undefined || slot === undefined) continue;
        // Two flat facets: the four corners need not share a plane.
        soup.poly([a, b, c], slot);
        soup.poly([a, c, e], slot);
      }
    }
    // The two open ends, cut straight down.
    for (const index of [0, p.segs]) {
      const v = stations[index];
      const next = stations[index === 0 ? 1 : p.segs - 1];
      if (v === undefined || next === undefined) continue;
      const [v0, v1, v2, v3, v4, v5] = v;
      const n0 = next[0];
      if (v0 === undefined || v1 === undefined || v2 === undefined || v3 === undefined || v4 === undefined || v5 === undefined || n0 === undefined) continue;
      const away: Vec3 = [v0[0] - n0[0], 0, v0[2] - n0[2]];
      const under: Vec3 = [v3[0], 0, v3[2]];
      soup.polyToward([v0, v1, v2, v3, under], away, s.upper);
      soup.polyToward([under, v3, v4, v5], away, s.clay);
    }
    return soup;
  },
});
