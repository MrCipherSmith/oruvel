import { describe, expect, it } from "vitest";

import { walkPieces } from "./walkLines.js";

describe("the pieces of a drawn walk", () => {
  it("join neighbouring tiles once, however often they were walked, beside the middle on every road", () => {
    // Out along a road east and round a corner south, and home the same way, on a map 10 wide.
    const out = [11, 12, 13, 23, 33];
    const pieces = walkPieces([...out, ...[...out].reverse()], 10, 0.17);
    expect(pieces.length).toBe(4);
    for (const { x0, y0, x1, y1 } of pieces) {
      expect(Math.abs(x1 - x0) + Math.abs(y1 - y0)).toBeCloseTo(1, 9);
      expect((x0 % 1) - 0.5).toBeCloseTo(0.17, 9);
      expect((y0 % 1) - 0.5).toBeCloseTo(0.17, 9);
    }
    expect(walkPieces([], 10, 0)).toEqual([]);
    expect(walkPieces([5], 10, 0)).toEqual([]);
  });
});
