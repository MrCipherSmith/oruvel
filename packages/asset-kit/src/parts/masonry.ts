// Masonry parts: blocks, battered walls, roofs, doorways, stairs, ramps, stepped masses,
// block stacks, ring walls, columns and domes.

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { box, capUp, circleRing, definePart, lathe, ledgeUp, rectRing, requireFeature, sides, sidesInward } from "./common.js";

const DIM = { min: STYLE.minFeature, max: 12 } as const;

export const block = definePart({
  name: "block",
  doc: "A plain box: low walls, slabs, posts, plinths.",
  params: {
    w: { ...DIM, def: 1, doc: "width along X" },
    d: { ...DIM, def: 1, doc: "depth along Z" },
    h: { ...DIM, def: 0.5, doc: "height" },
  },
  slots: { side: "mud_brick_mid", top: "mud_brick_light" },
  build(p, s) {
    const soup = new Soup();
    box(soup, -p.w / 2, p.w / 2, 0, p.h, -p.d / 2, p.d / 2, s.side, s.top);
    return soup;
  },
});

export const batteredWall = definePart({
  name: "battered_wall",
  doc: "A block whose four walls lean inwards as they rise. Optional painted band; optional top face (leave it off under a roof).",
  params: {
    w: { ...DIM, def: 1, doc: "width at the ground along X" },
    d: { ...DIM, def: 1, doc: "depth at the ground along Z" },
    h: { ...DIM, def: STYLE.storey, doc: "height" },
    batter: { min: 0, max: 0.3, def: STYLE.batter, doc: "lean inwards per unit of height, each side" },
    top: { min: 0, max: 1, def: 0, int: true, doc: "1 draws the top face" },
    band: { min: 0, max: 2, def: 0, doc: "height of a painted band (0 for none)" },
    bandAt: { min: 0, max: 12, def: 0.5, doc: "height of the band's lower edge" },
  },
  slots: { wall: "mud_brick_mid", band: "terracotta", top: "mud_brick_light" },
  build(p, s) {
    const soup = new Soup();
    const ring = (y: number): Vec3[] => {
      const inset = p.batter * y;
      return rectRing(-p.w / 2 + inset, p.w / 2 - inset, -p.d / 2 + inset, p.d / 2 - inset, y);
    };
    const topInset = 2 * p.batter * p.h;
    requireFeature(Math.min(p.w, p.d) - topInset, STYLE.minFeature, "battered_wall top width");
    if (p.band > 0) {
      if (p.bandAt + p.band > p.h) throw new Error("battered_wall band does not fit under the wall top");
      requireFeature(p.band, STYLE.minFeature, "battered_wall band height");
      sides(soup, ring(0), ring(p.bandAt), s.wall);
      sides(soup, ring(p.bandAt), ring(p.bandAt + p.band), s.band);
      sides(soup, ring(p.bandAt + p.band), ring(p.h), s.wall);
    } else {
      sides(soup, ring(0), ring(p.h), s.wall);
    }
    if (p.top === 1) capUp(soup, ring(p.h), s.top);
    return soup;
  },
});

export const flatRoof = definePart({
  name: "flat_roof",
  doc: "A flat roof slab with a low parapet around it. Place it on top of a wall.",
  params: {
    w: { ...DIM, def: 1, doc: "outer width along X" },
    d: { ...DIM, def: 1, doc: "outer depth along Z" },
    slab: { min: 0.02, max: 1, def: 0.06, doc: "slab thickness" },
    parapet: { min: 0, max: 1, def: STYLE.parapetHeight, doc: "parapet height above the slab (0 for none)" },
    rim: { min: STYLE.minFeature, max: 1, def: STYLE.parapetThickness, doc: "parapet thickness" },
  },
  slots: { roof: "mud_brick_light", parapet: "mud_brick_mid" },
  build(p, s) {
    const soup = new Soup();
    const x = p.w / 2;
    const z = p.d / 2;
    const top = p.slab + p.parapet;
    sides(soup, rectRing(-x, x, -z, z, 0), rectRing(-x, x, -z, z, top), s.parapet);
    if (p.parapet === 0) {
      capUp(soup, rectRing(-x, x, -z, z, top), s.roof);
      return soup;
    }
    requireFeature(Math.min(p.w, p.d) - 2 * p.rim, STYLE.minFeature, "flat_roof floor width");
    const xi = x - p.rim;
    const zi = z - p.rim;
    ledgeUp(soup, rectRing(-x, x, -z, z, top), rectRing(-xi, xi, -zi, zi, top), s.parapet);
    sidesInward(soup, rectRing(-xi, xi, -zi, zi, p.slab), rectRing(-xi, xi, -zi, zi, top), s.parapet);
    capUp(soup, rectRing(-xi, xi, -zi, zi, p.slab), s.roof);
    return soup;
  },
});

export const doorway = definePart({
  name: "doorway",
  doc: "A deep-set doorway: a frame that stands out from the wall around a dark recess. The foot of its back lies on z = 0 (put it on the wall's face at the ground); the frame comes out towards +Z. `lean` tilts the back to follow a battered wall.",
  params: {
    w: { min: 0.12, max: 2, def: STYLE.doorWidth, doc: "opening width" },
    h: { min: 0.2, max: 3, def: STYLE.doorHeight, doc: "opening height" },
    depth: { min: STYLE.minFeature, max: 0.5, def: 0.1, doc: "how far the frame stands out at the ground" },
    frame: { min: STYLE.minFeature, max: 0.5, def: 0.07, doc: "frame thickness" },
    lean: { min: 0, max: 0.3, def: STYLE.batter, doc: "batter of the wall behind (0 for a vertical wall)" },
  },
  slots: { frame: "mud_brick_dark", opening: "opening_dark" },
  build(p, s) {
    const soup = new Soup();
    const xi = p.w / 2;
    const xo = xi + p.frame;
    const yo = p.h + p.frame;
    const zf = p.depth;
    // The back and the recess follow the wall; the front stays upright.
    const back = (y: number): number => -p.lean * y;
    const recess = (y: number): number => p.depth * 0.25 - p.lean * y;
    // Outside of the frame.
    soup.polyToward([[-xo, 0, 0], [-xo, 0, zf], [-xo, yo, zf], [-xo, yo, back(yo)]], [-1, 0, 0], s.frame);
    soup.polyToward([[xo, 0, 0], [xo, 0, zf], [xo, yo, zf], [xo, yo, back(yo)]], [1, 0, 0], s.frame);
    soup.polyToward([[-xo, yo, back(yo)], [-xo, yo, zf], [xo, yo, zf], [xo, yo, back(yo)]], [0, 1, 0], s.frame);
    // Front: two jambs and a lintel.
    soup.polyToward([[-xo, 0, zf], [-xi, 0, zf], [-xi, yo, zf], [-xo, yo, zf]], [0, 0, 1], s.frame);
    soup.polyToward([[xi, 0, zf], [xo, 0, zf], [xo, yo, zf], [xi, yo, zf]], [0, 0, 1], s.frame);
    soup.polyToward([[-xi, p.h, zf], [xi, p.h, zf], [xi, yo, zf], [-xi, yo, zf]], [0, 0, 1], s.frame);
    // Reveals of the recess.
    soup.polyToward([[-xi, 0, recess(0)], [-xi, 0, zf], [-xi, p.h, zf], [-xi, p.h, recess(p.h)]], [1, 0, 0], s.frame);
    soup.polyToward([[xi, 0, recess(0)], [xi, 0, zf], [xi, p.h, zf], [xi, p.h, recess(p.h)]], [-1, 0, 0], s.frame);
    soup.polyToward([[-xi, p.h, recess(p.h)], [-xi, p.h, zf], [xi, p.h, zf], [xi, p.h, recess(p.h)]], [0, -1, 0], s.frame);
    // The dark opening itself.
    soup.polyToward([[-xi, 0, recess(0)], [xi, 0, recess(0)], [xi, p.h, recess(p.h)], [-xi, p.h, recess(p.h)]], [0, 0, 1], s.opening);
    return soup;
  },
});

export const stair = definePart({
  name: "stair",
  doc: "A solid outside stair that climbs towards +X, centred on the origin. Put its high end against a wall or roof edge.",
  params: {
    w: { min: 0.12, max: 6, def: 0.28, doc: "width along Z" },
    rise: { ...DIM, def: STYLE.storey, doc: "total height" },
    run: { ...DIM, def: 0.9, doc: "total length along X" },
    steps: { min: 2, max: 24, def: 5, int: true, doc: "number of steps" },
    back: { min: 0, max: 1, def: 0, int: true, doc: "1 draws the back face under the top step" },
  },
  slots: { step: "mud_brick_light", side: "mud_brick_mid" },
  build(p, s) {
    const soup = new Soup();
    const z = p.w / 2;
    requireFeature(p.run / p.steps, STYLE.minFeature, "stair tread depth");
    for (let i = 0; i < p.steps; i++) {
      const x0 = -p.run / 2 + (i * p.run) / p.steps;
      const x1 = -p.run / 2 + ((i + 1) * p.run) / p.steps;
      const yPrev = (i * p.rise) / p.steps;
      const y = ((i + 1) * p.rise) / p.steps;
      capUp(soup, rectRing(x0, x1, -z, z, y), s.step);
      soup.polyToward([[x0, yPrev, -z], [x0, yPrev, z], [x0, y, z], [x0, y, -z]], [-1, 0, 0], s.step);
      soup.polyToward([[x0, 0, z], [x1, 0, z], [x1, y, z], [x0, y, z]], [0, 0, 1], s.side);
      soup.polyToward([[x0, 0, -z], [x1, 0, -z], [x1, y, -z], [x0, y, -z]], [0, 0, -1], s.side);
    }
    if (p.back === 1) {
      const x = p.run / 2;
      soup.polyToward([[x, 0, -z], [x, 0, z], [x, p.rise, z], [x, p.rise, -z]], [1, 0, 0], s.side);
    }
    return soup;
  },
});

export const ramp = definePart({
  name: "ramp",
  doc: "A solid ramp that climbs towards +X, centred on the origin: quarry ramps, building ramps of monument stages.",
  params: {
    w: { ...DIM, def: 0.5, doc: "width along Z" },
    run: { ...DIM, def: 1, doc: "length along X" },
    h: { ...DIM, def: 0.4, doc: "height at the high end" },
    back: { min: 0, max: 1, def: 0, int: true, doc: "1 draws the back face under the high end" },
  },
  slots: { top: "packed_earth", side: "mud_brick_dark" },
  build(p, s) {
    const soup = new Soup();
    const z = p.w / 2;
    const x0 = -p.run / 2;
    const x1 = p.run / 2;
    soup.polyToward([[x0, 0, -z], [x0, 0, z], [x1, p.h, z], [x1, p.h, -z]], [0, 1, 0], s.top);
    soup.polyToward([[x0, 0, z], [x1, 0, z], [x1, p.h, z]], [0, 0, 1], s.side);
    soup.polyToward([[x0, 0, -z], [x1, 0, -z], [x1, p.h, -z]], [0, 0, -1], s.side);
    if (p.back === 1) soup.polyToward([[x1, 0, -z], [x1, 0, z], [x1, p.h, z], [x1, p.h, -z]], [1, 0, 0], s.side);
    return soup;
  },
});

export const steppedBlock = definePart({
  name: "stepped_block",
  doc: "A stack of slabs, each smaller than the one below: quarry faces, platforms, monument bases.",
  params: {
    w: { ...DIM, def: 2, doc: "width of the lowest slab along X" },
    d: { ...DIM, def: 2, doc: "depth of the lowest slab along Z" },
    h: { ...DIM, def: 0.9, doc: "total height" },
    steps: { min: 1, max: 12, def: 3, int: true, doc: "number of slabs" },
    inset: { min: 0, max: 3, def: 0.2, doc: "how far each slab steps in" },
    backFlush: { min: 0, max: 1, def: 0, int: true, doc: "1 keeps the back (-Z) side vertical" },
    sideFlush: { min: 0, max: 1, def: 0, int: true, doc: "1 keeps both X sides vertical" },
  },
  slots: { side: "chalkstone_shade", top: "chalkstone_pale" },
  build(p, s) {
    const soup = new Soup();
    const ring = (k: number, y: number): Vec3[] => {
      const ix = p.sideFlush === 1 ? 0 : p.inset * k;
      const ib = p.backFlush === 1 ? 0 : p.inset * k;
      return rectRing(-p.w / 2 + ix, p.w / 2 - ix, -p.d / 2 + ib, p.d / 2 - p.inset * k, y);
    };
    const last = p.steps - 1;
    requireFeature(p.d - p.inset * last * (p.backFlush === 1 ? 1 : 2), STYLE.minFeature, "stepped_block top depth");
    if (p.sideFlush === 0) requireFeature(p.w - 2 * p.inset * last, STYLE.minFeature, "stepped_block top width");
    for (let k = 0; k < p.steps; k++) {
      const y0 = (k * p.h) / p.steps;
      const y1 = ((k + 1) * p.h) / p.steps;
      sides(soup, ring(k, y0), ring(k, y1), s.side);
      if (k === last) capUp(soup, ring(k, y1), s.top);
      else ledgeUp(soup, ring(k, y1), ring(k + 1, y1), s.top);
    }
    return soup;
  },
});

export const blockStack = definePart({
  name: "block_stack",
  doc: "Cut blocks stacked in a grid; some of the top layer can be missing (seeded).",
  params: {
    nx: { min: 1, max: 8, def: 2, int: true, doc: "blocks along X" },
    nz: { min: 1, max: 8, def: 2, int: true, doc: "blocks along Z" },
    layers: { min: 1, max: 6, def: 2, int: true, doc: "layers" },
    bw: { ...DIM, def: 0.3, doc: "block width along X" },
    bd: { ...DIM, def: 0.22, doc: "block depth along Z" },
    bh: { ...DIM, def: 0.18, doc: "block height" },
    gap: { min: 0, max: 0.5, def: 0.04, doc: "gap between blocks" },
    missing: { min: 0, max: 63, def: 1, int: true, doc: "blocks left out of the top layer" },
  },
  slots: { side: "chalkstone_shade", top: "chalkstone_pale" },
  build(p, s, rng) {
    const soup = new Soup();
    const columns = p.nx * p.nz;
    if (p.missing >= columns && p.layers === 1) throw new Error("block_stack: every block would be missing");
    // Heights per column: a seeded choice of columns loses its top block.
    const heights: number[] = new Array<number>(columns).fill(p.layers);
    const order = heights.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const a = order[i] ?? 0;
      order[i] = order[j] ?? 0;
      order[j] = a;
    }
    for (let m = 0; m < Math.min(p.missing, columns); m++) {
      const c = order[m] ?? 0;
      heights[c] = p.layers - 1;
    }
    const totalW = p.nx * p.bw + (p.nx - 1) * p.gap;
    const totalD = p.nz * p.bd + (p.nz - 1) * p.gap;
    for (let ix = 0; ix < p.nx; ix++) {
      for (let iz = 0; iz < p.nz; iz++) {
        const layers = heights[ix * p.nz + iz] ?? 0;
        const x0 = -totalW / 2 + ix * (p.bw + p.gap);
        const z0 = -totalD / 2 + iz * (p.bd + p.gap);
        for (let l = 0; l < layers; l++) {
          box(soup, x0, x0 + p.bw, l * p.bh, (l + 1) * p.bh, z0, z0 + p.bd, s.side, l === layers - 1 ? s.top : null);
        }
      }
    }
    return soup;
  },
});

export const ringWall = definePart({
  name: "ring_wall",
  doc: "A round wall with a filled inside: well heads, basins, round bins.",
  params: {
    r: { min: 0.1, max: 6, def: 0.3, doc: "outer radius" },
    t: { min: STYLE.minFeature, max: 2, def: 0.08, doc: "wall thickness" },
    h: { ...DIM, def: 0.28, doc: "height" },
    segs: { min: 6, max: 24, def: 8, int: true, doc: "sides of the ring" },
    fill: { min: 0, max: 12, def: 0.16, doc: "height of the surface inside (water, grain)" },
  },
  slots: { wall: "chalkstone_shade", top: "chalkstone_pale", fill: "river_clear" },
  build(p, s) {
    const soup = new Soup();
    const ri = p.r - p.t;
    requireFeature(ri, STYLE.minFeature, "ring_wall inner radius");
    if (p.fill > p.h) throw new Error("ring_wall fill is above the wall top");
    sides(soup, circleRing(p.r, 0, p.segs), circleRing(p.r, p.h, p.segs), s.wall, soup.group());
    ledgeUp(soup, circleRing(p.r, p.h, p.segs), circleRing(ri, p.h, p.segs), s.top);
    sidesInward(soup, circleRing(ri, p.fill, p.segs), circleRing(ri, p.h, p.segs), s.wall, soup.group());
    capUp(soup, circleRing(ri, p.fill, p.segs), s.fill);
    return soup;
  },
});

export const column = definePart({
  name: "column",
  doc: "A tapered round shaft on a square plinth with a flared capital.",
  params: {
    r: { min: 0.03, max: 1, def: 0.08, doc: "shaft radius at the foot" },
    h: { ...DIM, def: 1, doc: "total height" },
    taper: { min: 0.5, max: 1, def: 0.8, doc: "top radius as a share of the foot radius" },
    segs: { min: 5, max: 16, def: 8, int: true, doc: "sides of the shaft" },
    base: { min: 0.02, max: 1, def: 0.07, doc: "plinth height" },
    cap: { min: 0.02, max: 1, def: 0.09, doc: "capital height" },
  },
  slots: { shaft: "chalkstone_pale", trim: "chalkstone_shade" },
  build(p, s) {
    const soup = new Soup();
    if (p.base + p.cap >= p.h) throw new Error("column: plinth and capital leave no shaft");
    requireFeature(2 * p.r * p.taper, STYLE.minFeature, "column top diameter");
    const half = p.r * 1.3;
    box(soup, -half, half, 0, p.base, -half, half, s.trim, s.trim);
    lathe(soup, [[p.r, p.base], [p.r * p.taper, p.h - p.cap]], p.segs, s.shaft, soup.group());
    const neck = p.r * p.taper * 1.05;
    sides(soup, rectRing(-neck, neck, -neck, neck, p.h - p.cap), rectRing(-half, half, -half, half, p.h), s.trim);
    capUp(soup, rectRing(-half, half, -half, half, p.h), s.trim);
    return soup;
  },
});

export const dome = definePart({
  name: "dome",
  doc: "A smooth dome: kilns, granaries, ovens.",
  params: {
    r: { min: 0.08, max: 6, def: 0.5, doc: "radius at the base" },
    h: { min: 0.05, max: 6, def: 0.5, doc: "height" },
    segs: { min: 6, max: 24, def: 10, int: true, doc: "sides" },
    rings: { min: 2, max: 8, def: 3, int: true, doc: "rings from base to top" },
  },
  slots: { dome: "mud_brick_light" },
  build(p, s) {
    const soup = new Soup();
    const profile: [number, number][] = [];
    for (let k = 0; k <= p.rings; k++) {
      const a = (k / p.rings) * (Math.PI / 2);
      profile.push([k === p.rings ? 0 : p.r * Math.cos(a), p.h * Math.sin(a)]);
    }
    lathe(soup, profile, p.segs, s.dome, soup.group());
    return soup;
  },
});

export const silo = definePart({
  name: "silo",
  doc: "A round grain bin: a drum that narrows upwards under a dome, with a flat lid on top. Rows of them are the silhouette cue of a granary.",
  params: {
    r: { min: 0.1, max: 6, def: 0.4, doc: "radius at the ground" },
    h: { min: 0.2, max: 6, def: 1, doc: "total height" },
    drum: { min: 0.1, max: 0.9, def: 0.55, doc: "share of the height that is the drum" },
    taper: { min: 0.5, max: 1, def: 0.88, doc: "radius at the top of the drum as a share of the foot radius" },
    segs: { min: 6, max: 24, def: 10, int: true, doc: "sides" },
    rings: { min: 2, max: 8, def: 3, int: true, doc: "rings of the dome" },
    lid: { min: 0, max: 0.8, def: 0.26, doc: "radius of the lid as a share of the foot radius (0 for a closed dome)" },
  },
  slots: { wall: "mud_brick_mid", dome: "mud_brick_light", lid: "mud_brick_dark" },
  build(p, s) {
    const soup = new Soup();
    const neck = p.r * p.taper;
    const drumTop = p.h * p.drum;
    lathe(soup, [[p.r, 0], [neck, drumTop]], p.segs, s.wall, soup.group());
    const lidR = p.r * p.lid;
    if (lidR === 0) {
      const profile: [number, number][] = [];
      for (let k = 0; k <= p.rings; k++) {
        const a = (k / p.rings) * (Math.PI / 2);
        profile.push([k === p.rings ? 0 : neck * Math.cos(a), drumTop + (p.h - drumTop) * Math.sin(a)]);
      }
      lathe(soup, profile, p.segs, s.dome, soup.group());
      return soup;
    }
    requireFeature(2 * lidR, STYLE.minFeature, "silo lid width");
    if (lidR >= neck) throw new Error("silo: the lid is wider than the top of the drum");
    // The dome stops where it is as wide as the lid; the lid stands one feature size above it.
    const lidH = STYLE.minFeature;
    const domeH = p.h - drumTop - lidH;
    requireFeature(domeH, STYLE.minFeature, "silo dome height");
    const cos = lidR / neck;
    const sin = Math.sqrt(1 - cos * cos);
    const profile: [number, number][] = [];
    for (let k = 0; k <= p.rings; k++) {
      const t = k / p.rings;
      // Even steps in height along the arc; the last ring is exactly the lid's rim.
      const y = t * sin;
      const x = k === p.rings ? cos : Math.sqrt(1 - y * y);
      profile.push([neck * x, drumTop + (domeH * y) / sin]);
    }
    lathe(soup, profile, p.segs, s.dome, soup.group());
    lathe(soup, [[lidR, p.h - lidH], [lidR, p.h]], p.segs, s.lid, soup.group());
    capUp(soup, circleRing(lidR, p.h, p.segs), s.lid);
    return soup;
  },
});
