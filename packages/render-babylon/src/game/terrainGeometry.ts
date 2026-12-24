// Terrain chunk geometry (pure): flat tile tops at their height step and vertical risers
// where a neighbour is lower, coloured by terrain kind. One call builds one chunk of up to
// `chunkSize` x `chunkSize` tiles (REN-S1: 32). Every vertex carries the texture coordinate
// of its tile's centre in the ground-state texture, so a whole tile (top and risers) reads
// exactly one texel.

import { tileTop, type GroundField, type LayerLike } from "./groundMath.js";

export interface TerrainChunkGeometry {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** RGBA per vertex, sRGB 0..1. */
  readonly colors: Float32Array;
  /** Tile-centre coordinate in the ground-state texture. */
  readonly uvs: Float32Array;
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

function tileShade(x: number, y: number): number {
  // A fixed, tiny per-tile brightness change so that large flats do not look like one sheet.
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return 0.985 + (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 0.03;
}

export function buildTerrainChunk(
  field: GroundField,
  terrain: LayerLike,
  look: TerrainLook,
  chunkX: number,
  chunkY: number,
  chunkSize: number,
): TerrainChunkGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const { width, height } = field;

  // Four corners in order around the quad; the index order is chosen so that the engine sees
  // the side the normal points to (front faces have their plain cross product against it).
  const quad = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    r: number, g: number, b: number,
    u: number, v: number,
  ): void => {
    const first = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    for (let i = 0; i < 4; i++) {
      normals.push(nx, ny, nz);
      colors.push(r, g, b, 1);
      uvs.push(u, v);
    }
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const along = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
    if (along < 0) {
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    } else {
      indices.push(first, first + 2, first + 1, first, first + 3, first + 2);
    }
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
      const shade = tileShade(x, y) * band * (0.9 + 0.12 * (look.maxSteps > 0 ? steps / look.maxSteps : 0));
      const r = base[0] * shade;
      const g = base[1] * shade;
      const b = base[2] * shade;
      const u = (x + 0.5) / width;
      const v = (y + 0.5) / height;
      const top = steps * field.heightStep;
      // World rectangle of the tile: x in [x, x + 1], z in [zs, zn] (south edge, north edge).
      const zs = height - y - 1;
      const zn = height - y;
      quad(x, top, zs, x + 1, top, zs, x + 1, top, zn, x, top, zn, 0, 1, 0, r, g, b, u, v);
      const rr = r * look.riserShade;
      const rg = g * look.riserShade;
      const rb = b * look.riserShade;
      const edge = (tx: number, ty: number): number => (tx < 0 || ty < 0 || tx >= width || ty >= height ? -look.skirtDepth : tileTop(field, tx, ty));
      const south = edge(x, y + 1);
      if (south < top) quad(x, south, zs, x + 1, south, zs, x + 1, top, zs, x, top, zs, 0, 0, -1, rr, rg, rb, u, v);
      const north = edge(x, y - 1);
      if (north < top) quad(x, north, zn, x + 1, north, zn, x + 1, top, zn, x, top, zn, 0, 0, 1, rr, rg, rb, u, v);
      const east = edge(x + 1, y);
      if (east < top) quad(x + 1, east, zs, x + 1, east, zn, x + 1, top, zn, x + 1, top, zs, 1, 0, 0, rr, rg, rb, u, v);
      const west = edge(x - 1, y);
      if (west < top) quad(x, west, zs, x, west, zn, x, top, zn, x, top, zs, -1, 0, 0, rr, rg, rb, u, v);
    }
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
    triangles: indices.length / 3,
  };
}
