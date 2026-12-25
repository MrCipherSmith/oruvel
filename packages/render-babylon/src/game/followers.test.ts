import { loadBaseContent, loadFigures, loadPackAnimals, loadStreetLife } from "@rc/content";
import { describe, expect, it } from "vitest";

import { DONKEY_REACH } from "./figure/donkeyBody.js";
import { drawWalker, newWay, type Drawn } from "./figure/wayfarer.js";
import { clearTrail, extendTrail, followerPlace, guessWay, layWay, newPlace, newTrail, trailLength, wayFrom, type FollowerPlace, type Footing, type Trail } from "./followers.js";

const pack = loadPackAnimals();
const { corner } = loadFigures();
const { ticksPerTile } = loadBaseContent().walkers;
const heights = loadStreetLife().figureHeights.map((row) => row.hundredths / 100);

type Tile = readonly [number, number];
interface Moment { readonly drover: Drawn; readonly places: readonly FollowerPlace[] }

const behindOf = (k: number, height: number): number => (pack.first + k * pack.next) * height;

function ask(trail: Trail, height: number, moving: boolean): FollowerPlace[] {
  return Array.from({ length: pack.followers["drover"] ?? 0 }, (_, k) => {
    const place = newPlace();
    followerPlace(trail, behindOf(k, height), (pack.turnSpread * height) / 2, pack.appear, moving, place);
    return place;
  });
}

/** The drover walks over tiles as the game draws him; the same tile twice is a tick of standing. Every `every` ticks the file is asked for. */
function walk(tiles: readonly Tile[], height: number, trail = newTrail(), every = 0.5): Moment[] {
  const way = newWay();
  const moments: Moment[] = [];
  let time = 0;
  for (let i = 0; i + 1 < tiles.length; i++) {
    const [fx, fy] = tiles[i] ?? [0, 0];
    const [tx, ty] = tiles[i + 1] ?? [0, 0];
    for (let tick = 0; tick < ticksPerTile; tick += every) {
      const drover: Drawn = { x: 0, y: 0, faceX: 0, faceY: 1, moving: false };
      drawWalker(way, fy * 1000 + fx, fx + 0.5, fy + 0.5, tx - fx, ty - fy, tick / ticksPerTile, time, ticksPerTile, corner, pack.lane, false, drover);
      extendTrail(trail, drover.x, drover.y, tx - fx, ty - fy, behindOf(1, height));
      moments.push({ drover, places: ask(trail, height, drover.moving) });
      time += every;
    }
  }
  return moments;
}

const line = (from: Tile, to: Tile): Tile[] => {
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
  return Array.from({ length: steps + 1 }, (_, i) => [from[0] + Math.sign(to[0] - from[0]) * i, from[1] + Math.sign(to[1] - from[1]) * i] as const);
};
const stand = (tile: Tile, tiles: number): Tile[] => Array.from({ length: tiles }, () => tile);

/** The corners of a donkey's box as seen from above. */
function box(place: FollowerPlace, height: number): readonly Tile[] {
  const { ahead, behind, loaded } = DONKEY_REACH;
  return ([[ahead * 0.62, 1], [ahead * 0.62, -1], [-behind * 0.8, -1], [-behind * 0.8, 1]] as const).map(([along, side]) => [
    place.x + (place.faceX * along - place.faceY * loaded * side) * height, place.y + (place.faceY * along + place.faceX * loaded * side) * height,
  ]);
}

/** How deep two boxes lie in each other, 0 when they do not: the least way that parts them. */
function overlap(a: readonly Tile[], b: readonly Tile[]): number {
  let least = Infinity;
  for (const shape of [a, b]) {
    for (let i = 0; i < 4; i++) {
      const [x0, y0] = shape[i] ?? [0, 0];
      const [x1, y1] = shape[(i + 1) % 4] ?? [0, 0];
      const length = Math.hypot(x1 - x0, y1 - y0);
      const [nx, ny] = [(y1 - y0) / length, (x0 - x1) / length];
      const span = (corners: readonly Tile[]): readonly [number, number] => {
        const values = corners.map(([x, y]) => x * nx + y * ny);
        return [Math.min(...values), Math.max(...values)];
      };
      const [lowA, highA] = span(a);
      const [lowB, highB] = span(b);
      least = Math.min(least, highA - lowB, highB - lowA);
    }
  }
  return Math.max(0, least);
}

/** The drover as a box of his shoulders. */
const man = (at: Drawn, height: number): readonly Tile[] =>
  ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([along, side]) => [at.x + (at.faceX * along * 0.1 - at.faceY * side * 0.17) * height, at.y + (at.faceY * along * 0.1 + at.faceX * side * 0.17) * height]);

function smooth(moments: readonly Moment[], height: number, turnMost: number): void {
  for (let i = 1; i < moments.length; i++) {
    moments[i]?.places.forEach((place, k) => {
      const before = moments[i - 1]?.places[k];
      if (before === undefined || before.shown === 0) return;
      // Half a tick is a twentieth of a tile.
      expect(Math.hypot(place.x - before.x, place.y - before.y), `${String(i)} ${String(k)}`).toBeLessThan(0.12);
      expect(before.faceX * place.faceX + before.faceY * place.faceY, `turn at ${String(i)} of ${String(k)}, height ${String(height)}`).toBeGreaterThan(Math.cos(turnMost));
      expect(Math.hypot(place.faceX, place.faceY)).toBeCloseTo(1, 5);
    });
  }
}

describe.each([Math.min(...heights), Math.max(...heights)])("the file behind the drover, a man %f of a tile tall", (height) => {
  it("goes straight behind him on a straight road, each at its distance", () => {
    const { drover, places } = walk(line([2, 5], [12, 5]), height).at(-1) ?? { drover: { x: 0, y: 0 }, places: [] };
    places.forEach((place, k) => {
      expect(drover.x - place.x).toBeCloseTo(behindOf(k, height), 2);
      expect(place.y).toBeCloseTo(drover.y, 3);
      expect(place.faceX).toBeCloseTo(1, 3);
      expect(place.going).toBe(true);
      expect(place.shown).toBe(1);
    });
  });

  it("keeps to his way round a corner and never touches him or each other", () => {
    const moments = walk([...line([2, 5], [9, 5]), ...line([9, 6], [9, 12]), ...line([10, 12], [15, 12])], height);
    smooth(moments, height, 0.34);
    for (const { drover, places } of moments) {
      if (places.some((place) => place.shown < 1)) continue;
      const boxes = places.map((place) => box(place, height));
      expect(overlap(boxes[0] ?? [], man(drover, height))).toBe(0);
      // At the farthest zoom step, where they are drawn larger, two noses' breadth may meet in the bend.
      expect(overlap(boxes[0] ?? [], boxes[1] ?? [])).toBeLessThan(0.05);
      // Off the road by no more than a basket in a bend.
      for (const place of places) expect(Math.min(Math.abs(place.y - 5.5), Math.abs(place.x - 9.5), Math.abs(place.y - 12.5))).toBeLessThan(0.33);
    }
  });

  it("moves along its own nose: no step to a side", () => {
    const moments = walk([...line([2, 5], [9, 5]), ...line([9, 6], [9, 12])], height);
    for (let i = 1; i < moments.length; i++) {
      moments[i]?.places.forEach((place, k) => {
        const before = moments[i - 1]?.places[k];
        if (before === undefined || before.shown < 1) return;
        const [dx, dy] = [place.x - before.x, place.y - before.y];
        const way = Math.hypot(dx, dy);
        if (way < 0.01) return;
        expect((dx * place.faceX + dy * place.faceY) / way, String(i)).toBeGreaterThan(0.83);
      });
    }
  });

  it("stands in file while he stands, apart from him and from each other, on its own side of the road", () => {
    const { drover, places } = walk([...line([2, 5], [9, 5]), ...stand([9, 5], 5)], height).at(-1) ?? { drover: null, places: [] };
    expect(drover?.moving).toBe(false);
    const boxes = places.map((place) => box(place, height));
    if (drover !== null) expect(overlap(boxes[0] ?? [], man(drover, height))).toBe(0);
    expect(overlap(boxes[0] ?? [], boxes[1] ?? [])).toBe(0);
    for (const [n, place] of places.entries()) {
      expect(place.going).toBe(false);
      // The road is the row of y = 5: with their loads they are on it, and the other half stays free to pass.
      for (const [, y] of boxes[n] ?? []) {
        expect(y).toBeLessThan(6);
        expect(y).toBeGreaterThan(5.4);
      }
    }
  });

  it("lets him come past when he turns about, then turns and follows", () => {
    const moments = walk([...line([2, 5], [9, 5]), ...stand([9, 5], 3), ...line([8, 5], [1, 5])], height);
    smooth(moments, height, 0.45);
    let deepest = 0;
    for (const { drover, places } of moments) {
      if (places.some((place) => place.shown < 1)) continue;
      const boxes = places.map((place) => box(place, height));
      for (const one of boxes) deepest = Math.max(deepest, overlap(one, man(drover, height)));
      deepest = Math.max(deepest, overlap(boxes[0] ?? [], boxes[1] ?? []));
    }
    // Two loads side by side fit between the lanes up to a man of 0.74 of a tile, the size from near. Farther out,
    // where people are drawn larger than life, baskets meet by what is missing, and by no more.
    expect(deepest).toBeLessThan(Math.max(0, 2 * DONKEY_REACH.loaded * height - 2 * pack.lane) + 0.02);
    const { drover, places } = moments.at(-1) ?? { drover: { x: 0, y: 0 }, places: [] };
    places.forEach((place, k) => {
      expect(place.x - drover.x).toBeCloseTo(behindOf(k, height), 1);
      expect(place.y).toBeCloseTo(drover.y, 2);
      expect(place.faceX).toBeCloseTo(-1, 2);
    });
  });

  it("does not turn before he has come past", () => {
    const moments = walk([...line([2, 5], [9, 5]), ...stand([9, 5], 2), ...line([8, 5], [1, 5])], height);
    for (const { drover, places } of moments.slice(9 * ticksPerTile * 2)) {
      places.forEach((place) => {
        if (drover.x > place.x + 0.3) expect(place.faceX).toBeCloseTo(1, 1);
      });
    }
  });

  it("stays whole when he turns about twice before it has moved", () => {
    const moments = walk([...line([2, 5], [9, 5]), [8, 5], [9, 5], [10, 5], [11, 5], [12, 5], [13, 5], [14, 5]], height);
    smooth(moments, height, 0.5);
    const { drover, places } = moments.at(-1) ?? { drover: { x: 0, y: 0 }, places: [] };
    places.forEach((place, k) => {
      expect(drover.x - place.x).toBeCloseTo(behindOf(k, height), 1);
      expect(place.faceX).toBeCloseTo(1, 2);
    });
  });

  it("comes in one after the other where he came in", () => {
    const moments = walk(line([0, 5], [9, 5]), height);
    expect(moments[0]?.places.map((place) => place.shown)).toEqual([0, 0]);
    const first = moments.findIndex(({ places }) => (places[0]?.shown ?? 0) > 0);
    const second = moments.findIndex(({ places }) => (places[1]?.shown ?? 0) > 0);
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first);
    for (const { places } of moments) for (const place of places) if (place.shown > 0) expect(place.x).toBeGreaterThanOrEqual(0.3);
  });

  it("walks his way to the end when he is gone, and vanishes there", () => {
    const trail = newTrail();
    walk(line([2, 5], [9, 5]), height, trail);
    const end = trail.x.at(-1) ?? 0;
    const seen: FollowerPlace[][] = [];
    for (let gone = 0; gone < 4; gone += 0.1) {
      trail.beyond = gone;
      seen.push(ask(trail, height, false));
    }
    expect(seen[1]?.every((place) => place.going && place.shown === 1)).toBe(true);
    for (const places of seen) for (const place of places) expect(place.x).toBeLessThanOrEqual(end + 1e-6);
    expect(seen.at(-1)?.map((place) => place.shown)).toEqual([0, 0]);
  });
});

describe("the trail", () => {
  it("does not grow with a long walk", () => {
    const trail = newTrail();
    const loop = [...line([2, 2], [12, 2]), ...line([12, 3], [12, 12]), ...line([11, 12], [2, 12]), ...line([2, 11], [2, 3])];
    walk([...loop, ...loop, ...loop, ...loop], 0.95, trail);
    expect(trail.x.length).toBeLessThan(400);
    expect(trail.y.length).toBe(trail.x.length);
    expect(trailLength(trail)).toBeGreaterThan(3 * behindOf(1, 0.95));
  });

  it("asks nothing twice: the same trail gives the same places", () => {
    const trail = newTrail();
    walk([...line([2, 5], [9, 5]), ...line([8, 5], [6, 5])], 0.8, trail);
    expect(ask(trail, 0.8, true)).toEqual(ask(trail, 0.8, true));
  });
});

describe("after a load", () => {
  /** A map in letters: # road, . ground, anything else is closed. */
  const map = (rows: readonly string[]) => (x: number, y: number): Footing => (rows[y]?.[x] === "#" ? 2 : rows[y]?.[x] === "." ? 1 : 0);
  const height = 0.8;

  const reloaded = (rows: readonly string[], tile: Tile, step: Tile, share: number): { drover: Drawn; places: FollowerPlace[] } => {
    const way = guessWay(tile[0], tile[1], step[0], step[1], 5, map(rows));
    expect(way).not.toBeNull();
    const drover: Drawn = { x: 0, y: 0, faceX: 0, faceY: 1, moving: false };
    const trail = newTrail();
    const before = way?.at(-2) ?? tile;
    const facing: Tile = step[0] === 0 && step[1] === 0 ? [tile[0] - before[0], tile[1] - before[1]] : step;
    const state = newWay();
    drawWalker(state, 1, tile[0] + 0.5, tile[1] + 0.5, facing[0], facing[1], share, 0, ticksPerTile, corner, pack.lane, true, drover);
    layWay(trail, way ?? [], step[0], step[1], pack.lane, drover.x, drover.y);
    return { drover, places: ask(trail, height, step[0] !== 0 || step[1] !== 0) };
  };

  it("finds the road behind him while he walks, and the file is whole at once", () => {
    const { drover, places } = reloaded(["........", "########", "........"], [5, 1], [1, 0], 0.7);
    places.forEach((place, k) => {
      expect(place.shown).toBe(1);
      expect(drover.x - place.x).toBeCloseTo(behindOf(k, height), 2);
      expect(place.y).toBeCloseTo(drover.y, 3);
    });
  });

  it("goes round the corner the road has", () => {
    const way = guessWay(3, 1, 1, 0, 5, map(["..#.....", "..####..", "..#.....", "..#.....", "..#....."]));
    expect(way?.at(-1)).toEqual([3, 1]);
    expect(way?.at(-2)).toEqual([2, 1]);
    expect(way?.slice(0, 3)).toEqual([[2, 4], [2, 3], [2, 2]]);
  });

  it("stands beside a store at a road's end without anybody in the store or in each other", () => {
    const rows = ["xxxxx...", "xxxxx...", "...####.", "...#....", "...#....", "...#...."];
    const { drover, places } = reloaded(rows, [4, 2], [0, 0], 0.7);
    const boxes = places.map((place) => box(place, height));
    expect(overlap(boxes[0] ?? [], boxes[1] ?? [])).toBe(0);
    expect(overlap(boxes[0] ?? [], man(drover, height))).toBe(0);
    for (const place of places) {
      expect(place.shown).toBe(1);
      expect(map(rows)(Math.floor(place.x), Math.floor(place.y)), `${String(place.x)} ${String(place.y)}`).toBe(2);
    }
  });

  it("comes from where people come into the map, not from the longer road on the other side", () => {
    const rows = ["x.......", "########", "x......."];
    const width = 8;
    const at = (x: number, y: number): number => y * width + x;
    // He stands at 2: the guess alone would put him with his back to either side of the road.
    expect(wayFrom(at(7, 1), at(2, 1), width, 3, 4, 3, map(rows))).toEqual([[5, 1], [4, 1], [3, 1], [2, 1]]);
    expect(wayFrom(at(0, 1), at(2, 1), width, 3, 4, 3, map(rows))).toEqual([[0, 1], [1, 1], [2, 1]]);
    // Over open ground only where no road is nearly as short.
    expect(wayFrom(at(7, 0), at(5, 1), width, 3, 6, 3, map(rows))).toEqual([[7, 0], [7, 1], [6, 1], [5, 1]]);
    expect(wayFrom(-1, at(2, 1), width, 3, 4, 3, map(rows))).toBeNull();
    expect(wayFrom(at(1, 0), at(2, 2), width, 3, 4, 3, map(["x.......", "xxxxxxxx", "x......."]))).toBeNull();
  });

  it("knows no way where there is none", () => {
    expect(guessWay(1, 1, 0, 0, 5, map(["xxx", "x#x", "xxx"]))).toBeNull();
  });

  it("begins anew when a trail is cleared", () => {
    const trail = newTrail();
    walk([...line([2, 5], [6, 5]), ...line([5, 5], [2, 5])], height, trail);
    clearTrail(trail);
    expect(trail).toEqual(newTrail());
  });
});
