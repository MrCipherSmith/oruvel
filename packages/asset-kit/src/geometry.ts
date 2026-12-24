// Geometry kernel of the kit. Parts draw faces into a `Soup` (a triangle list with a palette
// slot per triangle); `finalize` turns a soup into an indexed mesh with normals.
//
// Shading rule of the style guide: flat faces with hard edges, except where a part asks for a
// smooth group (domes, jars, shafts). Normals are computed here from the snapped positions with
// additions, multiplications and square roots only, so the output does not depend on the
// machine's sin/cos implementation.

import { STYLE } from "./style.js";

export type Vec3 = readonly [number, number, number];

/** An indexed triangle mesh. `slots` holds one palette slot index per vertex. */
export interface Geometry {
  readonly positions: Float32Array<ArrayBuffer>;
  readonly normals: Float32Array<ArrayBuffer>;
  readonly slots: Uint8Array<ArrayBuffer>;
  readonly indices: Uint32Array<ArrayBuffer>;
}

export interface Transform {
  readonly at?: Vec3;
  /** Rotation about +Y in degrees (positive turns +Z towards +X). */
  readonly rotY?: number;
  /** Uniform scale, greater than zero. */
  readonly scale?: number;
}

const QUARTER_TURNS: readonly (readonly [number, number])[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function cosSin(degrees: number): readonly [number, number] {
  const turns = degrees / 90;
  if (Number.isInteger(turns)) {
    const exact = QUARTER_TURNS[((turns % 4) + 4) % 4];
    if (exact !== undefined) return exact;
  }
  const rad = (degrees * Math.PI) / 180;
  return [Math.cos(rad), Math.sin(rad)];
}

export class Soup {
  /** Nine numbers per triangle. */
  readonly pos: number[] = [];
  /** Palette slot index per triangle. */
  readonly slot: number[] = [];
  /** Face id per triangle: triangles of one flat polygon share it and get one normal. */
  readonly face: number[] = [];
  /** Smooth group per triangle; 0 means flat. */
  readonly smooth: number[] = [];
  private faces = 0;
  private groups = 0;

  get triangleCount(): number {
    return this.slot.length;
  }

  /** A new smooth group: faces drawn with it share normals at shared positions. */
  group(): number {
    this.groups += 1;
    return this.groups;
  }

  /** A convex polygon, counter-clockwise seen from its front. */
  poly(points: readonly Vec3[], slot: number, smooth = 0): void {
    const first = points[0];
    if (first === undefined || points.length < 3) throw new Error("A face needs at least three points");
    this.faces += 1;
    for (let i = 1; i + 1 < points.length; i++) {
      const b = points[i];
      const c = points[i + 1];
      if (b === undefined || c === undefined) continue;
      this.pos.push(first[0], first[1], first[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      this.slot.push(slot);
      this.face.push(this.faces);
      this.smooth.push(smooth);
    }
  }

  /** A polygon whose front must face `toward`; the winding is flipped if it does not. */
  polyToward(points: readonly Vec3[], toward: Vec3, slot: number, smooth = 0): void {
    const a = points[0];
    const b = points[1];
    const c = points[2];
    if (a === undefined || b === undefined || c === undefined) throw new Error("A face needs at least three points");
    const n = cross(sub(b, a), sub(c, a));
    const facing = n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2];
    this.poly(facing >= 0 ? points : [...points].reverse(), slot, smooth);
  }

  /** Both sides of a thin sheet (fronds, cloth edges): two faces with opposite fronts. */
  polyTwoSided(points: readonly Vec3[], slot: number, backSlot = slot): void {
    this.poly(points, slot);
    this.poly([...points].reverse(), backSlot);
  }

  /** Adds another soup, transformed (scale, then rotation about +Y, then translation). */
  append(other: Soup, transform: Transform = {}): void {
    const [tx, ty, tz] = transform.at ?? [0, 0, 0];
    const k = transform.scale ?? 1;
    if (!(k > 0)) throw new Error("Scale must be greater than zero");
    const [c, s] = cosSin(transform.rotY ?? 0);
    for (let i = 0; i < other.pos.length; i += 3) {
      const x = (other.pos[i] ?? 0) * k;
      const y = (other.pos[i + 1] ?? 0) * k;
      const z = (other.pos[i + 2] ?? 0) * k;
      this.pos.push(x * c + z * s + tx, y + ty, -x * s + z * c + tz);
    }
    for (let t = 0; t < other.slot.length; t++) {
      this.slot.push(other.slot[t] ?? 0);
      this.face.push((other.face[t] ?? 0) + this.faces);
      const g = other.smooth[t] ?? 0;
      this.smooth.push(g === 0 ? 0 : g + this.groups);
    }
    this.faces += other.faces;
    this.groups += other.groups;
  }
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/**
 * Turns a soup into an indexed mesh: snaps positions to the style grid, drops triangles that
 * collapse, computes one normal per flat face and averaged normals inside smooth groups, and
 * shares vertices that have the same position, normal source and slot.
 */
export function finalize(soup: Soup): Geometry {
  const inv = 1 / STYLE.grid;
  const count = soup.slot.length;
  const q = new Int32Array(count * 9);
  for (let i = 0; i < q.length; i++) q[i] = Math.round((soup.pos[i] ?? 0) * inv);

  // Pass 1: face normals (unnormalised, so larger triangles weigh more) summed per normal source.
  const sums = new Map<string, [number, number, number]>();
  const keep = new Uint8Array(count);
  const sourceKeys: string[] = new Array<string>(count * 3).fill("");
  for (let t = 0; t < count; t++) {
    const o = t * 9;
    const ax = q[o] ?? 0, ay = q[o + 1] ?? 0, az = q[o + 2] ?? 0;
    const ux = (q[o + 3] ?? 0) - ax, uy = (q[o + 4] ?? 0) - ay, uz = (q[o + 5] ?? 0) - az;
    const vx = (q[o + 6] ?? 0) - ax, vy = (q[o + 7] ?? 0) - ay, vz = (q[o + 8] ?? 0) - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx === 0 && ny === 0 && nz === 0) continue;
    keep[t] = 1;
    const group = soup.smooth[t] ?? 0;
    for (let v = 0; v < 3; v++) {
      const p = o + v * 3;
      const key = group === 0
        ? `f${soup.face[t] ?? 0}`
        : `s${group}:${q[p] ?? 0},${q[p + 1] ?? 0},${q[p + 2] ?? 0}`;
      sourceKeys[t * 3 + v] = key;
      const sum = sums.get(key);
      if (sum === undefined) sums.set(key, [nx, ny, nz]);
      else {
        sum[0] += nx;
        sum[1] += ny;
        sum[2] += nz;
      }
    }
  }

  // Pass 2: emit shared vertices.
  const positions: number[] = [];
  const normals: number[] = [];
  const slots: number[] = [];
  const indices: number[] = [];
  const vertexIds = new Map<string, number>();
  for (let t = 0; t < count; t++) {
    if (keep[t] !== 1) continue;
    const slot = soup.slot[t] ?? 0;
    for (let v = 0; v < 3; v++) {
      const p = t * 9 + v * 3;
      const x = q[p] ?? 0, y = q[p + 1] ?? 0, z = q[p + 2] ?? 0;
      const source = sourceKeys[t * 3 + v] ?? "";
      const key = `${source}|${x},${y},${z}|${slot}`;
      let id = vertexIds.get(key);
      if (id === undefined) {
        const sum = sums.get(source) ?? [0, 1, 0];
        let len = Math.sqrt(sum[0] * sum[0] + sum[1] * sum[1] + sum[2] * sum[2]);
        let n: Vec3 = sum;
        if (len === 0) {
          // Opposite faces cancelled inside a smooth group: fall back to straight up.
          n = [0, 1, 0];
          len = 1;
        }
        id = slots.length;
        vertexIds.set(key, id);
        positions.push(x * STYLE.grid, y * STYLE.grid, z * STYLE.grid);
        normals.push(n[0] / len, n[1] / len, n[2] / len);
        slots.push(slot);
      }
      indices.push(id);
    }
  }
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    slots: Uint8Array.from(slots),
    indices: Uint32Array.from(indices),
  };
}

export interface Bounds {
  readonly min: Vec3;
  readonly max: Vec3;
}

export function bounds(positions: ArrayLike<number>): Bounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const v = positions[i + a] ?? 0;
      if (v < (min[a] ?? 0)) min[a] = v;
      if (v > (max[a] ?? 0)) max[a] = v;
    }
  }
  return { min, max };
}

export function triangleCount(geometry: Geometry): number {
  return geometry.indices.length / 3;
}
