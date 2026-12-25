// The bodies of the people (pure). They are this project's own design, made by code like
// every other model: rings laid one over another and joined into sleeves ("lofts"), so a limb
// tapers, a tunic flares and a joint bends without a gap. The look is the style guide's: chunky,
// toy-like, flat palette colours, a large head. The guide for the proportions, the clothes and the
// outlines are the project's own design sheets, `docs/planning/art/figure-sheets/`; they were
// looked at, and no point of a body is measured, traced or converted from them.
//
// The measures of a build (adult, child), the shape of a body (man, woman, child) and the cut of the
// garment come from the content table `data/figures.json`; every cut is one mesh. Each has a full body and a simple one for the far
// zoom steps, on the same skeleton and the same clips.
//
// Every vertex follows one or two bones. The ring at a joint is shared half and half, which
// is what lets an elbow or a knee bend smoothly.
//
// The figure is 1 unit tall, faces +z, and its left side is at -x.

import type { FigureCutDef, FigureMeasures, FigureShape } from "@rc/content";

import type { Rig } from "./rig.js";

export const HIPS = 0;
export const CHEST = 1;
export const HEAD = 2;
export const UPPER_ARM_L = 3;
export const FOREARM_L = 4;
export const UPPER_ARM_R = 5;
export const FOREARM_R = 6;
export const THIGH_L = 7;
export const SHIN_L = 8;
export const FOOT_L = 9;
export const THIGH_R = 10;
export const SHIN_R = 11;
export const FOOT_R = 12;

/** The skeleton of a build. */
export function rigOf(m: FigureMeasures): Rig {
  const { shoulderOut, legApart } = m;
  return {
    bones: [
      { name: "hips", parent: -1, pivot: [0, m.hip, 0] },
      { name: "chest", parent: HIPS, pivot: [0, m.waist, 0] },
      { name: "head", parent: CHEST, pivot: [0, m.neck, 0] },
      { name: "upper_arm.l", parent: CHEST, pivot: [-shoulderOut, m.shoulder, 0] },
      { name: "forearm.l", parent: UPPER_ARM_L, pivot: [-shoulderOut, m.elbow, 0] },
      { name: "upper_arm.r", parent: CHEST, pivot: [shoulderOut, m.shoulder, 0] },
      { name: "forearm.r", parent: UPPER_ARM_R, pivot: [shoulderOut, m.elbow, 0] },
      { name: "thigh.l", parent: HIPS, pivot: [-legApart, m.hip, 0] },
      { name: "shin.l", parent: THIGH_L, pivot: [-legApart, m.knee, 0] },
      { name: "foot.l", parent: SHIN_L, pivot: [-legApart, m.ankle, 0] },
      { name: "thigh.r", parent: HIPS, pivot: [legApart, m.hip, 0] },
      { name: "shin.r", parent: THIGH_R, pivot: [legApart, m.knee, 0] },
      { name: "foot.r", parent: SHIN_R, pivot: [legApart, m.ankle, 0] },
    ],
  };
}

/** What a vertex's alpha says: whose colour it takes. Under all of them its own colour is a shade that multiplies. */
export const MASK_OWN = 0;
export const MASK_SKIN = 0.25;
export const MASK_ACCENT = 0.5;
export const MASK_CLOTH = 1;

export interface SkinnedGeometry {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** RGB and, in alpha, the mask: whose colour the vertex takes (`MASK_*`). */
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
  /** Four bone numbers and four weights per vertex; two are used. */
  readonly boneIndices: Float32Array;
  readonly boneWeights: Float32Array;
  readonly triangles: number;
}

/** The colours that are the same on everybody, as "#rrggbb" from the palette. */
export interface BodyColors {
  readonly hair: string;
  readonly sandal: string;
  /** The cord round the waist. */
  readonly cord: string;
  /** The chest of a kilt, whose skirt alone takes the person's colour. */
  readonly linen: string;
}

/** The parts that take a colour of the person, and the shaded inside of a garment. */
type Paint = "skin" | "cloth" | "accent" | "cloth-shade" | "accent-shade";
const PAINTS: Readonly<Record<string, readonly [shade: number, mask: number]>> = {
  "skin": [1, MASK_SKIN], "cloth": [1, MASK_CLOTH], "accent": [1, MASK_ACCENT], "cloth-shade": [0.55, MASK_CLOTH], "accent-shade": [0.55, MASK_ACCENT],
  "cloth-dim": [0.76, MASK_CLOTH],
};

type Weight = readonly [bone: number, other: number, shareOfOther: number];
type Point = readonly [number, number, number];

export interface RingVertex {
  readonly at: Point;
  readonly weight: Weight;
}

export class Builder {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly bones: number[] = [];
  readonly weights: number[] = [];
  readonly indices: number[] = [];
  /** Vertices that share a place and a group share a normal: a limb is smooth, a cut is sharp. */
  readonly groups: number[] = [];
  private nextGroup = 1;

  group(): number {
    return this.nextGroup++;
  }

  private vertex(v: RingVertex, color: string, group: number): number {
    const index = this.positions.length / 3;
    this.positions.push(v.at[0], v.at[1], v.at[2]);
    const paint = PAINTS[color];
    if (paint !== undefined) this.colors.push(paint[0], paint[0], paint[0], paint[1]);
    else {
      const value = Number.parseInt(color.slice(1), 16);
      this.colors.push(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, MASK_OWN);
    }
    this.bones.push(v.weight[0], v.weight[1], 0, 0);
    this.weights.push(1 - v.weight[2], v.weight[2], 0, 0);
    this.groups.push(group);
    return index;
  }

  /** A flat or bent face of three or four corners, counter-clockwise seen from outside. */
  face(corners: readonly RingVertex[], color: string, group: number): void {
    const first = corners.map((corner) => this.vertex(corner, color, group));
    for (let i = 1; i < first.length - 1; i++) this.indices.push(first[0] ?? 0, first[i] ?? 0, first[i + 1] ?? 0);
  }

  /** Joins two rings of the same number of corners, the upper one first; `colorOf` may differ by side. A group below 0 gives every side its own: flat faces. */
  sleeve(first: readonly RingVertex[], second: readonly RingVertex[], colorOf: (side: number) => string, group: number): void {
    const n = first.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = first[i];
      const b = first[j];
      const c = second[j];
      const d = second[i];
      if (a && b && c && d) this.face([a, b, c, d], colorOf(i), group < 0 ? this.group() : group);
    }
  }

  /** Closes a ring with a fan about its middle. `up` says which way the lid looks. */
  lid(ring: readonly RingVertex[], color: string, up: boolean, group: number): void {
    // A ring in its own order looks down (see `ring`).
    const corners = up ? [...ring].reverse() : ring;
    this.face(corners, color, group);
  }

  /** A face whose corners may come in either order: it is turned to look along `out`. */
  faceToward(corners: readonly RingVertex[], out: Point, color: string, group: number): void {
    const [a, b, c] = corners;
    if (!a || !b || !c) return;
    const u = b.at.map((value, i) => value - (a.at[i] ?? 0)) as [number, number, number];
    const v = c.at.map((value, i) => value - (a.at[i] ?? 0)) as [number, number, number];
    const along = (u[1] * v[2] - u[2] * v[1]) * out[0] + (u[2] * v[0] - u[0] * v[2]) * out[1] + (u[0] * v[1] - u[1] * v[0]) * out[2];
    this.face(along < 0 ? [...corners].reverse() : corners, color, group);
  }

  /** A block between two corners, without the faces named in `skip`. */
  block(low: Point, high: Point, color: string, weight: Weight, skip: readonly ("-x" | "+x" | "-y" | "+y" | "-z" | "+z")[] = []): void {
    const corner = (x: number, y: number, z: number): RingVertex => ({ at: [x > 0 ? high[0] : low[0], y > 0 ? high[1] : low[1], z > 0 ? high[2] : low[2]], weight });
    if (!skip.includes("-x")) this.faceToward([corner(0, 0, 0), corner(0, 0, 1), corner(0, 1, 1), corner(0, 1, 0)], [-1, 0, 0], color, 0);
    if (!skip.includes("+x")) this.faceToward([corner(1, 0, 0), corner(1, 0, 1), corner(1, 1, 1), corner(1, 1, 0)], [1, 0, 0], color, 0);
    if (!skip.includes("-y")) this.faceToward([corner(0, 0, 0), corner(1, 0, 0), corner(1, 0, 1), corner(0, 0, 1)], [0, -1, 0], color, 0);
    if (!skip.includes("+y")) this.faceToward([corner(0, 1, 0), corner(1, 1, 0), corner(1, 1, 1), corner(0, 1, 1)], [0, 1, 0], color, 0);
    if (!skip.includes("-z")) this.faceToward([corner(0, 0, 0), corner(1, 0, 0), corner(1, 1, 0), corner(0, 1, 0)], [0, 0, -1], color, 0);
    if (!skip.includes("+z")) this.faceToward([corner(0, 0, 1), corner(1, 0, 1), corner(1, 1, 1), corner(0, 1, 1)], [0, 0, 1], color, 0);
  }

  build(): SkinnedGeometry {
    const count = this.positions.length / 3;
    const positions = new Float32Array(this.positions);
    const indices = new Uint32Array(this.indices);
    // Face normals, weighted by area, gathered per place and group.
    const sums = new Map<string, [number, number, number]>();
    const keyOf = (v: number): string =>
      `${String(this.groups[v])}:${String(Math.round((positions[v * 3] ?? 0) * 4096))}:${String(Math.round((positions[v * 3 + 1] ?? 0) * 4096))}:${String(Math.round((positions[v * 3 + 2] ?? 0) * 4096))}`;
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t] ?? 0;
      const b = indices[t + 1] ?? 0;
      const c = indices[t + 2] ?? 0;
      const ux = (positions[b * 3] ?? 0) - (positions[a * 3] ?? 0);
      const uy = (positions[b * 3 + 1] ?? 0) - (positions[a * 3 + 1] ?? 0);
      const uz = (positions[b * 3 + 2] ?? 0) - (positions[a * 3 + 2] ?? 0);
      const vx = (positions[c * 3] ?? 0) - (positions[a * 3] ?? 0);
      const vy = (positions[c * 3 + 1] ?? 0) - (positions[a * 3 + 1] ?? 0);
      const vz = (positions[c * 3 + 2] ?? 0) - (positions[a * 3 + 2] ?? 0);
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      for (const v of [a, b, c]) {
        const key = keyOf(v);
        const sum = sums.get(key) ?? [0, 0, 0];
        sum[0] += nx;
        sum[1] += ny;
        sum[2] += nz;
        sums.set(key, sum);
      }
    }
    const normals = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) {
      const sum = sums.get(keyOf(v)) ?? [0, 1, 0];
      const length = Math.hypot(sum[0], sum[1], sum[2]) || 1;
      normals[v * 3] = sum[0] / length;
      normals[v * 3 + 1] = sum[1] / length;
      normals[v * 3 + 2] = sum[2] / length;
    }
    // The engine's frame is left-handed: it draws the side of a triangle whose corners run the
    // other way round than the cross product above looks, so the corners are handed over reversed.
    for (let t = 0; t < indices.length; t += 3) {
      const b = indices[t + 1] ?? 0;
      indices[t + 1] = indices[t + 2] ?? 0;
      indices[t + 2] = b;
    }
    return {
      positions, normals, indices,
      colors: new Float32Array(this.colors),
      boneIndices: new Float32Array(this.bones),
      boneWeights: new Float32Array(this.weights),
      triangles: indices.length / 3,
    };
  }
}

/**
 * A level ring about (cx, y, cz), counter-clockwise seen from above, starting at the back.
 * `square` above 1 pushes it towards a rounded rectangle, for a body that reads as a block.
 */
export function ring(sides: number, cx: number, y: number, cz: number, rx: number, rz: number, weight: Weight | ((x: number, z: number) => Weight), square = 1): RingVertex[] {
  const out: RingVertex[] = [];
  for (let i = 0; i < sides; i++) {
    // Seen from above with x to the right and z up the page, counter-clockwise is the order
    // `sleeve` and `lid` count on: back, right, front, left.
    const angle = -Math.PI / 2 + ((i + 0.5) / sides) * 2 * Math.PI;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const x = cx + rx * Math.sign(c) * Math.abs(c) ** (1 / square);
    const z = cz + rz * Math.sign(s) * Math.abs(s) ** (1 / square);
    out.push({ at: [x, y, z], weight: typeof weight === "function" ? weight(x - cx, z - cz) : weight });
  }
  return out;
}

export const only = (bone: number): Weight => [bone, bone, 0];
const shared = (bone: number, other: number, shareOfOther = 0.5): Weight => [bone, other, shareOfOther];

/** A ring whose corners are moved one by one: for hair, veils and shawls, whose edges are not level. */
export const bent = (points: readonly RingVertex[], move: (x: number, y: number, z: number) => Point): RingVertex[] => points.map(({ at, weight }) => ({ at: move(at[0], at[1], at[2]), weight }));

const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

/** A body with its garment. `simple` is the one for the far zoom steps: under a half of the triangles, the same outline. */
export function figureBody(m: FigureMeasures, shape: FigureShape, cut: FigureCutDef, colors: BodyColors, simple: boolean): SkinnedGeometry {
  const b = new Builder();
  const all = (color: Paint | string) => (): string => color;
  /** Joins rings from the top down. */
  const loft = (rings: readonly (readonly RingVertex[])[], colorOf: (band: number, side: number) => string, group: number): void => {
    for (let i = 0; i + 1 < rings.length; i++) b.sleeve(rings[i] ?? [], rings[i + 1] ?? [], (side) => colorOf(i, side), group);
  };
  const thick = m.limb;

  // ---- Legs: thigh, knee, ankle, bare below the hem; then a foot on a sole that can pivot on heel and toe.
  for (const side of [-1, 1]) {
    const thigh = side < 0 ? THIGH_L : THIGH_R;
    const shin = side < 0 ? SHIN_L : SHIN_R;
    const foot = side < 0 ? FOOT_L : FOOT_R;
    const x = side * m.legApart;
    const sides = simple ? 4 : 6;
    const legRing = (y: number, z: number, rx: number, rz: number, weight: Weight): RingVertex[] => ring(sides, x, y, z, rx * thick, rz * thick, weight);
    // Narrow at the top, so that a swinging thigh stays inside the skirt.
    const top = legRing(m.hip - 0.03, 0, 0.046, 0.06, only(thigh));
    const knee = legRing(m.knee, 0.004, 0.066, 0.072, shared(thigh, shin));
    const ankle = legRing(m.ankle + 0.022, 0, 0.056, 0.06, only(shin));
    loft([top, knee, ankle], all("skin"), b.group());
    // The foot: heel, instep, toe. The sides of the sole and the strap over the instep are the sandal's.
    const w = 0.058 * thick;
    const corner = (dx: number, y: number, z: number): RingVertex => ({ at: [x + dx, y, z], weight: only(foot) });
    const heel = [corner(-w, 0, m.heel), corner(w, 0, m.heel), corner(w, 0.066, m.heel + 0.008), corner(-w, 0.066, m.heel + 0.008)];
    const instep = [corner(-w - 0.004, 0, 0.045), corner(w + 0.004, 0, 0.045), corner(w + 0.004, 0.07, 0.045), corner(-w - 0.004, 0.07, 0.045)];
    const toe = [corner(-w, 0, m.toe), corner(w, 0, m.toe), corner(w, 0.034, m.toe), corner(-w, 0.034, m.toe)];
    if (simple) b.sleeve(heel, toe, all(colors.sandal), 0);
    else {
      b.sleeve(heel, instep, all(colors.sandal), 0);
      b.sleeve(instep, toe, (s) => (s === 2 ? "skin" : colors.sandal), 0);
    }
    b.lid(heel, colors.sandal, true, 0);
    b.lid(toe, colors.sandal, false, 0);
  }

  // ---- Garment: a sleeveless tunic. The hem follows the legs; a cord parts the skirt from the chest.
  const follow = (share: number) => (dx: number): Weight => (dx < -0.04 ? shared(HIPS, THIGH_L, share) : dx > 0.04 ? shared(HIPS, THIGH_R, share) : only(HIPS));
  // A hem under the knee goes farther with the leg than one over it.
  const long = cut.hem < m.knee;
  const trunkSides = simple ? 6 : 8;
  // Of eight sides 2 to 4 are the front and 4 the left front; of six, 2 is the front and 3 the left front.
  const isFront = (s: number): boolean => (simple ? s === 2 : s >= 2 && s <= 4);
  const isLeftFront = (s: number): boolean => s === (simple ? 3 : 4);
  const trunkRing = (y: number, rx: number, rz: number, weight: Weight | ((dx: number) => Weight), square = 1.7): RingVertex[] => ring(trunkSides, 0, y, 0, rx, rz, weight, square);
  const deep = shape.deep;
  const hem = trunkRing(cut.hem, cut.hemWide, cut.hemDeep, follow(long ? 0.72 : 0.6));
  const middleY = (cut.hem + m.hip) / 2 + 0.01;
  const middle = trunkRing(middleY, (cut.hemWide + shape.hips) / 2, (cut.hemDeep + shape.hips * deep) / 2, follow(long ? 0.4 : 0.25));
  const cordFoot = trunkRing(m.waist - 0.012, shape.waist + 0.006, shape.waist * deep + 0.006, shared(HIPS, CHEST));
  const cordTop = trunkRing(m.waist + 0.024, shape.waist + 0.006, shape.waist * deep + 0.006, only(CHEST));
  const chest = trunkRing(mix(m.waist, m.shoulder, 0.66), shape.chest, shape.chest * deep, only(CHEST));
  const shoulders = trunkRing(m.shoulder + 0.012, shape.shoulders, shape.shoulders * deep * 0.94, only(CHEST), 1.6);
  const collar = trunkRing(m.neck + 0.004, 0.074, 0.07, only(CHEST), 1);
  const skirtColor = (_: number, s: number): string =>
    (cut.over === "apron" && isFront(s)) || (cut.over === "sash" && isLeftFront(s)) ? "accent" : "cloth";
  const top: Paint | string = cut.chest === "linen" ? colors.linen : "cloth";
  loft(simple ? [cordFoot, hem] : [cordFoot, middle, hem], skirtColor, b.group());
  b.sleeve(cordTop, cordFoot, all(colors.cord), 0);
  loft(simple ? [collar, shoulders, cordTop] : [collar, shoulders, chest, cordTop], all(top), b.group());
  if (!simple) {
    // The shaded inside of the skirt.
    b.lid(hem, "cloth-shade", false, 0);
    // The two ends of the cord hang before the skirt.
    const front = shape.waist * deep + 0.012;
    const low = Math.max(cut.hem + 0.05, m.waist - 0.17);
    const share = (m.waist - low) / Math.max(0.01, m.waist - cut.hem);
    const lowFront = mix(front, cut.hemDeep + 0.012, share);
    for (const [x, lean] of [[-0.004, -0.018], [0.022, 0.012]] as const) {
      const at = (dx: number, y: number, z: number): RingVertex => ({ at: [x + dx, y, z], weight: only(HIPS) });
      b.faceToward([at(-0.011, m.waist + 0.005, front), at(0.011, m.waist + 0.005, front), at(lean + 0.013, low, lowFront), at(lean - 0.013, low, lowFront)], [0, 0, 1], colors.cord, 0);
    }
  }
  if (cut.over === "sash") {
    // A cloth over the left shoulder: its edge runs from the bare right shoulder across the chest to the left hip.
    // From above, where the game looks from, the covered shoulder is a block of the accent colour.
    const covered = (x: number, reach: number): number => Math.max(0, Math.min(1, 0.5 - x / (2 * reach)));
    const wrap = shape.shoulders + 0.075;
    const upper = bent(trunkRing(m.shoulder + 0.03, 1, 1, only(CHEST), 1.3), (x, y, z) => {
      const c = covered(x, 1);
      return [x * mix(0.09, wrap - 0.025, c), y + 0.012 * c, z * mix(0.085, shape.chest * deep + 0.008, c)];
    });
    const edge = bent(trunkRing(0, 1, 1, only(CHEST), 1.3), (x, _, z) => {
      const c = covered(x, 1);
      return [x * mix(0.11, wrap, c), mix(m.shoulder + 0.026, m.waist + 0.03, c), z * (shape.chest * deep + mix(0.012, 0.026, c))];
    });
    loft([trunkRing(m.neck + 0.014, 0.08, 0.077, only(CHEST), 1), upper, edge], all("accent"), b.group());
    b.lid(edge, "accent-shade", false, 0);
  }
  if (cut.over === "cape") {
    // A traveller's cape of two layers round both shoulders: short before the hands, longer down the back.
    const tier = (y: number, reach: number, rise: number): RingVertex[] => bent(trunkRing(y, 1, 1, only(CHEST), 1.35), (x, at, z) => {
      const ahead = Math.max(0, z);
      return [x * reach, at + rise * ahead, z * reach * (z > 0 ? 0.62 : 0.7)];
    });
    const neck = trunkRing(m.neck + 0.022, 0.092, 0.088, only(CHEST), 1);
    const upper = tier(m.shoulder - 0.06, shape.shoulders + 0.16, 0.05);
    const inner = tier(m.shoulder - 0.05, shape.shoulders + 0.125, 0.05);
    const lower = tier(m.waist - 0.01, shape.shoulders + 0.18, 0.13);
    // Broad stripes run down the lower layer: from the game's height they tell it from every plain cloth of the town.
    const stripes = (_: number, side: number): string => (side % 2 === 0 ? "cloth" : "accent");
    if (simple) loft([neck, tier(m.shoulder + 0.02, shape.shoulders + 0.105, 0.01), lower], (band, side) => (band === 0 ? "accent" : stripes(band, side)), b.group());
    else {
      loft([neck, tier(m.shoulder + 0.034, shape.shoulders + 0.1, 0.01), upper], all("accent"), b.group());
      b.lid(upper, "accent-shade", false, 0);
      loft([inner, lower], stripes, b.group());
    }
    b.lid(lower, "accent-shade", false, 0);
  }

  // ---- Arms: bare, thick and short, with an elbow and a mitten of a hand.
  for (const side of [-1, 1]) {
    const upper = side < 0 ? UPPER_ARM_L : UPPER_ARM_R;
    const fore = side < 0 ? FOREARM_L : FOREARM_R;
    const x = side * m.shoulderOut;
    const sides = simple ? 4 : 5;
    const armRing = (y: number, z: number, rx: number, rz: number, weight: Weight): RingVertex[] => ring(sides, x, y, z, rx * thick, rz * thick, weight);
    const arm = b.group();
    const cap = armRing(m.shoulder + 0.022, 0, 0.034, 0.042, only(upper));
    const round = armRing(m.shoulder - 0.012, 0, 0.054, 0.062, only(upper));
    const elbow = armRing(m.elbow, -0.003, 0.051, 0.056, shared(upper, fore));
    const wrist = armRing(m.hand + 0.045, 0, 0.045, 0.049, only(fore));
    const palm = armRing(m.hand + 0.008, 0.004, 0.056, 0.06, only(fore));
    const tips = armRing(m.hand - 0.034, 0.006, 0.046, 0.05, only(fore));
    b.lid(cap, "skin", true, arm);
    loft(simple ? [cap, elbow, tips] : [cap, round, elbow, wrist, palm, tips], all("skin"), arm);
    b.lid(tips, "skin", false, arm);
  }

  // ---- Head: a third of the figure. A blocky face under a cap of hair that is a body of its own.
  const tall = 1 - m.neck;
  const r = m.headWide;
  const headSides = simple ? 6 : 8;
  const up = (share: number): number => m.neck + tall * share;
  const headRing = (share: number, z: number, rx: number, rz: number, weight: Weight, square = 1): RingVertex[] => ring(headSides, 0, up(share), z, rx * r, rz * r, weight, square);
  const face = b.group();
  loft([
    headRing(0.8, 0, 0.93, 0.92, only(HEAD), 1.5), headRing(0.3, 0, 0.93, 0.92, only(HEAD), 1.5),
    headRing(0.03, 0.004, 0.76, 0.76, only(HEAD), 1.3), headRing(-0.08, 0, 0.42, 0.42, shared(CHEST, HEAD)),
  ], all("skin"), face);
  // The cap: from the crown down to a fringe, over the ears at the sides, to the nape at the back.
  const hair = b.group();
  const crown = headRing(1, -0.01, 0.66, 0.68, only(HEAD));
  const parting = shape.hair === "knot" ? 0.8 : 0.72;
  const fringe = bent(headRing(0, -0.01, 1.05, 1.05, only(HEAD), 1.4), (x, _, z) => {
    const ahead = z / (r * 1.05);
    return [x, up(ahead > 0.7 ? parting : ahead > 0.1 ? 0.6 : ahead > -0.6 ? 0.28 : 0.1), z];
  });
  loft([crown, headRing(0.86, -0.01, 1.03, 1.04, only(HEAD), 1.3), fringe], all(colors.hair), hair);
  b.lid(crown, colors.hair, true, hair);
  if (shape.hair === "knot") {
    // The woman's hair is gathered low at the back.
    const knot = b.group();
    const sides = simple ? 4 : 6;
    const knotRing = (share: number, size: number): RingVertex[] => ring(sides, 0, up(share), -r * 1.02, r * size, r * size, only(HEAD));
    const lid = knotRing(0.42, 0.2);
    const foot = knotRing(0.02, 0.2);
    loft(simple ? [lid, foot] : [lid, knotRing(0.22, 0.36), foot], all(colors.hair), knot);
    b.lid(lid, colors.hair, true, knot);
    b.lid(foot, colors.hair, false, knot);
  }
  if (!simple) {
    // Ears, a nose, two dark eyes and their brows, for the closest steps. They also say which way a figure looks.
    for (const side of [-1, 1]) b.block([side < 0 ? -r * 1.14 : r * 0.9, up(0.24), -r * 0.16], [side < 0 ? -r * 0.9 : r * 1.14, up(0.5), r * 0.2], "skin", only(HEAD), [side < 0 ? "+x" : "-x"]);
    const plane = r * 0.92 + 0.001;
    const at = (x: number, share: number, z: number): RingVertex => ({ at: [x, up(share), z], weight: only(HEAD) });
    const tip = at(0, 0.25, plane + r * 0.22);
    const bridge = at(0, 0.5, plane - 0.003);
    const wing = (side: number): RingVertex => at(side * r * 0.14, 0.24, plane - 0.003);
    b.faceToward([bridge, wing(-1), tip], [-1, 0.2, 0.4], "skin", 0);
    b.faceToward([bridge, wing(1), tip], [1, 0.2, 0.4], "skin", 0);
    b.faceToward([wing(-1), wing(1), tip], [0, -1, 0], "skin", 0);
    for (const side of [-1, 1]) {
      const mark = (low: number, high: number, half: number): void => {
        const x = side * r * 0.42;
        b.faceToward([at(x - half, low, plane), at(x + half, low, plane), at(x + half, high, plane), at(x - half, high, plane)], [0, 0, 1], colors.hair, 0);
      };
      mark(0.36, 0.52, r * 0.1);
      mark(0.57, 0.63, r * 0.22);
    }
  }
  return b.build();
}
