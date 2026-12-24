// Where a building burns, read from its own model: flames stand on its roofs and lick out of
// its dark openings, wherever a recipe put them. Pure geometry, worked out once per model.

import type { SourceGeometry } from "./instanceSet.js";
import { slotColor } from "./look.js";

/** A place in the model's frame (x east, y up, z north), with the way an opening faces. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly outX: number;
  readonly outZ: number;
}

export interface ModelSpots {
  /** Spread over the high parts, the highest first. */
  readonly roof: readonly Spot[];
  /** Doors and hatches, the largest first. */
  readonly openings: readonly Spot[];
}

/** Between two points of the grid that is laid over the model to find its roofs. */
const GRID = 0.2;
/** A roof is a surface that faces up at least this much and is this share of the model's height. */
const FACES_UP = 0.3;
const HIGH_SHARE = 0.5;
/** Pieces of a dark wall nearer than this belong to one opening. */
const SAME_OPENING = 0.3;
const COLOUR_TOLERANCE = 0.03;

interface Opening { x: number; y: number; z: number; outX: number; outZ: number; area: number }

export function modelSpots(source: SourceGeometry, roofMost: number, openingsMost: number): ModelSpots {
  const { positions, normals, colors, indices } = source;
  const dark = slotColor("opening_dark");
  const at = (list: Float32Array, vertex: number, axis: number): number => list[vertex * 3 + axis] ?? 0;
  let top = 0;
  for (let i = 1; i < positions.length; i += 3) top = Math.max(top, positions[i] ?? 0);

  // The highest surface over each point of the grid that lies on it.
  const heights = new Map<string, { x: number; y: number; z: number }>();
  const openings: Opening[] = [];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t] ?? 0;
    const b = indices[t + 1] ?? 0;
    const c = indices[t + 2] ?? 0;
    const ax = at(positions, a, 0);
    const az = at(positions, a, 2);
    const ux = at(positions, b, 0) - ax;
    const uz = at(positions, b, 2) - az;
    const vx = at(positions, c, 0) - ax;
    const vz = at(positions, c, 2) - az;
    if (at(normals, a, 1) > FACES_UP) {
      const cross = ux * vz - uz * vx;
      if (Math.abs(cross) < 1e-9) continue;
      const cells = (from: number, along: readonly number[]): [number, number] =>
        [Math.ceil((from + Math.min(0, ...along)) / GRID), Math.floor((from + Math.max(0, ...along)) / GRID)];
      const [x0, x1] = cells(ax, [ux, vx]);
      const [z0, z1] = cells(az, [uz, vz]);
      for (let gz = z0; gz <= z1; gz++) {
        for (let gx = x0; gx <= x1; gx++) {
          const px = gx * GRID - ax;
          const pz = gz * GRID - az;
          const s = (px * vz - pz * vx) / cross;
          const r = (ux * pz - uz * px) / cross;
          if (s < 0 || r < 0 || s + r > 1) continue;
          const ay = at(positions, a, 1);
          const y = ay + s * (at(positions, b, 1) - ay) + r * (at(positions, c, 1) - ay);
          const key = `${String(gx)},${String(gz)}`;
          if ((heights.get(key)?.y ?? -1) < y) heights.set(key, { x: gx * GRID, y, z: gz * GRID });
        }
      }
    } else if (Math.abs(at(normals, a, 1)) <= FACES_UP && [0, 1, 2].every((i) => Math.abs((colors[a * 4 + i] ?? 0) - (dark[i] ?? 0)) < COLOUR_TOLERANCE)) {
      const uy = at(positions, b, 1) - at(positions, a, 1);
      const vy = at(positions, c, 1) - at(positions, a, 1);
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      const x = ax + (ux + vx) / 3;
      const y = at(positions, a, 1) + (uy + vy) / 3;
      const z = az + (uz + vz) / 3;
      const near = openings.find((other) => Math.hypot(other.x - x, other.y - y, other.z - z) < SAME_OPENING && other.outX * at(normals, a, 0) + other.outZ * at(normals, a, 2) > 0);
      const into = near ?? { x, y, z, outX: 0, outZ: 0, area: 0 };
      if (near === undefined) openings.push(into);
      const share = area / (into.area + area || 1);
      into.x += (x - into.x) * share;
      into.y += (y - into.y) * share;
      into.z += (z - into.z) * share;
      into.outX += at(normals, a, 0) * area;
      into.outZ += at(normals, a, 2) * area;
      into.area += area;
    }
  }

  const high = [...heights.values()].filter((spot) => spot.y >= top * HIGH_SHARE).sort((p, q) => q.y - p.y || p.x - q.x || p.z - q.z);
  const roof: Spot[] = [];
  // The highest place first, then always the one farthest from those that are taken.
  while (roof.length < roofMost && high.length > 0) {
    let best = 0;
    let far = -1;
    high.forEach((spot, i) => {
      const apart = roof.length === 0 ? 0 : Math.min(...roof.map((taken) => Math.hypot(taken.x - spot.x, taken.z - spot.z)));
      if (apart > far + 1e-9) {
        far = apart;
        best = i;
      }
    });
    const [spot] = high.splice(best, 1);
    if (spot === undefined || (roof.length > 0 && far < GRID / 2)) break;
    roof.push({ ...spot, outX: 0, outZ: 0 });
  }
  if (roof.length === 0) roof.push({ x: 0, y: top, z: 0, outX: 0, outZ: 0 });
  // A dark board has a back as well, which nobody sees: of two sides of one opening the outer one counts.
  const outer = (opening: Opening): number => (opening.x * opening.outX + opening.z * opening.outZ) / (Math.hypot(opening.outX, opening.outZ) || 1);
  const seen = openings.filter((opening) => !openings.some((other) => other !== opening && Math.hypot(other.x - opening.x, other.y - opening.y, other.z - opening.z) < SAME_OPENING && outer(other) > outer(opening)));
  const doors = seen.sort((p, q) => q.area - p.area || p.x - q.x || p.z - q.z || p.y - q.y).slice(0, openingsMost).map(({ x, y, z, outX, outZ }) => {
    const length = Math.hypot(outX, outZ) || 1;
    return { x, y, z, outX: outX / length, outZ: outZ / length };
  });
  return { roof, openings: doors };
}
