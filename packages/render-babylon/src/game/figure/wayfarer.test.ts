import { describe, expect, it } from "vitest";

import { drawWalker, newWay, type Drawn } from "./wayfarer.js";

const TICKS = 10;
const CORNER = 0.4;

/** Walks through tiles as the simulation does and returns the drawn places, ten a tick. */
function walk(tiles: readonly (readonly [number, number])[], lane: number, restAfter = 0): Drawn[] {
  const way = newWay();
  const out: Drawn[] = [];
  let time = 0;
  const put = (tile: number, from: readonly [number, number], step: readonly [number, number], share: number): void => {
    const drawn: Drawn = { x: 0, y: 0, faceX: 0, faceY: 0, moving: false };
    drawWalker(way, tile, from[0], from[1], step[0], step[1], share, time, TICKS, CORNER, lane, false, drawn);
    out.push(drawn);
  };
  for (let i = 0; i + 1 < tiles.length; i++) {
    const from = tiles[i] ?? [0, 0];
    const to = tiles[i + 1] ?? from;
    for (let k = 0; k < TICKS * 10; k++) {
      put(i, from, [to[0] - from[0], to[1] - from[1]], k / (TICKS * 10));
      time += 0.1;
    }
  }
  for (let k = 0; k < restAfter * 10; k++) {
    put(tiles.length, tiles.at(-1) ?? [0, 0], [0, 0], 0);
    time += 0.1;
  }
  return out;
}

const largestStep = (places: readonly Drawn[]): number => Math.max(...places.slice(1).map((at, i) => Math.hypot(at.x - (places[i]?.x ?? 0), at.y - (places[i]?.y ?? 0))));

describe("a walker of the rules between two ticks", () => {
  it("goes at an even pace, behind the simulation by half the curve and in its lane", () => {
    const places = walk([[0, 0], [1, 0], [2, 0], [3, 0]], 0.2);
    const at = places[150];
    expect(at?.x).toBeCloseTo(1.5 - CORNER / 2, 5);
    // It goes east, so its right is the south: y grows.
    expect(at?.y).toBeCloseTo(0.2, 5);
    expect(largestStep(places)).toBeLessThanOrEqual(0.0101);
  });

  it("takes corners and turns about without a jump", () => {
    for (const tiles of [[[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [1, 0], [1, -1], [0, -1]], [[0, 0], [1, 0], [0, 0]]] as const) {
      const places = walk(tiles, 0.2);
      expect(largestStep(places)).toBeLessThan(0.025);
      for (const at of places) expect(Math.hypot(at.faceX, at.faceY)).toBeCloseTo(1, 5);
      for (let i = 1; i < places.length; i++) {
        const a = places[i - 1];
        const b = places[i];
        expect((a?.faceX ?? 0) * (b?.faceX ?? 0) + (a?.faceY ?? 0) * (b?.faceY ?? 0)).toBeGreaterThan(0.95);
      }
    }
  });

  it("comes to rest where the simulation says, and stands", () => {
    const places = walk([[0, 0], [1, 0]], 0, 10);
    expect(places.at(-1)).toMatchObject({ x: 1, moving: false });
    expect(places[101]?.moving).toBe(true);
    expect(largestStep(places)).toBeLessThanOrEqual(0.0101);
  });
});
