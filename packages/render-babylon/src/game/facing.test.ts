// Which way a building looks: the player's choice, else the road. That everything drawn about a building asks this
// one function is held by tests/scenarios/turn-buildings.test.ts.
import { describe, expect, it } from "vitest";

import { writeTurnedMatrix } from "../spike/buildings.js";
import { buildingFacing, headingOf, modelSide, type HeadedBuildings, type RoadGrid } from "./facing.js";

const grid = (...roads: readonly (readonly [number, number])[]): RoadGrid => {
  const road = new Uint8Array(12 * 12);
  for (const [x, y] of roads) road[y * 12 + x] = 1;
  return { width: 12, height: 12, layers: { road } };
};
const one = (w: number, h: number, turnPlusOne: number): HeadedBuildings => ({ x: [4], y: [4], w: [w], h: [h], turnPlusOne: [turnPlusOne] });

describe("the heading of a building", () => {
  it("is the road's while the player has chosen none, and follows a road laid later", () => {
    expect(headingOf(grid(), one(2, 2, 0), 0)).toBe(0);
    const sides: [readonly [number, number], number][] = [[[4, 6], 0], [[3, 4], 1], [[4, 3], 2], [[6, 5], 3]];
    for (const [road, turns] of sides) expect(headingOf(grid(road), one(2, 2, 0), 0), String(road)).toBe(turns);
    // One that is not square looks north or south only.
    expect(headingOf(grid([6, 5]), one(2, 3, 0), 0)).toBe(0);
    expect(headingOf(grid([6, 5], [4, 3]), one(2, 3, 0), 0)).toBe(2);
    expect(buildingFacing(grid([4, 3]), 4, 4, 2, 3)).toBe(2);
    // With a gap to the road it looks at the nearest one all the same, and at one beside it first.
    for (const [road, turns] of [[[4, 7], 0], [[1, 4], 1], [[4, 2], 2], [[8, 5], 3]] as const) expect(headingOf(grid(road), one(2, 2, 0), 0), String(road)).toBe(turns);
    expect(headingOf(grid([4, 7], [3, 4]), one(2, 2, 0), 0)).toBe(1);
    expect(headingOf(grid([0, 4]), one(2, 2, 0), 0)).toBe(0);
  });

  it("is the player's once one is chosen, wherever the roads are", () => {
    for (let turn = 0; turn < 4; turn++) for (const roads of [grid(), grid([4, 6]), grid([3, 4], [4, 3])]) expect(headingOf(roads, one(2, 2, turn + 1), 0)).toBe(turn);
  });

  it("lays a model of two by three exactly on its footprint: two by three, or three by two after a quarter turn", () => {
    const matrix = new Float32Array(16);
    for (let turns = 0; turns < 4; turns++) {
      const [w, h] = turns % 2 === 1 ? [3, 2] : [2, 3];
      expect(modelSide(turns, w, h)).toEqual([2, 3]);
      writeTurnedMatrix(matrix, 0, 4 + w / 2, 0, 4 + h / 2, turns);
      const at = [[-1, -1.5], [1, -1.5], [-1, 1.5], [1, 1.5]].map(([mx, mz]) => [
        (mx as number) * (matrix[0] as number) + (mz as number) * (matrix[8] as number) + (matrix[12] as number),
        (mx as number) * (matrix[2] as number) + (mz as number) * (matrix[10] as number) + (matrix[14] as number),
      ]);
      const xs = at.map(([x]) => x as number);
      const zs = at.map(([, z]) => z as number);
      expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], `turn ${String(turns)}`).toEqual([4, 4 + w, 4, 4 + h]);
    }
  });
});
