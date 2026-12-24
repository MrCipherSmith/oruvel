import { describe, expect, it } from "vitest";

import { levelMarks } from "./ghost.js";
import {
  copyLayerToChannel,
  emptyRect,
  HIGHLIGHT_BLOCKED,
  HIGHLIGHT_OFF_LEVEL,
  HIGHLIGHT_ON_LEVEL,
  footprintTop,
  mainLevel,
  PATH_PIECE_ORDER,
  pickTile,
  rectIsEmpty,
  roadPieceAt,
  tileHash,
  tileTop,
  worldX,
  worldZ,
  type GroundField,
  type TileRect,
} from "./groundMath.js";

/** A 6 x 4 field: flat at step 0, a terrace of step 4 on the two eastern columns. */
function field(): GroundField {
  const width = 6;
  const height = 4;
  const steps = new Int32Array(width * height);
  for (let y = 0; y < height; y++) {
    steps[y * width + 4] = 4;
    steps[y * width + 5] = 4;
  }
  return { width, height, heightStep: 0.25, steps };
}

describe("tile and world coordinates", () => {
  it("puts tile y to the south: row 0 is the far, northern edge", () => {
    const f = field();
    expect(worldX(0)).toBe(0.5);
    expect(worldZ(f, 0)).toBe(3.5);
    expect(worldZ(f, 3)).toBe(0.5);
  });

  it("reads a tile's top and the highest top under a footprint", () => {
    const f = field();
    expect(tileTop(f, 0, 0)).toBe(0);
    expect(tileTop(f, 4, 2)).toBe(1);
    expect(footprintTop(f, 3, 1, 2, 2)).toBe(1);
    expect(footprintTop(f, 0, 0, 2, 2)).toBe(0);
  });
});

describe("pickTile", () => {
  const hit = { x: -1, y: -1 };

  it("finds the tile straight below a vertical ray", () => {
    const f = field();
    expect(pickTile(f, 2.5, 10, 0.5, 0, -1, 0, hit)).toBe(true);
    expect(hit).toEqual({ x: 2, y: 3 });
    expect(pickTile(f, 0.25, 10, 3.75, 0, -1, 0, hit)).toBe(true);
    expect(hit).toEqual({ x: 0, y: 0 });
  });

  it("stops at the terrace in front of the flat ground behind it", () => {
    const f = field();
    // From the east and above, heading west and down: over the terrace at height 1 the ray
    // is already below its top, although it would reach the low ground only at x = 3.
    expect(pickTile(f, 8, 4, 1.5, -1, -0.8, 0, hit)).toBe(true);
    expect(hit).toEqual({ x: 4, y: 2 });
  });

  it("hits the riser of a terrace seen from the low side", () => {
    const f = field();
    // From the west, low: crosses x = 4 at height 0.5, below the terrace top of 1.
    expect(pickTile(f, 0, 1.5, 2.5, 1, -0.25, 0, hit)).toBe(true);
    expect(hit).toEqual({ x: 4, y: 1 });
  });

  it("misses when the ray passes beside the map or points upwards", () => {
    const f = field();
    expect(pickTile(f, -3, 10, 0.5, 0, -1, 0, hit)).toBe(false);
    expect(pickTile(f, 2.5, 10, 0.5, 0, 1, 0, hit)).toBe(false);
    expect(pickTile(f, 2.5, 10, 9, 1, -0.01, 0, hit)).toBe(false);
  });
});

describe("copyLayerToChannel", () => {
  it("reports the smallest rectangle of changed texels, and nothing when nothing changed", () => {
    const width = 5;
    const height = 4;
    const layer = new Int32Array(width * height);
    const mirror = new Uint8Array(width * height * 4);
    const dirty: TileRect = { x0: 0, y0: 0, x1: -1, y1: -1 };
    copyLayerToChannel(layer, width, height, mirror, 0, 15, dirty);
    expect(rectIsEmpty(dirty)).toBe(true);

    layer[1 * width + 3] = 15;
    layer[2 * width + 1] = 3;
    copyLayerToChannel(layer, width, height, mirror, 0, 15, dirty);
    expect(dirty).toEqual({ x0: 1, y0: 1, x1: 3, y1: 2 });
    expect(mirror[(1 * width + 3) * 4]).toBe(255);
    expect(mirror[(2 * width + 1) * 4]).toBe(51);

    copyLayerToChannel(layer, width, height, mirror, 0, 15, dirty);
    expect(rectIsEmpty(dirty)).toBe(true);
  });

  it("clamps values and leaves the other channels alone", () => {
    const layer = new Int32Array([250, -4]);
    const mirror = new Uint8Array(8).fill(7);
    const dirty: TileRect = { x0: 0, y0: 0, x1: -1, y1: -1 };
    copyLayerToChannel(layer, 2, 1, mirror, 1, 100, dirty);
    expect([...mirror]).toEqual([7, 255, 7, 7, 7, 0, 7, 7]);
    emptyRect(dirty);
    expect(rectIsEmpty(dirty)).toBe(true);
  });
});

describe("roadPieceAt", () => {
  const width = 5;
  const height = 5;
  function roads(...tiles: readonly (readonly [number, number])[]): Int32Array {
    const layer = new Int32Array(width * height);
    for (const [x, y] of tiles) {
      layer[y * width + x] = 1;
    }
    return layer;
  }
  function at(layer: Int32Array, x: number, y: number): { piece: string | undefined; turns: number } {
    const out = { piece: 0, turns: 0 };
    roadPieceAt(layer, width, height, x, y, out);
    return { piece: PATH_PIECE_ORDER[out.piece], turns: out.turns };
  }

  it("names the piece by the number and place of road neighbours", () => {
    expect(at(roads([2, 2]), 2, 2).piece).toBe("single");
    expect(at(roads([2, 2], [2, 3]), 2, 2).piece).toBe("end");
    expect(at(roads([2, 1], [2, 2], [2, 3]), 2, 2).piece).toBe("straight");
    expect(at(roads([2, 2], [2, 3], [3, 2]), 2, 2).piece).toBe("corner");
    expect(at(roads([2, 2], [2, 3], [3, 2], [1, 2]), 2, 2).piece).toBe("tee");
    expect(at(roads([2, 2], [2, 3], [3, 2], [1, 2], [2, 1]), 2, 2).piece).toBe("cross");
  });

  it("turns an end piece by one quarter for each quarter its neighbour moves round", () => {
    const south = at(roads([2, 2], [2, 3]), 2, 2).turns;
    const west = at(roads([2, 2], [1, 2]), 2, 2).turns;
    const north = at(roads([2, 2], [2, 1]), 2, 2).turns;
    const east = at(roads([2, 2], [3, 2]), 2, 2).turns;
    // The view's turn takes north towards east, so south goes to west, north and east.
    expect(south).toBe(0);
    expect([west, north, east]).toEqual([1, 2, 3]);
  });

  it("treats the map's edge as no road and joins any road kind with any other", () => {
    expect(at(roads([0, 0]), 0, 0).piece).toBe("single");
    const mixed = roads([2, 2], [2, 3]);
    mixed[3 * width + 2] = 2;
    expect(at(mixed, 2, 2).piece).toBe("end");
  });
});

describe("tileHash", () => {
  it("is a fixed value in [0, 1) that differs between neighbours", () => {
    const a = tileHash(3, 4, 0);
    expect(a).toBe(tileHash(3, 4, 0));
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
    expect(tileHash(4, 4, 0)).not.toBe(a);
    expect(tileHash(3, 4, 1)).not.toBe(a);
  });
});

describe("the highlight byte (ghost footprint and reach wash in one channel)", () => {
  it("a new highlight code keeps the wash, and every pair of code and wash reads back apart", async () => {
    const { HIGHLIGHT_BLOCKED, HIGHLIGHT_NONE, HIGHLIGHT_OK, HIGHLIGHT_SCALE, HIGHLIGHT_WARN, WASH_CODE, WASH_VALUE, highlightByte } = await import("./groundMath.js");
    const seen = new Set<number>();
    for (const washed of [0, WASH_VALUE]) {
      for (let code = 0; code < WASH_CODE; code++) {
        const byte = highlightByte(washed, code);
        expect(byte).toBeLessThan(256);
        // What the shader does: the byte divided by the scale is the code, plus WASH_CODE with the wash.
        expect(Math.round(byte / HIGHLIGHT_SCALE)).toBe(code + (washed === 0 ? 0 : WASH_CODE));
        seen.add(byte);
      }
    }
    expect(seen.size).toBe(2 * WASH_CODE);
    // A ghost comes and goes over washed ground: the wash is still there.
    let tile = WASH_VALUE;
    for (const code of [HIGHLIGHT_OK, HIGHLIGHT_WARN, HIGHLIGHT_BLOCKED, HIGHLIGHT_NONE]) tile = highlightByte(tile, code);
    expect(tile).toBe(WASH_VALUE);
    expect(highlightByte(highlightByte(0, HIGHLIGHT_WARN), HIGHLIGHT_NONE)).toBe(0);
  });

  it("the placement mark shares the byte with the highlight and the wash, and none of the three disturbs another", async () => {
    const { HIGHLIGHT_BLOCKED, HIGHLIGHT_OK, HIGHLIGHT_SCALE, MARK_FAIR, MARK_GOOD, MARK_MAX, MARK_NONE, MARK_POOR, MARK_ROAD_FIRST, WASH_CODE, WASH_VALUE, highlightByte, markByte } = await import("./groundMath.js");
    // What the shader does: the remainder below the scale is the mark, the rest divided by the scale is the code.
    const markOf = (byte: number): number => byte % HIGHLIGHT_SCALE;
    const codeOf = (byte: number): number => Math.floor(byte / HIGHLIGHT_SCALE);
    expect(MARK_MAX).toBe(MARK_POOR + MARK_ROAD_FIRST);
    expect(MARK_MAX).toBeLessThan(HIGHLIGHT_SCALE);
    expect(new Set([MARK_NONE, MARK_GOOD, MARK_FAIR, MARK_POOR]).size).toBe(4);
    for (const washed of [0, WASH_VALUE]) {
      for (let code = 0; code < WASH_CODE; code++) {
        for (let mark = 0; mark <= MARK_MAX; mark++) {
          const byte = markByte(highlightByte(washed, code), mark);
          expect(byte).toBeLessThanOrEqual(255);
          expect(markOf(byte)).toBe(mark);
          expect(codeOf(byte)).toBe(code + (washed === 0 ? 0 : WASH_CODE));
          // A new highlight keeps the mark and the wash; a new mark keeps the highlight and the wash.
          expect(markOf(highlightByte(byte, HIGHLIGHT_BLOCKED))).toBe(mark);
          expect(codeOf(markByte(byte, MARK_NONE))).toBe(codeOf(byte));
        }
      }
    }
    // Out of range values are held to the range, so that a wrong mark can never read as a highlight.
    expect(markOf(markByte(HIGHLIGHT_OK * HIGHLIGHT_SCALE, 99))).toBe(MARK_MAX);
    expect(codeOf(markByte(HIGHLIGHT_OK * HIGHLIGHT_SCALE, 99))).toBe(HIGHLIGHT_OK);
    expect(markByte(HIGHLIGHT_OK * HIGHLIGHT_SCALE, -3)).toBe(HIGHLIGHT_OK * HIGHLIGHT_SCALE);
  });
});

describe("a footprint on two levels", () => {
  it("names the level of most tiles, the lower one of equals, and nothing on even ground", () => {
    expect(mainLevel(field(), 0, 0, 4, 3)).toBe(-1);
    expect(mainLevel(field(), 2, 0, 3, 2)).toBe(0);
    expect(mainLevel(field(), 3, 0, 3, 2)).toBe(4);
    expect(mainLevel(field(), 3, 0, 2, 2)).toBe(0);
    // Tiles outside the map have no level.
    expect(mainLevel(field(), -3, 0, 8, 1)).toBe(0);
  });

  it("marks exactly the tiles that are off that level", () => {
    const marks = levelMarks(field(), 2, 1, 3, 2);
    expect(marks[0]).toMatchObject({ x: 2, y: 1, w: 3, h: 2, code: HIGHLIGHT_ON_LEVEL });
    expect(marks.slice(1).map(({ x, y, code }) => [x, y, code])).toEqual([[4, 1, HIGHLIGHT_OFF_LEVEL], [4, 2, HIGHLIGHT_OFF_LEVEL]]);
    expect(levelMarks(field(), 0, 0, 2, 2)).toMatchObject([{ code: HIGHLIGHT_BLOCKED }]);
  });
});
