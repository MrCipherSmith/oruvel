import { loadBaseContent } from "@rc/content";
import { describe, expect, it } from "vitest";

import {
  carriedTile, columnOf, cutHalves, grainAt, plotColumns, plotDepth, plotFront, reapedTile, sheavesOn, TILE_BARE, TILE_CUT, TILE_HALF_ACROSS, TILE_HALF_ALONG, TILE_RIPE,
} from "./harvest.js";
import { BUILDING_MODELS } from "./modelTable.js";

const DAYS = 24;
const SIZES = [1, 2, 3, 4, 5, 6];
const SIDES = [0, 1, 2, 3];

/** A map of 20 by 20 with roads on the given tiles. */
function mapWith(roads: readonly (readonly [number, number])[]): Parameters<typeof plotFront>[0] {
  const road = new Uint8Array(400);
  for (const [x, y] of roads) road[y * 20 + x] = 1;
  return { width: 20, height: 20, layers: { road } };
}
const row = (y: number, x0: number, x1: number): [number, number][] => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y]);
const column = (x: number, y0: number, y1: number): [number, number][] => Array.from({ length: y1 - y0 + 1 }, (_, i) => [x, y0 + i]);

/** The looks of all tiles, a row of the plot after the other. */
const looks = (w: number, h: number, tile: (tx: number, ty: number) => { readonly stage: number }): number[][] => Array.from({ length: h }, (_, ty) => Array.from({ length: w }, (_, tx) => tile(tx, ty).stage));

describe("the side a plot is cut from", () => {
  it("is the one with the road, near or a tile away", () => {
    // A plot of 4 by 3 at 8, 8: rows 8 to 10, columns 8 to 11.
    const of = (roads: readonly (readonly [number, number])[]): number => plotFront(mapWith(roads), 8, 8, 4, 3);
    expect(of(row(11, 2, 18))).toBe(0);
    expect(of(column(7, 2, 18))).toBe(1);
    expect(of(row(7, 2, 18))).toBe(2);
    expect(of(column(12, 2, 18))).toBe(3);
    expect(of(row(6, 2, 18))).toBe(2);
    expect(of([])).toBe(0);
  });

  it("is the side with more road where there are several, and always the same of equal ones", () => {
    const of = (roads: readonly (readonly [number, number])[]): number => plotFront(mapWith(roads), 8, 8, 4, 4);
    expect(of([...row(7, 8, 11), ...column(12, 8, 9)])).toBe(2);
    expect(of([...row(7, 8, 11), ...row(12, 8, 11)])).toBe(0);
    // A road beside the plot counts before a longer one farther out.
    expect(of([...row(6, 8, 11), [7, 9]])).toBe(1);
  });

  it("asks nothing of tiles beyond the map", () => {
    expect(plotFront(mapWith([]), 0, 0, 2, 2)).toBe(0);
    expect(plotFront(mapWith(row(17, 18, 19)), 18, 18, 2, 2)).toBe(2);
  });
});

describe("a field on a day of its ripe month", () => {
  it("is open at its front from the first day, goes back day by day, and is done a day before the harvest", () => {
    for (const depth of SIZES) {
      const ends = new Set<number>();
      for (let at = 0; at < 40; at++) {
        const days = Array.from({ length: DAYS }, (_, day) => cutHalves(at, 3 * at, at % 5, depth, day, DAYS));
        expect(days[0]).toBe(1);
        days.forEach((halves, day) => {
          // No more than a step at once.
          if (day > 0) expect([0, 1]).toContain(halves - (days[day - 1] ?? 0));
        });
        // Every column ends on one of the last days, and not all on the same.
        const end = days.indexOf(2 * depth);
        expect(end).toBeGreaterThanOrEqual(DAYS - 6);
        ends.add(end);
      }
      expect(ends.size).toBeGreaterThan(2);
    }
  });

  it("looks as far cut as its reapers have come, whatever its size and its front", () => {
    for (const w of SIZES) for (const h of SIZES) for (const front of SIDES) for (const day of [0, 7, 16, DAYS - 1]) {
      const depth = plotDepth(front, w, h);
      expect(depth * plotColumns(front, w, h)).toBe(w * h);
      for (let tx = 0; tx < w; tx++) for (let ty = 0; ty < h; ty++) {
        const behind = [h - 1 - ty, tx, ty, w - 1 - tx][front] ?? 0;
        const grain = grainAt(cutHalves(5, 6, columnOf(front, tx, ty), depth, day, DAYS));
        const { stage, turns } = reapedTile(5, 6, w, h, front, day, DAYS, tx, ty);
        const half = front === 0 || front === 2 ? TILE_HALF_ALONG : TILE_HALF_ACROSS;
        expect(stage).toBe(grain >= behind + 1 ? TILE_CUT : grain > behind ? half : TILE_RIPE);
        // The rows of all tiles run the same way: a tile is turned by half a turn or not at all.
        expect(turns % 2).toBe(0);
        // The cut half of a model lies at its south, or at its east, and is turned to the front.
        if (stage === half) expect(turns).toBe(front === 0 || front === 3 ? 0 : 2);
      }
    }
  });

  it("stands for most of the month, and nothing of it is left to vanish at the harvest", () => {
    for (const w of SIZES) for (const h of SIZES) for (const front of SIDES) {
      const standing = (day: number): number => looks(w, h, (tx, ty) => reapedTile(1, 2, w, h, front, day, DAYS, tx, ty)).flat().filter((stage) => stage !== TILE_CUT).length;
      expect(standing(DAYS - 7)).toBeGreaterThan(0);
      expect(standing(DAYS - 1)).toBe(0);
    }
  });
});

describe("a plot whose harvest waits for its carters", () => {
  it("shows a tile with sheaves for each part of it, the far ones last", () => {
    for (const front of SIDES) for (let sheaves = 0; sheaves <= 14; sheaves++) {
      const stages = looks(4, 3, (tx, ty) => carriedTile(5, 6, 4, 3, front, sheaves, tx, ty));
      expect(stages.flat().filter((stage) => stage === TILE_CUT).length).toBe(Math.min(12, sheaves));
      expect(stages.flat().every((stage) => stage === TILE_CUT || stage === TILE_BARE)).toBe(true);
    }
    // Front in the south: the last sheaves stand in the north.
    expect(looks(3, 2, (tx, ty) => carriedTile(5, 6, 3, 2, 0, 3, tx, ty))).toEqual([[TILE_CUT, TILE_CUT, TILE_CUT], [TILE_BARE, TILE_BARE, TILE_BARE]]);
  });
});

it("a plot is bared tile by tile in the first days of the harvest month, however little lies there, and never of what does", () => {
  for (const tiles of [2, 9, 16, 36]) for (const needed of [0, 1, 5, 40]) {
    const days = Array.from({ length: DAYS }, (_, day) => sheavesOn(needed, tiles, day));
    expect(days[0]).toBe(tiles);
    expect(days[DAYS - 1]).toBe(Math.min(tiles, needed));
    days.forEach((now, day) => {
      expect(now).toBeGreaterThanOrEqual(Math.min(tiles, needed));
      if (day > 0) expect((days[day - 1] ?? 0) - now).toBeLessThanOrEqual(Math.ceil(tiles / 8));
    });
  }
});

it("a plot has a model for every look of its tiles", () => {
  const plot = loadBaseContent().buildings.find((kind) => kind.plot !== null);
  const stages = BUILDING_MODELS[plot?.id ?? ""]?.stages ?? [];
  expect([TILE_BARE, TILE_RIPE, TILE_CUT, TILE_HALF_ALONG, TILE_HALF_ACROSS].map((stage) => stages[stage])).toEqual(
    ["bare", "ripe", "cut", "half_along", "half_across"].map((name) => `ground/flood_plot_${name}`),
  );
});
