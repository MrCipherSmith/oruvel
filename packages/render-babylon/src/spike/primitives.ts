// Turns the engine-neutral part lists into flat-shaded triangle soups. Pure TypeScript: the
// Godot spike re-implements the same two primitives from the rules written here.
//
// Rules
// - box: 6 faces, 12 triangles. `topScale` scales the top face in x and z around the centre.
// - cylinder with n sides: n wall quads (2n triangles; n triangles when topRadius is 0), a
//   bottom cap of n-2 triangles, and a top cap of n-2 triangles unless topRadius is 0.
// - Every face has its own vertices and one outward normal.

import type { MeshPart } from "./sceneDescription.js";

export interface TriangleSoup {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** RGBA per vertex, linear-ish 0..1 values taken straight from the "#rrggbb" string. */
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
  /** Index of the part each vertex came from. */
  readonly partOfVertex: Uint16Array;
  readonly triangles: number;
}

export function partTriangles(part: MeshPart): number {
  if (part.shape === "box") {
    return 12;
  }
  const n = part.sides;
  return part.topRadius === 0 ? n + (n - 2) : 2 * n + 2 * (n - 2);
}

export function countTriangles(parts: readonly MeshPart[]): number {
  let total = 0;
  for (const part of parts) {
    total += partTriangles(part);
  }
  return total;
}

export function parseColor(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

class SoupWriter {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];
  readonly partOfVertex: number[] = [];
  private r = 1;
  private g = 1;
  private b = 1;
  private part = 0;
  private cx = 0;
  private cy = 0;
  private cz = 0;

  /** Starts a convex part. `inside` is any point strictly inside it. */
  begin(part: number, color: readonly [number, number, number], inside: readonly [number, number, number]): void {
    this.part = part;
    this.cx = inside[0];
    this.cy = inside[1];
    this.cz = inside[2];
    this.r = color[0];
    this.g = color[1];
    this.b = color[2];
  }

  /** A flat convex polygon given as corner coordinates (x, y, z repeated), in either order. */
  polygon(corners: readonly number[]): void {
    const count = corners.length / 3;
    const ax = corners[0] ?? 0;
    const ay = corners[1] ?? 0;
    const az = corners[2] ?? 0;
    // Newell's method, then the normal is turned to point away from the inside point.
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let mx = 0;
    let my = 0;
    let mz = 0;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const x0 = corners[i * 3] ?? 0;
      const y0 = corners[i * 3 + 1] ?? 0;
      const z0 = corners[i * 3 + 2] ?? 0;
      const x1 = corners[j * 3] ?? 0;
      const y1 = corners[j * 3 + 1] ?? 0;
      const z1 = corners[j * 3 + 2] ?? 0;
      nx += (y0 - y1) * (z0 + z1);
      ny += (z0 - z1) * (x0 + x1);
      nz += (x0 - x1) * (y0 + y1);
      mx += x0 / count;
      my += y0 / count;
      mz += z0 / count;
    }
    const outward = nx * (mx - this.cx) + ny * (my - this.cy) + nz * (mz - this.cz) >= 0 ? 1 : -1;
    const length = (Math.hypot(nx, ny, nz) || 1) * outward;
    nx /= length;
    ny /= length;
    nz /= length;
    const first = this.positions.length / 3;
    for (let i = 0; i < count; i++) {
      this.positions.push(corners[i * 3] ?? ax, corners[i * 3 + 1] ?? ay, corners[i * 3 + 2] ?? az);
      this.normals.push(nx, ny, nz);
      this.colors.push(this.r, this.g, this.b, 1);
      this.partOfVertex.push(this.part);
    }
    for (let i = 1; i < count - 1; i++) {
      this.indices.push(first, first + i, first + i + 1);
    }
  }
}

function writeBox(writer: SoupWriter, center: readonly number[], size: readonly number[], topScale: number): void {
  const cx = center[0] ?? 0;
  const cy = center[1] ?? 0;
  const cz = center[2] ?? 0;
  const hx = (size[0] ?? 0) / 2;
  const hy = (size[1] ?? 0) / 2;
  const hz = (size[2] ?? 0) / 2;
  const tx = hx * topScale;
  const tz = hz * topScale;
  const y0 = cy - hy;
  const y1 = cy + hy;
  // Corners: bottom b0..b3 and top t0..t3, counter-clockwise seen from above (x east, z north).
  const b = [cx - hx, y0, cz - hz, cx + hx, y0, cz - hz, cx + hx, y0, cz + hz, cx - hx, y0, cz + hz];
  const t = [cx - tx, y1, cz - tz, cx + tx, y1, cz - tz, cx + tx, y1, cz + tz, cx - tx, y1, cz + tz];
  const corner = (source: number[], i: number): number[] => [source[i * 3] ?? 0, source[i * 3 + 1] ?? 0, source[i * 3 + 2] ?? 0];
  writer.polygon([...corner(t, 0), ...corner(t, 3), ...corner(t, 2), ...corner(t, 1)]);
  writer.polygon([...corner(b, 0), ...corner(b, 1), ...corner(b, 2), ...corner(b, 3)]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    writer.polygon([...corner(b, i), ...corner(t, i), ...corner(t, j), ...corner(b, j)]);
  }
}

function writeCylinder(
  writer: SoupWriter,
  base: readonly number[],
  sides: number,
  bottomRadius: number,
  topRadius: number,
  height: number,
): void {
  const bx = base[0] ?? 0;
  const by = base[1] ?? 0;
  const bz = base[2] ?? 0;
  const bottom: number[] = [];
  const top: number[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    bottom.push(bx + c * bottomRadius, by, bz + s * bottomRadius);
    top.push(bx + c * topRadius, by + height, bz + s * topRadius);
  }
  const corner = (source: number[], i: number): number[] => [source[i * 3] ?? 0, source[i * 3 + 1] ?? 0, source[i * 3 + 2] ?? 0];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    if (topRadius === 0) {
      writer.polygon([...corner(bottom, i), bx, by + height, bz, ...corner(bottom, j)]);
    } else {
      writer.polygon([...corner(bottom, i), ...corner(top, i), ...corner(top, j), ...corner(bottom, j)]);
    }
  }
  writer.polygon(bottom);
  if (topRadius !== 0) {
    const reversed: number[] = [];
    for (let i = sides - 1; i >= 0; i--) {
      reversed.push(...corner(top, i));
    }
    writer.polygon(reversed);
  }
}

/**
 * Builds one triangle soup from a part list. Stored normals point outwards. With
 * `flipWinding` false every triangle (a, b, c) satisfies (b - a) x (c - a) . normal > 0 using
 * the plain cross-product formula on (x, y, z); with true the order is reversed.
 */
export function buildSoup(parts: readonly MeshPart[], flipWinding: boolean): TriangleSoup {
  const writer = new SoupWriter();
  parts.forEach((part, index) => {
    if (part.shape === "box") {
      writer.begin(index, parseColor(part.color), part.center);
      writeBox(writer, part.center, part.size, part.topScale ?? 1);
    } else {
      writer.begin(index, parseColor(part.color), [part.base[0], part.base[1] + part.height / 2, part.base[2]]);
      writeCylinder(writer, part.base, part.sides, part.bottomRadius, part.topRadius, part.height);
    }
  });
  const positions = new Float32Array(writer.positions);
  const normals = new Float32Array(writer.normals);
  const indices = new Uint32Array(writer.indices);
  // Make the winding of every triangle agree with its stored normal, then apply the flip.
  for (let i = 0; i < indices.length; i += 3) {
    const a = (indices[i] ?? 0) * 3;
    const b = (indices[i + 1] ?? 0) * 3;
    const c = (indices[i + 2] ?? 0) * 3;
    const ux = (positions[b] ?? 0) - (positions[a] ?? 0);
    const uy = (positions[b + 1] ?? 0) - (positions[a + 1] ?? 0);
    const uz = (positions[b + 2] ?? 0) - (positions[a + 2] ?? 0);
    const vx = (positions[c] ?? 0) - (positions[a] ?? 0);
    const vy = (positions[c + 1] ?? 0) - (positions[a + 1] ?? 0);
    const vz = (positions[c + 2] ?? 0) - (positions[a + 2] ?? 0);
    const gx = uy * vz - uz * vy;
    const gy = uz * vx - ux * vz;
    const gz = ux * vy - uy * vx;
    const agrees = gx * (normals[a] ?? 0) + gy * (normals[a + 1] ?? 0) + gz * (normals[a + 2] ?? 0) >= 0;
    if (agrees === flipWinding) {
      const swap = indices[i + 1] ?? 0;
      indices[i + 1] = indices[i + 2] ?? 0;
      indices[i + 2] = swap;
    }
  }
  return {
    positions,
    normals,
    colors: new Float32Array(writer.colors),
    indices,
    partOfVertex: new Uint16Array(writer.partOfVertex),
    triangles: indices.length / 3,
  };
}
