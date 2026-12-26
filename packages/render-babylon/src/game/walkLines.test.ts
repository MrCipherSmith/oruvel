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

  it("never join tiles that do not touch, also not across the edge of the map (breaker D-2 of mission 2)", () => {
    // Two ways in one list, as an older save can hold them, and the last tile of a row before the first of the next.
    expect(walkPieces([11, 57, 12, 58], 10, 0)).toEqual([]);
    expect(walkPieces([19, 20, 21], 10, 0)).toEqual([{ x0: 0.5, y0: 2.5, x1: 1.5, y1: 2.5 }]);
  });
});
