import { partGeometry, STYLE } from "@rc/asset-kit";
import { describe, expect, it } from "vitest";

import { roadTilesOf } from "./ghost.js";
import { HEIGHT_STEP_UNITS } from "./gameView.js";
import { PATH_PIECE_ORDER, type GroundField } from "./groundMath.js";
import { emptyRoadShape, onRamp, plannedRamps, roadShapeAt, steepenRamp, surfaceHeight, walkHeight } from "./roadShape.js";

const STEP = 0.25;

/** A map from two pictures: levels as digits, and road tiles as "#". */
function world(levels: readonly string[], roads: readonly string[]): { field: GroundField; road: Uint8Array } {
  const width = levels[0]?.length ?? 0;
  const read = (rows: readonly string[], of: (char: string) => number): Uint8Array => Uint8Array.from(rows.join(""), of);
  return { field: { width, height: levels.length, heightStep: STEP, steps: read(levels, Number) }, road: read(roads, (char) => (char === "#" ? 1 : 0)) };
}

function shape(levels: readonly string[], roads: readonly string[], x: number, y: number): { piece: string | undefined; turns: number; ramp: number; rampSide: number; arms: number[] } {
  const { field, road } = world(levels, roads);
  const out = emptyRoadShape();
  roadShapeAt(road, field, x, y, out);
  return { piece: PATH_PIECE_ORDER[out.piece], turns: out.turns, ramp: out.ramp, rampSide: out.rampSide, arms: [...out.arms] };
}

const CROSS = [".#.", "###", ".#."];
const SOUTH = 0;
const WEST = 1;
const NORTH = 2;
const EAST = 3;

describe("roadShapeAt", () => {
  it("makes a straight tile below a step one ramp, turned to the higher side", () => {
    const row = ["...", "###", "..."];
    const column = [".#.", ".#.", ".#."];
    expect(shape(["000", "001", "000"], row, 1, 1)).toMatchObject({ ramp: 1, rampSide: EAST, arms: [0, 0, 0, 0] });
    expect(shape(["000", "100", "000"], row, 1, 1)).toMatchObject({ ramp: 1, rampSide: WEST });
    expect(shape(["010", "000", "000"], column, 1, 1)).toMatchObject({ ramp: 1, rampSide: NORTH });
    expect(shape(["000", "000", "010"], column, 1, 1)).toMatchObject({ ramp: 1, rampSide: SOUTH });
  });

  it("keeps the upper tile of a step flat, and every tile of a level road", () => {
    expect(shape(["000", "110", "000"], ["...", "###", "..."], 1, 1)).toMatchObject({ piece: "straight", ramp: 0, arms: [0, 0, 0, 0] });
    expect(shape(["333", "333", "333"], CROSS, 1, 1)).toMatchObject({ piece: "cross", ramp: 0, arms: [0, 0, 0, 0] });
  });

  it("climbs on from a tile that is itself climbed to", () => {
    expect(shape(["000", "012", "000"], ["...", "###", "..."], 1, 1)).toMatchObject({ ramp: 1, rampSide: EAST });
  });

  it("gives a step of several levels one ramp that climbs them all", () => {
    expect(shape(["000", "004", "000"], ["...", "###", "..."], 1, 1)).toMatchObject({ ramp: 4, rampSide: EAST });
  });

  it("keeps the flat piece of a corner, a T, a crossing, a dead end and a hollow, with short ramps on the climbing arms", () => {
    expect(shape(["000", "001", "000"], ["...", ".##", ".#."], 1, 1)).toMatchObject({ piece: "corner", ramp: 0, arms: [0, 0, 0, 1] });
    expect(shape(["000", "001", "000"], [".#.", ".##", ".#."], 1, 1)).toMatchObject({ piece: "tee", ramp: 0, arms: [0, 0, 0, 1] });
    expect(shape(["010", "200", "000"], CROSS, 1, 1)).toMatchObject({ piece: "cross", ramp: 0, arms: [0, 2, 1, 0] });
    expect(shape(["010", "000", "000"], [".#.", ".#.", "..."], 1, 1)).toMatchObject({ piece: "end", turns: NORTH, ramp: 0, arms: [0, 0, 1, 0] });
    expect(shape(["000", "101", "000"], ["...", "###", "..."], 1, 1)).toMatchObject({ piece: "straight", ramp: 0, arms: [0, 1, 0, 1] });
  });

  it("takes no notice of higher ground without a road", () => {
    expect(shape(["999", "000", "999"], ["...", "###", "..."], 1, 1)).toMatchObject({ piece: "straight", ramp: 0, arms: [0, 0, 0, 0] });
  });
});

describe("walkHeight", () => {
  /** Heights along a whole walk over tile indices, ten samples to a tile. */
  function walk(levels: readonly string[], roads: readonly string[], tiles: readonly number[]): number[] {
    const { field, road } = world(levels, roads);
    const heights: number[] = [];
    for (let i = 0; i + 1 < tiles.length; i++) {
      for (let k = 0; k < 10; k++) heights.push(walkHeight(road, field, tiles[i] ?? 0, tiles[i + 1] ?? 0, k / 10));
    }
    const last = tiles.at(-1) ?? 0;
    heights.push(walkHeight(road, field, last, last, 0));
    return heights;
  }
  const largestJump = (heights: readonly number[]): number => Math.max(...heights.slice(1).map((height, i) => Math.abs(height - (heights[i] ?? 0))));

  it("goes evenly up a whole ramp: from the foot at one edge to the top at the other", () => {
    const { field, road } = world(["001"], ["###"]);
    expect(walkHeight(road, field, 0, 1, 0.25)).toBe(0);
    expect(walkHeight(road, field, 0, 1, 0.5)).toBeCloseTo(0);
    expect(walkHeight(road, field, 0, 1, 0.75)).toBeCloseTo(STEP / 4);
    expect(walkHeight(road, field, 1, 2, 0)).toBeCloseTo(STEP / 2);
    expect(walkHeight(road, field, 1, 2, 0.25)).toBeCloseTo((STEP * 3) / 4);
    expect(walkHeight(road, field, 1, 2, 0.5)).toBeCloseTo(STEP);
    expect(walkHeight(road, field, 1, 2, 0.9)).toBeCloseTo(STEP);
    // Standing still on the ramp's middle, and the same place from the other direction.
    expect(walkHeight(road, field, 1, 1, 0)).toBeCloseTo(STEP / 2);
    expect(walkHeight(road, field, 2, 1, 0.75)).toBeCloseTo((STEP * 3) / 4);
  });

  it("never jumps: up and down stairs of ramps, short arms, and out over open ground", () => {
    const up = walk(["0012234"], ["#######"], [0, 1, 2, 3, 4, 5, 6]);
    expect(up[0]).toBe(0);
    expect(up.at(-1)).toBeCloseTo(4 * STEP);
    expect(largestJump(up)).toBeLessThanOrEqual(STEP / 10 + 1e-9);
    expect(walk(["0012234"], ["#######"], [6, 5, 4, 3, 2, 1, 0]).reverse().map((h) => h.toFixed(6))).toEqual(up.map((h) => h.toFixed(6)));
    // A corner's short arm is twice as steep; a dead end is left over open ground.
    expect(largestJump(walk(["001", "001"], ["##.", ".##"], [0, 1, 4, 5, 2]))).toBeLessThanOrEqual(STEP / 5 + 1e-9);
    expect(largestJump(walk(["0011"], ["###."], [0, 1, 2, 3, 2, 1]))).toBeLessThanOrEqual(STEP / 10 + 1e-9);
  });

  it("knows when a figure is on a ramp", () => {
    const { field, road } = world(["0011"], ["####"]);
    expect([onRamp(road, field, 0, 1, 0.2), onRamp(road, field, 0, 1, 0.7), onRamp(road, field, 1, 2, 0.2), onRamp(road, field, 1, 2, 0.7)]).toEqual([false, true, true, false]);
  });
});

describe("plannedRamps", () => {
  it("lists the new ramps of a planned road, also on the road it joins, and none that stand already", () => {
    const { field, road } = world(["0112"], ["##.."]);
    const tiles = [{ x: 2, y: 0 }, { x: 3, y: 0 }];
    // The dead end at 0 has its short ramp already.
    expect(plannedRamps(road, field, tiles, new Uint8Array(4))).toEqual([{ x: 2, y: 0, side: EAST, levels: 1, whole: true, tile: 0 }]);
    const below = world(["001"], ["##."]);
    expect(plannedRamps(below.road, below.field, [{ x: 2, y: 0 }], new Uint8Array(3))).toEqual([{ x: 1, y: 0, side: EAST, levels: 1, whole: true, tile: 0 }]);
  });

  it("is asked only for previews that are a run of single tiles", () => {
    const piece = (x: number, y: number, w = 1): { x: number; y: number; w: number; h: number; allowed: boolean } => ({ x, y, w, h: w, allowed: true });
    expect(roadTilesOf([piece(9, 9), piece(1, 1), piece(2, 1)])).toEqual([piece(1, 1), piece(2, 1)]);
    expect(roadTilesOf([piece(9, 9), piece(1, 1)])).toEqual([]);
    expect(roadTilesOf([piece(1, 1, 2), piece(3, 1, 2)])).toEqual([]);
  });
});

describe("surfaceHeight", () => {
  const FLOOR = 0.04;
  const free = (field: GroundField): Int32Array => new Int32Array(field.width * field.height).fill(-1);

  it("follows a road as walkHeight does, on top of its paving", () => {
    const { field, road } = world(["000000", "001123", "000000"], ["......", "######", "......"]);
    for (let from = 6; from < 11; from++) {
      for (let share = 0; share < 1; share += 0.1) {
        const x = (from % 6) + 0.5 + share;
        expect(surfaceHeight(road, free(field), field, x, 1.5), `x ${String(x)}`).toBeCloseTo(walkHeight(road, field, from, from + 1, share) + FLOOR, 5);
      }
    }
  });

  it("takes a riser without a ramp as a short step at the edge, with no jump", () => {
    const { field, road } = world(["001"], ["..."]);
    const at = (x: number): number => surfaceHeight(road, free(field), field, x, 0.5);
    expect(at(1.5)).toBe(0);
    expect(at(1.85)).toBe(0);
    expect(at(2)).toBeCloseTo(STEP / 2, 5);
    expect(at(1.9999)).toBeCloseTo(STEP / 2, 2);
    expect(at(2.2)).toBe(STEP);
  });

  it("stands on the floor of a building", () => {
    const { field, road } = world(["000"], ["..."]);
    const occupant = free(field);
    occupant[1] = 7;
    expect(surfaceHeight(road, occupant, field, 1.5, 0.5)).toBeCloseTo(FLOOR, 5);
  });
});

describe("the ramp piece", () => {
  // The kit's part in the view's frame, as the kit reader delivers it: z changes sign.
  const kit = partGeometry("path_ramp");
  const positions = new Float32Array(kit.positions);
  const normals = new Float32Array(kit.normals);
  for (let i = 2; i < positions.length; i += 3) {
    positions[i] = -(positions[i] ?? 0);
    normals[i] = -(normals[i] ?? 0);
  }
  const source = { positions, normals, colors: new Float32Array(0), indices: kit.indices, triangles: kit.indices.length / 3 };

  it("climbs exactly one height step of the view", () => {
    expect(HEIGHT_STEP_UNITS).toBe(STYLE.heightStep);
    expect(steepenRamp(source, 1, STEP)).toBe(source);
  });

  it("is made steeper with its foot, its base and its width unchanged", () => {
    const steep = steepenRamp(source, 3, STEP);
    for (let i = 0; i < positions.length; i += 3) {
      const y = positions[i + 1] ?? 0;
      const share = 0.5 - (positions[i + 2] ?? 0);
      expect(steep.positions[i]).toBe(positions[i]);
      expect(steep.positions[i + 1]).toBeCloseTo(y === 0 ? 0 : y + 2 * STEP * share, 5);
      expect(steep.positions[i + 2]).toBe(positions[i + 2]);
    }
  });

  it("computes the normals the kit computes", () => {
    // A ramp steepened by nothing but a zero step keeps its shape, so its normals must come out equal.
    const same = steepenRamp(source, 2, 0);
    same.normals.forEach((value, i) => {
      expect(value).toBeCloseTo(normals[i] ?? 0, 3);
    });
  });
});
