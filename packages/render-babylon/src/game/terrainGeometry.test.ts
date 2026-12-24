import { describe, expect, it } from "vitest";

import type { GroundField } from "./groundMath.js";
import { buildTerrainChunk, type TerrainLook } from "./terrainGeometry.js";

const LOOK: TerrainLook = {
  kindColors: [
    [0.8, 0.7, 0.5],
    [0.3, 0.6, 0.3],
  ],
  oddStepShade: 0.95,
  riserShade: 0.8,
  skirtDepth: 1,
  maxSteps: 4,
};

function flat(width: number, height: number, step: number): GroundField & { steps: Int32Array } {
  return { width, height, heightStep: 0.25, steps: new Int32Array(width * height).fill(step) };
}

/** Sums, per triangle, how its winding normal agrees with the stored vertex normal. */
function windingAgreement(positions: Float32Array, normals: Float32Array, indices: Uint32Array | Uint16Array): { agree: number; against: number } {
  let agree = 0;
  let against = 0;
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
    const dot = (uy * vz - uz * vy) * (normals[a] ?? 0) + (uz * vx - ux * vz) * (normals[a + 1] ?? 0) + (ux * vy - uy * vx) * (normals[a + 2] ?? 0);
    if (dot > 0) agree++;
    else against++;
  }
  return { agree, against };
}

describe("buildTerrainChunk", () => {
  it("makes two triangles per tile top on flat ground inside the map", () => {
    const field = flat(6, 6, 2);
    const terrain = new Int32Array(36);
    // The middle 2 x 2 tiles: no map edge, no lower neighbour.
    const chunk = buildTerrainChunk(field, terrain, LOOK, 2, 2, 2);
    expect(chunk.triangles).toBe(8);
    expect(chunk.indices.length).toBe(24);
    for (let v = 0; v < chunk.positions.length / 3; v++) {
      expect(chunk.positions[v * 3 + 1]).toBe(0.5);
      expect(chunk.normals[v * 3 + 1]).toBe(1);
    }
  });

  it("adds a riser only on the high side of a step and a skirt at the map's edge", () => {
    const field = flat(4, 1, 0);
    field.steps[2] = 3;
    field.steps[3] = 3;
    const terrain = new Int32Array(4);
    const chunk = buildTerrainChunk(field, terrain, LOOK, 0, 0, 4);
    // 4 tops, 1 riser between x = 1 and x = 2, and 10 skirt faces round a 4 x 1 map.
    expect(chunk.triangles).toBe((4 + 1 + 10) * 2);
    let lowest = Infinity;
    let highest = -Infinity;
    for (let v = 0; v < chunk.positions.length / 3; v++) {
      lowest = Math.min(lowest, chunk.positions[v * 3 + 1] ?? 0);
      highest = Math.max(highest, chunk.positions[v * 3 + 1] ?? 0);
    }
    expect(lowest).toBe(-LOOK.skirtDepth);
    expect(highest).toBe(0.75);
  });

  it("winds every triangle so that it faces along its normal the same way", () => {
    const field = flat(5, 5, 1);
    field.steps[12] = 4;
    field.steps[7] = 0;
    const terrain = new Int32Array(25);
    const chunk = buildTerrainChunk(field, terrain, LOOK, 0, 0, 5);
    const { agree, against } = windingAgreement(chunk.positions, chunk.normals, chunk.indices);
    expect(Math.min(agree, against)).toBe(0);
    expect(agree + against).toBe(chunk.triangles);
  });

  it("colours tiles by terrain kind and gives every vertex its tile's texture point", () => {
    const field = flat(4, 4, 0);
    const terrain = new Int32Array(16);
    terrain[1 * 4 + 2] = 1;
    const chunk = buildTerrainChunk(field, terrain, LOOK, 2, 1, 1);
    expect(chunk.triangles).toBe(2);
    // Green tile: more green than red.
    expect(chunk.colors[1]).toBeGreaterThan(chunk.colors[0] ?? 0);
    for (let v = 0; v < chunk.uvs.length / 2; v++) {
      expect(chunk.uvs[v * 2]).toBeCloseTo(2.5 / 4, 6);
      expect(chunk.uvs[v * 2 + 1]).toBeCloseTo(1.5 / 4, 6);
    }
  });

  it("covers the map once when cut into chunks", () => {
    const field = flat(8, 8, 1);
    const terrain = new Int32Array(64);
    const whole = buildTerrainChunk(field, terrain, LOOK, 0, 0, 8).triangles;
    let parts = 0;
    for (let cy = 0; cy < 8; cy += 4) {
      for (let cx = 0; cx < 8; cx += 4) {
        parts += buildTerrainChunk(field, terrain, LOOK, cx, cy, 4).triangles;
      }
    }
    expect(parts).toBe(whole);
  });
});
