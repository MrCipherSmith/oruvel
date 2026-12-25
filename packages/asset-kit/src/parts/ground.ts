// Ground parts: flat pieces that tile edge to edge (dirt path pieces, rows of furrows and crops)
// and loose things that lie on the ground (rocks, rubble).

import { Soup, type Vec3 } from "../geometry.js";
import { STYLE } from "../style.js";
import { definePart, requireFeature } from "./common.js";

const DIM = { min: STYLE.minFeature, max: 12 } as const;

/** Unit vectors of the four tile edges in the order the outline walks them: +X, +Z, -X, -Z. */
const EDGE_DIRS: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

interface OutlinePoint {
  readonly x: number;
  readonly z: number;
  /** True when the edge from this point to the next one lies on the tile edge (an open arm end). */
  readonly open: boolean;
}

/**
 * Outline of a path piece: a hub of half-width `half` with an arm to every chosen tile edge.
 * Corners between two arms get a fillet, corners with no arm are cut off, and a corner beside
 * one arm is straight. Two outlines built with the same arms have the same point count, so a
 * band can be drawn between an outer and an inner one.
 */
function pathOutline(arms: readonly boolean[], edge: number, half: number, chamfer: number, fillet: number): OutlinePoint[] {
  const points: OutlinePoint[] = [];
  for (let k = 0; k < 4; k++) {
    const u = EDGE_DIRS[k] ?? [1, 0];
    const l = EDGE_DIRS[(k + 1) % 4] ?? [0, 1];
    const here = arms[k] === true;
    const next = arms[(k + 1) % 4] === true;
    const at = (alongU: number, alongL: number, open = false): OutlinePoint => ({
      x: u[0] * alongU + l[0] * alongL,
      z: u[1] * alongU + l[1] * alongL,
      open,
    });
    if (here) {
      points.push(at(edge, -half, true));
      points.push(at(edge, half));
    }
    if (here && next) {
      points.push(at(half + fillet, half));
      points.push(at(half, half + fillet));
    } else if (!here && !next) {
      points.push(at(half, half - chamfer));
      points.push(at(half - chamfer, half));
    }
  }
  return points;
}

/** The params of `path_tile` that give a piece its shape; `paved_tile` has the same. */
export interface PathShape {
  readonly pz: number;
  readonly px: number;
  readonly nz: number;
  readonly nx: number;
  readonly size: number;
  readonly w: number;
  readonly verge: number;
  readonly h: number;
  readonly chamfer: number;
  readonly fillet: number;
}

/** Draws the track, the verge and the outer sides of a path piece. */
export function drawPath(soup: Soup, p: PathShape, s: { readonly track: number; readonly verge: number; readonly side: number }): void {
  const arms = [p.px === 1, p.pz === 1, p.nx === 1, p.nz === 1];
  const edge = p.size / 2;
  const outerHalf = p.w / 2;
  const innerHalf = outerHalf - p.verge;
  requireFeature(2 * innerHalf, STYLE.minFeature, "path_tile track width");
  // A cut corner and a fillet keep the verge the same width on the diagonal.
  const shift = (2 - Math.SQRT2) * p.verge;
  const innerChamfer = Math.max(0, p.chamfer - shift);
  const innerFillet = p.fillet + shift;
  if (p.chamfer >= outerHalf) throw new Error("path_tile: the chamfer is wider than half the path");
  if (outerHalf + p.fillet >= edge) throw new Error("path_tile: path and fillet do not fit on the tile");
  const outer = pathOutline(arms, edge, outerHalf, p.chamfer, p.fillet);
  const inner = pathOutline(arms, edge, innerHalf, innerChamfer, innerFillet);
  const up: Vec3 = [0, 1, 0];
  const top = (q: OutlinePoint): Vec3 => [q.x, p.h, q.z];
  // Track: a fan from the centre. Every piece is star-shaped around its hub.
  // The outline walks from +X to +Z, which is clockwise seen from above; a fan that starts at
  // the centre and goes round the other way faces up.
  const ring = inner.map(top).reverse();
  const first = ring[0];
  if (first === undefined) throw new Error("path_tile: empty outline");
  soup.poly([[0, p.h, 0], ...ring, first], s.track);
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % outer.length];
    const ia = inner[i];
    const ib = inner[(i + 1) % inner.length];
    if (a === undefined || b === undefined || ia === undefined || ib === undefined || a.open) continue;
    soup.polyToward([top(a), top(b), top(ib), top(ia)], up, s.verge);
    soup.polyToward([[a.x, 0, a.z], [b.x, 0, b.z], top(b), top(a)], [b.z - a.z, 0, a.x - b.x], s.side);
  }
}

/**
 * The track of a path piece cut into slabs with open joints: squares in the hub, and in each arm
 * two squares or one slab across, so that the joints do not run through. Points are [x, z].
 */
export function pathCells(p: PathShape, joint: number): (readonly [number, number])[][] {
  const arms = [p.px === 1, p.pz === 1, p.nx === 1, p.nz === 1];
  const edge = p.size / 2;
  const half = p.w / 2 - p.verge;
  const gap = joint / 2;
  const cut = Math.max(0, p.chamfer - (2 - Math.SQRT2) * p.verge);
  const cells: (readonly [number, number])[][] = [];
  const quad = (u: readonly [number, number], l: readonly [number, number], a0: number, a1: number, b0: number, b1: number): void => {
    const at = (a: number, b: number): readonly [number, number] => [u[0] * a + l[0] * b, u[1] * a + l[1] * b];
    cells.push([at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)]);
  };
  for (let k = 0; k < 4; k++) {
    const u = EDGE_DIRS[k] ?? [1, 0];
    const l = EDGE_DIRS[(k + 1) % 4] ?? [0, 1];
    const here = arms[k] === true;
    if (!here && arms[(k + 1) % 4] !== true && cut > gap) {
      // The hub's corner is cut off here, and its slab with it.
      const at = (a: number, b: number): readonly [number, number] => [u[0] * a + l[0] * b, u[1] * a + l[1] * b];
      cells.push([at(gap, gap), at(half - gap, gap), at(half - gap, half - cut), at(half - cut, half - gap), at(gap, half - gap)]);
    } else {
      quad(u, l, gap, half - gap, gap, half - gap);
    }
    if (!here) continue;
    // The joint on the tile edge is shared with the neighbour's.
    if (k % 2 === 0) {
      quad(u, l, half + gap, edge - gap, gap - half, half - gap);
    } else {
      quad(u, l, half + gap, edge - gap, gap - half, -gap);
      quad(u, l, half + gap, edge - gap, gap, half - gap);
    }
  }
  return cells;
}

export const pathTile = definePart({
  name: "path_tile",
  doc: "A flat piece of trodden path on one tile: a hub with an arm to each chosen tile edge, a lighter track inside a darker verge. Arms end exactly on the tile edge with no end face, so pieces join edge to edge.",
  params: {
    pz: { min: 0, max: 1, def: 1, int: true, doc: "1 for an arm to the +Z edge" },
    px: { min: 0, max: 1, def: 0, int: true, doc: "1 for an arm to the +X edge" },
    nz: { min: 0, max: 1, def: 1, int: true, doc: "1 for an arm to the -Z edge" },
    nx: { min: 0, max: 1, def: 0, int: true, doc: "1 for an arm to the -X edge" },
    size: { min: 0.5, max: 4, def: STYLE.tile, doc: "tile size: arms reach size / 2" },
    w: { min: 0.2, max: 4, def: 0.68, doc: "path width, verges included" },
    verge: { min: STYLE.minFeature, max: 1, def: 0.09, doc: "width of the darker verge on each side" },
    h: { ...DIM, def: STYLE.minFeature, doc: "height above the ground" },
    chamfer: { min: 0, max: 1, def: 0.16, doc: "how much an outer corner of the hub is cut off" },
    fillet: { min: 0, max: 1, def: 0.07, doc: "how far the corner between two arms is filled in" },
  },
  slots: { track: "packed_earth", verge: "soil_dry", side: "mud_brick_dark" },
  build(p, s) {
    const soup = new Soup();
    drawPath(soup, p, s);
    return soup;
  },
});

export const pathRamp = definePart({
  name: "path_ramp",
  doc: "A sloped piece of path that climbs one terrain level to the +Z tile edge: packed earth held by a low kerb on each side and by treads laid across. Its two ends have the cross-section of `path_tile` and no end face, so it joins flat path pieces at both levels.",
  params: {
    run: { min: 0.25, max: 4, def: STYLE.tile, doc: "length of the slope along Z; its top end lies on the +Z tile edge" },
    rise: { min: STYLE.minFeature, max: 2, def: STYLE.heightStep, doc: "how much it climbs" },
    size: { min: 0.5, max: 4, def: STYLE.tile, doc: "tile size: the top end is at z = size / 2" },
    w: { min: 0.2, max: 4, def: 0.68, doc: "path width, verges included" },
    verge: { min: STYLE.minFeature, max: 1, def: 0.09, doc: "width of the verge on each side, which the kerb stands on" },
    h: { ...DIM, def: STYLE.minFeature, doc: "thickness of the path at both ends" },
    kerb: { ...DIM, def: 0.07, doc: "height of the kerbs above the slope" },
    inset: { ...DIM, def: 0.05, doc: "how far the kerbs stop short of both ends" },
    treads: { min: 0, max: 8, def: 3, int: true, doc: "number of treads across the track, evenly spaced" },
    tread: { ...DIM, def: 0.1, doc: "width of one tread along the slope" },
  },
  slots: { track: "packed_earth", verge: "soil_dry", side: "mud_brick_dark", kerb: "wood_dark", tread: "wood_warm" },
  build(p, s) {
    const soup = new Soup();
    const z1 = p.size / 2;
    const z0 = z1 - p.run;
    const outer = p.w / 2;
    const inner = outer - p.verge;
    requireFeature(2 * inner, STYLE.minFeature, "path_ramp track width");
    if (p.run > p.size) throw new Error("path_ramp: the slope is longer than its tile");
    if (2 * p.inset + STYLE.minFeature > p.run) throw new Error("path_ramp: no kerb is left between the insets");
    if ((p.treads + 1) * p.tread > p.run) throw new Error("path_ramp: the treads do not fit on the slope");
    const surface = (z: number): number => p.h + (p.rise * (z - z0)) / p.run;
    const up: Vec3 = [0, 1, 0];
    /** A strip of the slope between two x and two z. */
    const strip = (xa: number, xb: number, za: number, zb: number, slot: number, lift = 0): void => {
      soup.polyToward([[xa, surface(za) + lift, za], [xb, surface(za) + lift, za], [xb, surface(zb) + lift, zb], [xa, surface(zb) + lift, zb]], up, slot);
    };
    // Track and treads share one plane, strip after strip, so nothing overlaps.
    let from = z0;
    for (let i = 0; i < p.treads; i++) {
      const middle = z0 + ((i + 1) * p.run) / (p.treads + 1);
      strip(-inner, inner, from, middle - p.tread / 2, s.track);
      strip(-inner, inner, middle - p.tread / 2, middle + p.tread / 2, s.tread);
      from = middle + p.tread / 2;
    }
    strip(-inner, inner, from, z1, s.track);
    const k0 = z0 + p.inset;
    const k1 = z1 - p.inset;
    for (const side of [-1, 1]) {
      const xo = side * outer;
      const xi = side * inner;
      const out: Vec3 = [side, 0, 0];
      // The retaining face down to the lower ground; at the top end it hides the terrain's step.
      soup.polyToward([[xo, 0, z0], [xo, 0, z1], [xo, surface(z1), z1], [xo, surface(z0), z0]], out, s.side);
      strip(xi, xo, z0, k0, s.verge);
      strip(xi, xo, k1, z1, s.verge);
      strip(xi, xo, k0, k1, s.kerb, p.kerb);
      const face = (x: number): Vec3[] => [[x, surface(k0), k0], [x, surface(k1), k1], [x, surface(k1) + p.kerb, k1], [x, surface(k0) + p.kerb, k0]];
      soup.polyToward(face(xo), out, s.kerb);
      soup.polyToward(face(xi), [-side, 0, 0], s.kerb);
      const end = (z: number): Vec3[] => [[xi, surface(z), z], [xo, surface(z), z], [xo, surface(z) + p.kerb, z], [xi, surface(z) + p.kerb, z]];
      soup.polyToward(end(k0), [0, 0, -1], s.kerb);
      soup.polyToward(end(k1), [0, 0, 1], s.kerb);
    }
    return soup;
  },
});

export const ridgeRows = definePart({
  name: "ridge_rows",
  doc: "Parallel raised rows that run along X, evenly spaced along Z: furrows, crop rows, reed fences. With w and d equal to whole tiles and no end faces the rows of neighbouring tiles join.",
  params: {
    w: { ...DIM, def: 1, doc: "length of the rows along X" },
    d: { ...DIM, def: 1, doc: "extent of the set of rows along Z" },
    rows: { min: 1, max: 24, def: 4, int: true, doc: "number of rows" },
    base: { ...DIM, def: 0.16, doc: "width of one row at its foot" },
    top: { min: 0, max: 12, def: 0.07, doc: "width of one row at its top (0 for a sharp ridge)" },
    h: { ...DIM, def: 0.12, doc: "height of the rows" },
    segs: { min: 1, max: 12, def: 1, int: true, doc: "pieces each row is cut into along X" },
    gap: { min: 0, max: 2, def: 0, doc: "gap between pieces; half a gap is left at each end of the row" },
    ends: { min: 0, max: 1, def: 1, int: true, doc: "1 draws end faces where a piece has no gap beside it (0 for tiles that join)" },
  },
  slots: { side: "soil_dry", top: "packed_earth" },
  build(p, s) {
    const soup = new Soup();
    const pitch = p.d / p.rows;
    if (p.base > pitch + 1e-9) throw new Error("ridge_rows: the rows overlap (base is wider than d / rows)");
    if (p.top > p.base) throw new Error("ridge_rows: the top is wider than the base");
    if (p.top > 0) requireFeature(p.top, STYLE.minFeature, "ridge_rows top width");
    const length = p.w / p.segs;
    requireFeature(length - p.gap, STYLE.minFeature, "ridge_rows piece length");
    const bw = p.base / 2;
    const tw = p.top / 2;
    for (let r = 0; r < p.rows; r++) {
      const zc = -p.d / 2 + (r + 0.5) * pitch;
      for (let k = 0; k < p.segs; k++) {
        const x0 = -p.w / 2 + k * length + p.gap / 2;
        const x1 = -p.w / 2 + (k + 1) * length - p.gap / 2;
        soup.polyToward([[x0, 0, zc + bw], [x1, 0, zc + bw], [x1, p.h, zc + tw], [x0, p.h, zc + tw]], [0, 0, 1], s.side);
        soup.polyToward([[x0, 0, zc - bw], [x1, 0, zc - bw], [x1, p.h, zc - tw], [x0, p.h, zc - tw]], [0, 0, -1], s.side);
        if (tw > 0) soup.polyToward([[x0, p.h, zc - tw], [x0, p.h, zc + tw], [x1, p.h, zc + tw], [x1, p.h, zc - tw]], [0, 1, 0], s.top);
        if (p.gap > 0 || p.ends === 1) {
          const end = (x: number): Vec3[] => tw > 0
            ? [[x, 0, zc - bw], [x, 0, zc + bw], [x, p.h, zc + tw], [x, p.h, zc - tw]]
            : [[x, 0, zc - bw], [x, 0, zc + bw], [x, p.h, zc]];
          if (p.gap > 0 || k === 0) soup.polyToward(end(x0), [-1, 0, 0], s.side);
          if (p.gap > 0 || k === p.segs - 1) soup.polyToward(end(x1), [1, 0, 0], s.side);
        }
      }
    }
    return soup;
  },
});

export const rock = definePart({
  name: "rock",
  doc: "A faceted boulder with a seeded outline. Every facet is flat.",
  params: {
    r: { min: 0.06, max: 3, def: 0.3, doc: "radius at the ground" },
    h: { ...DIM, def: 0.3, doc: "height" },
    sides: { min: 5, max: 9, def: 6, int: true, doc: "corners of the outline" },
    rough: { min: 0, max: 0.4, def: 0.22, doc: "how uneven the outline is (0 for a regular shape)" },
  },
  slots: { rock: "rock_umber", top: "dune_ochre" },
  build(p, s, rng) {
    const soup = new Soup();
    const foot: Vec3[] = [];
    const shoulder: Vec3[] = [];
    const crown: Vec3[] = [];
    const start = rng.range(0, Math.PI * 2);
    // The crown sits off centre, so that no two rocks have the same lean.
    const ox = p.r * 0.18 * rng.range(-1, 1);
    const oz = p.r * 0.18 * rng.range(-1, 1);
    for (let i = 0; i < p.sides; i++) {
      const a = start + ((i + rng.range(-0.25, 0.25)) / p.sides) * Math.PI * 2;
      const reach = p.r * (1 - p.rough * rng.next());
      const cx = Math.cos(a);
      const cz = Math.sin(a);
      foot.push([cx * reach, 0, cz * reach]);
      const mid = reach * rng.range(0.8, 0.94);
      shoulder.push([ox * 0.5 + cx * mid, p.h * rng.range(0.45, 0.65), oz * 0.5 + cz * mid]);
      const high = reach * rng.range(0.46, 0.62);
      crown.push([ox + cx * high, p.h * (1 - p.rough * 0.6 * rng.next()), oz + cz * high]);
    }
    const peak: Vec3 = [ox, p.h, oz];
    const centre: Vec3 = [ox * 0.5, p.h * 0.4, oz * 0.5];
    // One face per triangle: the facets stay crisp even where four corners do not share a plane.
    const facet = (a: Vec3 | undefined, b: Vec3 | undefined, c: Vec3 | undefined, slot: number): void => {
      if (a === undefined || b === undefined || c === undefined) return;
      const mid: Vec3 = [(a[0] + b[0] + c[0]) / 3 - centre[0], (a[1] + b[1] + c[1]) / 3 - centre[1], (a[2] + b[2] + c[2]) / 3 - centre[2]];
      soup.polyToward([a, b, c], mid, slot);
    };
    for (let i = 0; i < p.sides; i++) {
      const j = (i + 1) % p.sides;
      facet(foot[i], foot[j], shoulder[j], s.rock);
      facet(foot[i], shoulder[j], shoulder[i], s.rock);
      facet(shoulder[i], shoulder[j], crown[j], s.rock);
      facet(shoulder[i], crown[j], crown[i], s.rock);
      facet(crown[i], crown[j], peak, s.top);
    }
    return soup;
  },
});

export const rubble = definePart({
  name: "rubble",
  doc: "Broken chunks scattered over an area (seeded): each a block with a tilted top, turned at its own angle. What is left of a fallen or burnt building.",
  params: {
    w: { ...DIM, def: 0.9, doc: "width of the area along X" },
    d: { ...DIM, def: 0.9, doc: "depth of the area along Z" },
    count: { min: 1, max: 40, def: 7, int: true, doc: "number of chunks" },
    size: { ...DIM, def: 0.2, doc: "typical chunk length" },
    h: { ...DIM, def: 0.12, doc: "typical chunk height" },
  },
  slots: { side: "mud_brick_dark", top: "mud_brick_mid" },
  build(p, s, rng) {
    const soup = new Soup();
    const longest = p.size * 1.25;
    const reachMax = Math.hypot(longest, p.size) / 2;
    if (2 * reachMax > Math.min(p.w, p.d)) throw new Error("rubble: the chunks are too large for the area");
    // One chunk per cell of a grid, in a seeded choice of cells, so that chunks spread out.
    const nx = Math.max(1, Math.ceil(Math.sqrt((p.count * p.w) / p.d)));
    const nz = Math.ceil(p.count / nx);
    const cells = Array.from({ length: nx * nz }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      const a = cells[i] ?? 0;
      cells[i] = cells[j] ?? 0;
      cells[j] = a;
    }
    const clamp = (v: number, limit: number): number => Math.max(-limit, Math.min(limit, v));
    for (let i = 0; i < p.count; i++) {
      const cell = cells[i] ?? 0;
      const sx = p.size * rng.range(0.7, 1.25);
      const sz = p.size * rng.range(0.55, 1);
      const height = p.h * rng.range(0.6, 1.5);
      const tilt = rng.range(-0.45, 0.45);
      const yaw = rng.range(0, Math.PI);
      const reach = Math.hypot(sx, sz) / 2;
      const cx = clamp(-p.w / 2 + ((cell % nx) + rng.range(0.2, 0.8)) * (p.w / nx), p.w / 2 - reach);
      const cz = clamp(-p.d / 2 + (Math.floor(cell / nx) + rng.range(0.2, 0.8)) * (p.d / nz), p.d / 2 - reach);
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const corner = (lx: number, lz: number, y: number): Vec3 => [cx + lx * cos + lz * sin, y, cz - lx * sin + lz * cos];
      // Local corners, counter-clockwise seen from above; the top slopes along the chunk's length.
      const local: readonly (readonly [number, number])[] = [[sx / 2, sz / 2], [sx / 2, -sz / 2], [-sx / 2, -sz / 2], [-sx / 2, sz / 2]];
      const low = local.map(([lx, lz]) => corner(lx, lz, 0));
      const high = local.map(([lx, lz]) => corner(lx, lz, Math.max(STYLE.minFeature, height * (1 + (tilt * lx) / (sx / 2)))));
      for (let k = 0; k < 4; k++) {
        const a = low[k], b = low[(k + 1) % 4], c = high[(k + 1) % 4], e = high[k];
        if (a === undefined || b === undefined || c === undefined || e === undefined) continue;
        soup.polyToward([a, b, c, e], [(a[0] + b[0]) / 2 - cx, 0, (a[2] + b[2]) / 2 - cz], s.side);
      }
      soup.polyToward(high, [0, 1, 0], s.top);
    }
    return soup;
  },
});
