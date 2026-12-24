// D_families_take_the_road: a family's way in or out, over open ground to a road and by road
// from there (routing/familyroute.ts).
import { loadBaseContent } from "@rc/content";
import type { MapDoc } from "@rc/content";
import { describe, expect, it } from "vitest";
import { addBuilding } from "../entities/buildings";
import { idOfSlot } from "../entities/stores";
import { buildRegions } from "../grid/regions";
import { newCity } from "../kernel/context";
import type { SimContext } from "../kernel/state";
import { routeForFamily } from "./familyroute";
import { ROUTE_FLOODED, ROUTE_FOUND, ROUTE_NONE, createRouteOut } from "./route";

const content = loadBaseContent();
const WEIGHT = content.walkers.openGroundWeight;

/** A town drawn in letters: `.` land, `~` river, `#` road, `=` road under water, `,` land under water, `W` a well. */
function town(...rows: readonly string[]): SimContext {
  const width = rows[0]?.length ?? 0;
  const terrain = new Uint8Array(width * rows.length);
  const height = new Uint8Array(width * rows.length).fill(2);
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    if (letter === "~") { terrain[y * width + x] = 1; height[y * width + x] = 0; }
  }));
  const map: MapDoc = { id: "families", width, height: rows.length, terrainIds: ["land", "river"], layers: { terrain, height } };
  const ctx = newCity(content, map, { id: "families" }, 1);
  const { layers } = ctx.state.grid;
  const well = content.buildings.findIndex((kind) => kind.id === "well");
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    const t = y * width + x;
    if (letter === "#" || letter === "=") layers.road[t] = 1;
    if (letter === "=" || letter === ",") layers.flood[t] = 1;
    if (letter === "W") layers.occupant[t] = idOfSlot(ctx.state.buildings, addBuilding(ctx.state.buildings, well, x, y));
  }));
  ctx.derived.regionCount = buildRegions(ctx.state.grid, ctx.derived.walkable, layers.region, ctx.derived.stack);
  return ctx;
}

type Spot = readonly [x: number, y: number];

function walk(ctx: SimContext, from: Spot, to: Spot, weight = WEIGHT): { status: number; way: Spot[]; cost: number } {
  const { grid } = ctx.state;
  const out = createRouteOut();
  const tile = ([x, y]: Spot): number => y * grid.width + x;
  const status = routeForFamily(ctx.derived.families, ctx.derived.land, grid, ctx.derived.walkable, tile(from), tile(to), weight, out);
  const way = Array.from(out.tiles.slice(0, out.length), (t): Spot => [t % grid.width, Math.floor(t / grid.width)]);
  // Whatever the way, it is one: from the start, tile by neighbouring tile.
  for (let k = 1; k < way.length; k++) {
    const [ax, ay] = way[k - 1] as Spot;
    const [bx, by] = way[k] as Spot;
    expect(Math.abs(ax - bx) + Math.abs(ay - by)).toBe(1);
  }
  if (status === ROUTE_FOUND) expect(out.cost).toBe(way.length - 1);
  return { status, way, cost: out.cost };
}

const onRoad = (ctx: SimContext, [x, y]: Spot): boolean => ctx.state.grid.layers.road[y * ctx.state.grid.width + x] !== 0;

describe("the way of a family", () => {
  it("goes over open ground to the road that leads to the lot, and by road from there", () => {
    const ctx = town(
      "..........",
      "..........",
      ".#########",
      ".#........",
      ".#........",
    );
    // Straight would be 11 steps, 9 of them over open ground.
    const { way } = walk(ctx, [9, 0], [1, 4]);
    expect(way.slice(0, 3)).toEqual([[9, 0], [9, 1], [9, 2]]);
    expect(way.slice(2).every((spot) => onRoad(ctx, spot))).toBe(true);
    expect(way.at(-1)).toEqual([1, 4]);
  });

  it("back out: by road first, and off it once", () => {
    const ctx = town(
      "..........",
      "..........",
      ".#########",
      ".#........",
      ".#........",
    );
    const { way } = walk(ctx, [1, 4], [9, 0]);
    expect(way[0]).toEqual([1, 4]);
    expect(way.at(-1)).toEqual([9, 0]);
    const left = way.findIndex((spot) => !onRoad(ctx, spot));
    expect(way.slice(0, left).every((spot) => onRoad(ctx, spot))).toBe(true);
    expect(way.slice(left).some((spot) => onRoad(ctx, spot))).toBe(false);
    expect(way).toHaveLength(13);
  });

  it("a road a little longer is better than open ground, one much longer is not", () => {
    const ctx = town(
      "#######",
      "#.....#",
      "#.....#",
      "#.....#",
      "#.....#",
    );
    // From the foot of one arm to the foot of the other the road takes 14 steps. Both ends are on it: by road.
    expect(walk(ctx, [0, 4], [6, 4]).cost).toBe(14);
    // Beside the first arm: one step to it is worth it.
    expect(walk(ctx, [1, 4], [6, 4]).way[1]).toEqual(5 * WEIGHT < WEIGHT + 14 ? [2, 4] : [0, 4]);
    // The weight is what decides.
    expect(walk(ctx, [1, 4], [6, 4], 1).way[1]).toEqual([2, 4]);
    expect(walk(ctx, [1, 4], [6, 4], 9).way[1]).toEqual([0, 4]);
  });

  it("joins the road where open ground and road together are the least, whatever lies nearer", () => {
    const ctx = town(
      "............",
      "............",
      "............",
      "#...........",
      "############",
    );
    // The nearest tile of the road (0, 3) is a detour; straight down is not.
    const { way } = walk(ctx, [3, 1], [11, 4]);
    expect(way.find((spot) => onRoad(ctx, spot))).toEqual([3, 4]);
    // The same question has the same answer.
    expect(walk(ctx, [3, 1], [11, 4]).way).toEqual(way);
  });

  it("walks around the river and buildings, and a piece of road that leads nowhere is walked on like the ground beside it, only better", () => {
    const shut = town(
      "....~~.W..",
      ".##.~~.W..",
      "....~~.W##",
      ".......W..",
    );
    expect(walk(shut, [0, 1], [9, 2])).toEqual({ status: ROUTE_NONE, way: [], cost: -1 });
    const open = town(
      "..........",
      ".##.~~.W..",
      "....~~.W##",
      ".......W..",
    );
    const round = walk(open, [0, 1], [9, 2]);
    expect(round.status).toBe(ROUTE_FOUND);
    const { region, occupant } = open.state.grid.layers;
    for (const [x, y] of round.way) {
      expect(region[y * 10 + x]).not.toBe(0);
      expect(occupant[y * 10 + x]).toBe(-1);
    }
    expect(round.way).toContainEqual([2, 1]);
  });

  it("with the road under water between, it takes the dry piece that leads to the lot", () => {
    const ctx = town(
      ".........",
      ".........",
      "###=#####",
    );
    const { way } = walk(ctx, [0, 1], [8, 2]);
    // It uses the dead piece for what it is, a better ground, and leaves it before the water.
    const joined = way.findIndex(([x, y]) => x >= 4 && y === 2);
    expect(way[joined]).toEqual([4, 2]);
    expect(way.slice(joined)).toHaveLength(5);
    expect(way).not.toContainEqual([3, 2]);
    // A goal under water is no goal.
    expect(walk(ctx, [0, 1], [3, 2]).status).toBe(ROUTE_FLOODED);
  });

  it("where no road is left the way leads over open ground, to the nearest tile of a building at the goal", () => {
    const ctx = town(
      "........",
      "........",
      "........",
      "........",
    );
    expect(walk(ctx, [0, 0], [7, 3]).cost).toBe(10);
    const lot = content.buildings.findIndex((kind) => kind.id === "house_lot");
    const id = idOfSlot(ctx.state.buildings, addBuilding(ctx.state.buildings, lot, 5, 1));
    for (const t of [13, 14, 21, 22]) ctx.state.grid.layers.occupant[t] = id;
    const { way } = walk(ctx, [7, 3], [5, 1]);
    expect(way.at(-1)).toEqual([6, 2]);
    expect(way).toHaveLength(3);
  });

  it("a family the flood has caught wades to the dry ground its way leads over, and never goes back into the water", () => {
    const ctx = town(
      "..,,,,,.~",
      "..,,,,,.~",
      "#########",
    );
    const { status, way } = walk(ctx, [5, 0], [0, 2]);
    expect(status).toBe(ROUTE_FOUND);
    const wet = way.map(([x, y]) => ctx.state.grid.layers.flood[y * 9 + x] !== 0);
    const out = wet.indexOf(false);
    expect(out).toBeGreaterThan(0);
    expect(wet.slice(out).some(Boolean)).toBe(false);
    // From dry ground it does not go in.
    expect(walk(ctx, [7, 0], [0, 2]).way.some(([x, y]) => ctx.state.grid.layers.flood[y * 9 + x] !== 0)).toBe(false);
  });

  it("the same town, large: no more than the tiles of the map are visited", () => {
    const rows = Array.from({ length: 80 }, (_, y) => (y % 8 === 4 ? "#" : ".").repeat(80));
    const ctx = town(...rows);
    const before = ctx.derived.land.stats.settledTiles;
    expect(walk(ctx, [0, 0], [79, 76]).status).toBe(ROUTE_FOUND);
    expect(ctx.derived.land.stats.settledTiles - before).toBeLessThanOrEqual(80 * 80);
  });
});
