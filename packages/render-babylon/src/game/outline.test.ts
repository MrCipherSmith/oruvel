// The rim of what a clearing would remove, and where its strips lie.
import { describe, expect, it } from "vitest";

import { clearedEdges, outlineWidth, writeEdgeMatrix, type OutlinedThing } from "./outline.js";

const road = (x: number, y: number): OutlinedThing => ({ building: -1, x, y, w: 1, h: 1 });
const all = (): boolean => true;

function edges(things: readonly OutlinedThing[], stands: (thing: OutlinedThing) => boolean = all) {
  const owner = new Int32Array(64);
  const out: string[] = [];
  clearedEdges(things, stands, 8, 8, owner, (x, y, side) => void out.push(`${String(x)},${String(y)}${"swne"[side] ?? ""}`));
  return { out, clean: owner.every((value) => value === 0) };
}

describe("clearedEdges", () => {
  it("runs around a building as a whole, not around its tiles", () => {
    const { out, clean } = edges([{ building: 4, x: 2, y: 2, w: 2, h: 2 }]);
    expect(out.sort()).toEqual(["2,2n", "2,2w", "2,3s", "2,3w", "3,2e", "3,2n", "3,3e", "3,3s"]);
    expect(clean).toBe(true);
  });

  it("joins road tiles into one rim, and keeps buildings side by side apart", () => {
    expect(edges([road(1, 1), road(2, 1)]).out).toHaveLength(6);
    expect(edges([{ building: 1, x: 1, y: 1, w: 1, h: 1 }, { building: 2, x: 2, y: 1, w: 1, h: 1 }]).out).toHaveLength(8);
  });

  it("closes at the edge of the map and leaves out what no longer stands", () => {
    expect(edges([road(0, 0)]).out).toHaveLength(4);
    expect(edges([road(0, 0), road(1, 0)], (thing) => thing.x === 1).out.sort()).toEqual(["1,0e", "1,0n", "1,0s", "1,0w"]);
  });
});

describe("the strips", () => {
  it("lie along their side, from the edge inwards", () => {
    const m = new Float32Array(16);
    const at = (x: number, z: number): number[] => [x * (m[0] ?? 0) + z * (m[8] ?? 0) + (m[12] ?? 0), x * (m[2] ?? 0) + z * (m[10] ?? 0) + (m[14] ?? 0)];
    // Tile centre 3.5, 5.5; south is -z.
    writeEdgeMatrix(m, 0, 3.5, 0, 5.5, 0, 0.25);
    expect([at(-0.5, 0), at(0.5, 0), at(0, 1)]).toEqual([[3, 5], [4, 5], [3.5, 5.25]]);
    writeEdgeMatrix(m, 0, 3.5, 0, 5.5, 3, 0.25);
    expect([at(-0.5, 0), at(0.5, 0), at(0, 1)]).toEqual([[4, 5], [4, 6], [3.75, 5.5]]);
  });

  it("stay at least three pixels wide at every zoom step", () => {
    for (const pixels of [16, 24, 36, 54, 81, 120]) expect(outlineWidth(pixels) * pixels).toBeGreaterThanOrEqual(3);
  });
});
