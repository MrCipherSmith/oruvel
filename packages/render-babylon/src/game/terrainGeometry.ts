// Terrain chunk geometry (pure): flat tile tops at their height step and vertical risers
// where a neighbour is lower, coloured by terrain kind. One call builds one chunk of up to
// `chunkSize` x `chunkSize` tiles (REN-S1: 32). Every vertex carries the texture coordinate
// of its tile's centre in the ground-state texture, so a whole tile (top and risers) reads
// exactly one texel.

import type { GroundCurve } from "./groundCurve.js";
import { tileTop, type GroundField, type LayerLike } from "./groundMath.js";

export interface TerrainChunkGeometry {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Per vertex: the tile's own colour, sRGB 0..1, and the brightness of its level. */
  readonly colors: Float32Array;
  /** Tile-centre coordinate in the ground-state texture. */
  readonly uvs: Float32Array;
  /** The grid corner a vertex belongs to, in tiles (x east, y south): where it would stand uncurved. */
  readonly cells: Float32Array;
  readonly indices: Uint32Array;
  readonly triangles: number;
}

export interface TerrainLook {
  /** sRGB 0..1 colour per terrain index. */
  readonly kindColors: readonly (readonly [number, number, number])[];
  /** Brightness of tiles on an odd height step against those on an even one. */
  readonly oddStepShade: number;
  /** Brightness of risers against tops. */
  readonly riserShade: number;
  /** How far below height 0 the skirt at the map's edge reaches, in world units. */
  readonly skirtDepth: number;
  /** Highest height step of the map, for the gentle brightening of higher ground. */
  readonly maxSteps: number;
}

export function buildTerrainChunk(
  field: GroundField,
  terrain: LayerLike,
  look: TerrainLook,
  chunkX: number,
  chunkY: number,
  chunkSize: number,
  curve: GroundCurve | null = null,
): TerrainChunkGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const cells: number[] = [];
  const indices: number[] = [];
  const { width, height } = field;
  const curvedX = (x: number, z: number): number => x + (curve?.dx(x, height - z) ?? 0);
  const curvedZ = (x: number, z: number): number => z - (curve?.dy(x, height - z) ?? 0);

  // Four corners in order around the quad; the index order is chosen so that the engine sees
  // the side the normal points to (front faces have their plain cross product against it).
  const quad = (
    gax: number, ay: number, gaz: number,
    gbx: number, by: number, gbz: number,
    gcx: number, cy: number, gcz: number,
    gdx: number, dy: number, gdz: number,
    gnx: number, ny: number, gnz: number,
    r: number, g: number, b: number, level: number,
    u: number, v: number,
  ): void => {
    const first = positions.length / 3;
    const ax = curvedX(gax, gaz);
    const az = curvedZ(gax, gaz);
    const bx = curvedX(gbx, gbz);
    const bz = curvedZ(gbx, gbz);
    const cx = curvedX(gcx, gcz);
    const cz = curvedZ(gcx, gcz);
    const dx = curvedX(gdx, gdz);
    const dz = curvedZ(gdx, gdz);
    let nx = gnx;
    let nz = gnz;
    if (ny === 0) {
      // A riser turns with its edge (a and b are its two feet).
      const long = Math.hypot(bx - ax, bz - az);
      const turned = ((bz - az) * gnx - (bx - ax) * gnz) / long;
      nx = ((bz - az) / long) * Math.sign(turned);
      nz = (-(bx - ax) / long) * Math.sign(turned);
    }
    cells.push(gax, height - gaz, gbx, height - gbz, gcx, height - gcz, gdx, height - gdz);
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    for (let i = 0; i < 4; i++) {
      normals.push(nx, ny, nz);
      colors.push(r, g, b, level);
      uvs.push(u, v);
    }
    // How far the triangle p, q, r turns with its normal; the sign says which way it winds.
    const along = (px: number, py: number, pz: number, qx: number, qy: number, qz: number, rx: number, ry: number, rz: number): number => {
      const ux = qx - px;
      const uy = qy - py;
      const uz = qz - pz;
      const vx = rx - px;
      const vy = ry - py;
      const vz = rz - pz;
      return (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
    };
    // A curved tile may have a corner that points inwards: it is cut along the diagonal that
    // leaves both halves on their right side.
    const abc = along(ax, ay, az, bx, by, bz, cx, cy, cz);
    const acd = along(ax, ay, az, cx, cy, cz, dx, dy, dz);
    const start = abc * acd > 0 ? 0 : 1;
    const turn = start === 0 ? abc : along(bx, by, bz, cx, cy, cz, dx, dy, dz);
    const corner = (k: number): number => first + ((start + k) % 4);
    if (turn < 0) indices.push(corner(0), corner(1), corner(2), corner(0), corner(2), corner(3));
    else indices.push(corner(0), corner(2), corner(1), corner(0), corner(3), corner(2));
  };

  const x1 = Math.min(width, chunkX + chunkSize);
  const y1 = Math.min(height, chunkY + chunkSize);
  for (let y = chunkY; y < y1; y++) {
    for (let x = chunkX; x < x1; x++) {
      const t = y * width + x;
      const base = look.kindColors[terrain[t] ?? 0] ?? [1, 0, 1];
      const steps = field.steps[t] ?? 0;
      // Higher ground is a little lighter, and every second height step a little darker, so
      // that the height bands of a wide, gentle plain can be told apart from straight above.
      const band = (steps & 1) === 1 ? look.oddStepShade : 1;
      const shade = band * (0.9 + 0.12 * (look.maxSteps > 0 ? steps / look.maxSteps : 0));
      const r = base[0] * shade;
      const g = base[1] * shade;
      const b = base[2] * shade;
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;
      const top = steps * field.heightStep;
      // World rectangle of the tile: x in [x, x + 1], z in [zs, zn] (south edge, north edge).
      const zs = height - y - 1;
      const zn = height - y;
      quad(x, top, zs, x + 1, top, zs, x + 1, top, zn, x, top, zn, 0, 1, 0, r, g, b, shade, u, v);
      const rr = r * look.riserShade;
      const rg = g * look.riserShade;
      const rb = b * look.riserShade;
      const edge = (tx: number, ty: number): number => (tx < 0 || ty < 0 || tx >= width || ty >= height ? -look.skirtDepth : tileTop(field, tx, ty));
      const south = edge(x, y + 1);
      if (south < top) quad(x, south, zs, x + 1, south, zs, x + 1, top, zs, x, top, zs, 0, 0, -1, rr, rg, rb, shade, u, v);
      const north = edge(x, y - 1);
      if (north < top) quad(x, north, zn, x + 1, north, zn, x + 1, top, zn, x, top, zn, 0, 0, 1, rr, rg, rb, shade, u, v);
      const east = edge(x + 1, y);
      if (east < top) quad(x + 1, east, zs, x + 1, east, zn, x + 1, top, zn, x + 1, top, zs, 1, 0, 0, rr, rg, rb, shade, u, v);
      const west = edge(x - 1, y);
      if (west < top) quad(x, west, zs, x, west, zn, x, top, zn, x, top, zs, -1, 0, 0, rr, rg, rb, shade, u, v);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    uvs: new Float32Array(uvs),
    cells: new Float32Array(cells),
    indices: new Uint32Array(indices),
    triangles: indices.length / 3,
  };
}
