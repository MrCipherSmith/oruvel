import { describe, expect, it } from "vitest";

import { BED_STEPS_MAX, createGroundCurve, noiseSheet, smoothBed } from "./groundCurve.js";
import type { GroundField } from "./groundMath.js";
import { buildTerrainChunk } from "./terrainGeometry.js";

const SIZE = 16;
/** A bank that steps aside by one tile every two rows, and a pit of one tile. */
function bank(): GroundField & { steps: Uint8Array } {
  const steps = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) steps[y * SIZE + x] = x > 3 + (y >> 1) ? 2 : 1;
  steps[2 * SIZE + 13] = 0;
  return { width: SIZE, height: SIZE, heightStep: 0.25, steps };
}
const nobody = (): boolean => false;

describe("createGroundCurve", () => {
  it("leaves flat ground alone and keeps the map's own edge straight", () => {
    const field = bank();
    const curve = createGroundCurve(field, new Uint8Array(SIZE * SIZE));
    expect(curve.dx(1, 8)).toBe(0);
    for (let i = 0; i <= SIZE; i++) {
      expect(curve.dy(i, 0)).toBe(0);
      expect(curve.dy(i, SIZE)).toBe(0);
      expect(curve.dx(0, i)).toBe(0);
      expect(curve.dx(SIZE, i)).toBe(0);
    }
  });

  it("moves the corners of a stair, but never by half a tile", () => {
    const curve = createGroundCurve(bank(), new Uint8Array(SIZE * SIZE));
    let moved = 0;
    for (let y = 0; y <= SIZE; y++) {
      for (let x = 0; x <= SIZE; x++) {
        const far = Math.hypot(curve.dx(x, y), curve.dy(x, y));
        if (far > 0) moved++;
        expect(far).toBeLessThan(0.41);
      }
    }
    expect(moved).toBeGreaterThan(SIZE);
  });

  it("gives way to what is built and comes back", () => {
    const field = bank();
    const curve = createGroundCurve(field, new Uint8Array(SIZE * SIZE));
    const tile = 6 * SIZE + 7;
    const corners = [[7, 6], [8, 6], [7, 7], [8, 7]] as const;
    const free = corners.map(([x, y]) => curve.dx(x, y));
    expect(free.some((value) => value !== 0)).toBe(true);
    expect(curve.pin((t) => t === tile, 7, 6, 7, 6)).toBe(true);
    for (const [x, y] of corners) expect(Math.hypot(curve.dx(x, y), curve.dy(x, y))).toBe(0);
    expect(curve.pin((t) => t === tile, 7, 6, 7, 6)).toBe(false);
    expect(curve.pin(nobody, 7, 6, 7, 6)).toBe(true);
    expect(corners.map(([x, y]) => curve.dx(x, y))).toEqual(free);
  });

  it("costs no triangle and turns none of them over", () => {
    const field = bank();
    const kinds = new Uint8Array(SIZE * SIZE);
    const look = { kindColors: [[0.5, 0.5, 0.5]] as const, oddStepShade: 1, riserShade: 0.8, skirtDepth: 1, maxSteps: 2 };
    const plain = buildTerrainChunk(field, kinds, look, 0, 0, SIZE);
    const { positions, normals, indices, triangles } = buildTerrainChunk(field, kinds, look, 0, 0, SIZE, createGroundCurve(field, kinds));
    expect(triangles).toBe(plain.triangles);
    const at = (v: number, axis: number): number => positions[(indices[v] ?? 0) * 3 + axis] ?? 0;
    for (let i = 0; i < indices.length; i += 3) {
      if ((normals[(indices[i] ?? 0) * 3 + 1] ?? 0) !== 1) continue;
      const turn = (at(i + 1, 2) - at(i, 2)) * (at(i + 2, 0) - at(i, 0)) - (at(i + 1, 0) - at(i, 0)) * (at(i + 2, 2) - at(i, 2));
      expect(turn).toBeLessThanOrEqual(0);
    }
  });
});

describe("the textures made here", () => {
  it("repeats the noise without a seam", () => {
    const size = 64;
    const sheet = noiseSheet(size, 4);
    let inside = 0;
    let across = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x + 1 < size; x++) inside = Math.max(inside, Math.abs((sheet[(y * size + x) * 4] ?? 0) - (sheet[(y * size + x + 1) * 4] ?? 0)));
      across = Math.max(across, Math.abs((sheet[(y * size + size - 1) * 4] ?? 0) - (sheet[y * size * 4] ?? 0)));
    }
    expect(across).toBeLessThanOrEqual(inside + 1);
  });

  it("keeps an even bed and lets a cliff count two steps only", () => {
    const steps = new Uint8Array(SIZE * SIZE).fill(4);
    const field = { width: SIZE, height: SIZE, heightStep: 0.25, steps };
    const even = Math.round((4 / BED_STEPS_MAX) * 255);
    expect(smoothBed(field).every((value) => value === even)).toBe(true);
    for (let y = 0; y < SIZE; y++) steps[y * SIZE] = 30;
    expect(smoothBed(field)[(SIZE + 1) * 4] ?? 255).toBeLessThan(Math.round((6 / BED_STEPS_MAX) * 255));
  });
});
