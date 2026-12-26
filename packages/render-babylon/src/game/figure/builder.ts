// What the bodies of the game view are laid out of (pure): rings joined into sleeves, lids, blocks and
// single faces, each corner with the bones it follows and each face with whose colour it takes. People, what
// they wear and the animals behind them all come out of this one builder, so that they share one look.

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

/** The parts that take a colour of the person, and the shaded inside of a garment. */
export type Paint = "skin" | "cloth" | "accent" | "cloth-shade" | "accent-shade";
const PAINTS: Readonly<Record<string, readonly [shade: number, mask: number]>> = {
  "skin": [1, MASK_SKIN], "cloth": [1, MASK_CLOTH], "accent": [1, MASK_ACCENT], "cloth-shade": [0.55, MASK_CLOTH], "accent-shade": [0.55, MASK_ACCENT],
  "cloth-dim": [0.76, MASK_CLOTH],
};

export type Weight = readonly [bone: number, other: number, shareOfOther: number];
export type Point = readonly [number, number, number];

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
export const shared = (bone: number, other: number, shareOfOther = 0.5): Weight => [bone, other, shareOfOther];

/** A ring whose corners are moved one by one: for hair, veils and shawls, whose edges are not level. */
export const bent = (points: readonly RingVertex[], move: (x: number, y: number, z: number) => Point): RingVertex[] => points.map(({ at, weight }) => ({ at: move(at[0], at[1], at[2]), weight }));

export const mix = (from: number, to: number, share: number): number => from + (to - from) * share;
