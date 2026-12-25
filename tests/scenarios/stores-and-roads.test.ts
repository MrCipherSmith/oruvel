// What a first-time player found (docs/playtest/browser-round-3/first-time-player.md, D-1 and
// D-2; decision D_round_3_first_player), as rules and answers of the core:
//
//   - a stall and a plot that a store cannot serve name ONE cause, and the store at fault: a
//     road that breaks off one tile short, a way that is too long (with its length and the
//     limit), a store without a road; "there is no food" only when no store holds any;
//   - the break in the road is a place: the first tile that is missing;
//   - a building between two roads that do not meet serves both of them (it used the first
//     road tile it touched and said that no road led there).
import { describe, expect, it } from "vitest";
import { createSim } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, demolishArea, mapFromRows, placeBuilding, placePlot, placeRoad, slotAt } from "./dsl";
import { TICKS_PER_DAY, content, foundTown, goodIndex, sandboxMission, townOf, townSlot, TOWN, valley, withFertility, TICKS_PER_YEAR } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const LIMIT = content.walkers.cartSearchLimit;
const fill = (x: number, y: number): Command => ({ kind: "devFillStorage", x, y, good: "barley" });
const land = (width: number, height = 14): Town => townOf(createSim(content, mapFromRows("land", new Array<string>(height).fill(".".repeat(width))), SANDBOX_MISSION, 1));
const days = (town: Town, count: number): void => town.run(town.view.tick + count * TICKS_PER_DAY);

describe("D-1: a stall that a full granary cannot serve says why, and where", () => {
  const STREET = 7;
  /** One street with a granary full of barley at its west end and a stall at x; tiles of `without` have no road. */
  const street = (width: number, stallX: number, without: readonly number[] = []): { town: Town; stall: number; granary: number } => {
    const town = land(width);
    const pieces: Command[] = [];
    let from = 0;
    for (const cut of [...without, width]) {
      if (cut > from) pieces.push(placeRoad("road_dirt", [from, STREET], [cut - 1, STREET]));
      from = cut + 1;
    }
    expect(town.order(...pieces, placeBuilding("granary", 0, STREET + 1), placeBuilding("food_stall", stallX, STREET + 1), fill(0, STREET + 1))).toEqual([]);
    return { town, stall: slotAt(town.view, stallX, STREET + 1), granary: slotAt(town.view, 0, STREET + 1) };
  };

  it("joined and near: it sells, and nothing blocks it", () => {
    const { town, stall } = street(40, 37);
    days(town, 20);
    expect(town.view.buildings.stock(stall, BARLEY)).toBeGreaterThan(0);
    expect(town.view.buildings.supplyBlock(stall)).toBeNull();
    expect(town.view.buildings.report(stall)).toBeNull();
  });

  it("one tile short: 'the roads do not meet', and the missing tile; laid, the stall fills", () => {
    const { town, stall, granary } = street(40, 37, [20]);
    const { buildings } = town.view;
    days(town, 6);
    expect(buildings.report(stall)).toBe("report.store.nothing");
    expect(buildings.supplyBlock(stall)).toEqual({ reason: "report.supply.apart", store: buildings.idAt(granary) });
    expect(buildings.roadGap(stall, granary)).toEqual({ x: 20, y: STREET, tiles: 1, building: -1 });
    expect(town.order(placeRoad("road_dirt", [20, STREET], [20, STREET]))).toEqual([]);
    // The word is taken back at once, and the buyer goes on the next day.
    expect(buildings.report(stall)).toBeNull();
    expect(buildings.roadGap(stall, granary)).toBeNull();
    days(town, 20);
    expect(buildings.stock(stall, BARLEY)).toBeGreaterThan(0);
  });

  it("joined and beyond the limit: 'too far', with the way and the limit in numbers", () => {
    const { town, stall, granary } = street(LIMIT + 30, LIMIT + 20);
    days(town, 6);
    const { buildings } = town.view;
    const block = buildings.supplyBlock(stall);
    expect(block).toMatchObject({ reason: "report.supply.far", store: buildings.idAt(granary), limit: LIMIT });
    // From the stall's own road tile to the east end of the granary's front.
    expect(block?.steps).toBe(LIMIT + 20 - (content.buildings.find((kind) => kind.id === "granary")?.w ?? 0) + 1);
    expect(buildings.report(stall)).toBe("report.store.nothing");
  });

  it("no food anywhere is still 'no food anywhere'; a granary off the road is named as that", () => {
    const { town, stall } = street(40, 37);
    const other = land(40);
    expect(other.order(placeRoad("road_dirt", [0, STREET], [39, STREET]), placeBuilding("granary", 0, STREET + 2), placeBuilding("food_stall", 37, STREET + 1), fill(0, STREET + 2))).toEqual([]);
    days(other, 6);
    const off = slotAt(other.view, 37, STREET + 1);
    expect(other.view.buildings.supplyBlock(off)).toEqual({ reason: "report.supply.storeNoRoad", store: other.view.buildings.idAt(slotAt(other.view, 0, STREET + 2)) });
    expect(town.order(demolishArea(0, STREET + 1, 0, STREET + 1))).toEqual([]);
    expect(town.view.buildings.supplyBlock(stall)).toEqual({ reason: "report.supply.noStore", store: -1 });
    // Any other building has no such answer.
    expect(town.view.buildings.supplyBlock(slotAt(town.view, 37, STREET + 1))).not.toBeNull();
    expect(other.view.buildings.supplyBlock(slotAt(other.view, 0, STREET + 2))).toBeNull();
  });

  it("a well dug on the line of the street is named, and moving it joins the town", () => {
    const town = land(40, 20);
    const at = 20;
    // A wall of stalls makes the way round long, as the houses did in the player's town.
    const wall = [1, 2, 3, 4].flatMap((step) => [placeBuilding("food_stall", at, STREET - step), placeBuilding("food_stall", at, STREET + step)]);
    expect(town.order(
      placeRoad("road_dirt", [0, STREET], [at - 1, STREET]), placeRoad("road_dirt", [at + 1, STREET], [39, STREET]), placeBuilding("well", at, STREET), ...wall,
      placeBuilding("granary", 0, STREET + 1), placeBuilding("food_stall", 37, STREET + 1), fill(0, STREET + 1),
    )).toEqual([]);
    const { buildings } = town.view;
    const [stall, granary, well] = [slotAt(town.view, 37, STREET + 1), slotAt(town.view, 0, STREET + 1), slotAt(town.view, at, STREET)] as const;
    expect(buildings.roadGap(stall, granary)).toEqual({ x: at, y: STREET, tiles: 1, building: buildings.idAt(well) });
    expect(town.order(demolishArea(at, STREET, at, STREET), placeRoad("road_dirt", [at, STREET], [at, STREET]))).toEqual([]);
    expect(buildings.supplyBlock(stall)).toBeNull();
  });

  it("with a short way round the well, the way round is the answer", () => {
    const town = land(40, 20);
    expect(town.order(
      placeRoad("road_dirt", [0, STREET], [19, STREET]), placeRoad("road_dirt", [21, STREET], [39, STREET]), placeBuilding("well", 20, STREET),
      placeBuilding("granary", 0, STREET + 1), placeBuilding("food_stall", 37, STREET + 1), fill(0, STREET + 1),
    )).toEqual([]);
    expect(town.view.buildings.roadGap(slotAt(town.view, 37, STREET + 1), slotAt(town.view, 0, STREET + 1))).toMatchObject({ tiles: 3, building: -1 });
  });

  it("between two streets with nothing but homes across the whole land there is no way to name", () => {
    const town = land(30, 6);
    const homes = [0, 2, 4].map((y) => placeBuilding("house_lot", 15, y));
    expect(town.order(placeRoad("road_dirt", [0, 3], [14, 3]), placeRoad("road_dirt", [17, 3], [29, 3]), ...homes, placeBuilding("granary", 0, 0), placeBuilding("food_stall", 28, 4), fill(0, 0))).toEqual([]);
    const { buildings } = town.view;
    const stall = slotAt(town.view, 28, 4);
    expect(buildings.supplyBlock(stall)).toMatchObject({ reason: "report.supply.apart" });
    expect(buildings.roadGap(stall, slotAt(town.view, 0, 0))).toBeNull();
  });
});

describe("a building between two roads that do not meet serves both", () => {
  it("a stall with a dead end on its north side still gets its barley from the street on its south side", () => {
    const town = land(40);
    expect(town.order(
      placeRoad("road_dirt", [0, 10], [39, 10]), placeBuilding("granary", 0, 11), placeBuilding("food_stall", 20, 9), placeRoad("road_dirt", [20, 8], [24, 8]), fill(0, 11),
    )).toEqual([]);
    const stall = slotAt(town.view, 20, 9);
    days(town, 20);
    expect(town.view.buildings.stock(stall, BARLEY)).toBeGreaterThan(0);
    expect(town.view.buildings.supplyBlock(stall)).toBeNull();
  });

  it("a granary with a street on each side takes a crop from the one and feeds a stall on the other, and nothing is lost", () => {
    const map = withFertility(valley(24, 8, 16), 200);
    const town = townOf(createSim(content, map, sandboxMission("meagre"), 3));
    // The granary's north street leads nowhere near the plot; the plot's road runs along its south side.
    expect(town.order(
      placeBuilding("granary", 10, 6), placeRoad("road_dirt", [0, 5], [14, 5]), placeBuilding("food_stall", 0, 4),
      placeRoad("road_dirt", [10, 9], [23, 9]), placePlot("flood_plot", 25, 7, 28, 10),
    )).toEqual([]);
    const { buildings } = town.view;
    const [granary, stall, plot] = [slotAt(town.view, 10, 6), slotAt(town.view, 0, 4), slotAt(town.view, 25, 7)] as const;
    expect(buildings.h[granary]).toBe(3);
    town.run(TICKS_PER_YEAR);
    expect(buildings.stock(granary, BARLEY) + buildings.stock(stall, BARLEY)).toBeGreaterThan(20);
    expect(buildings.stock(stall, BARLEY)).toBeGreaterThan(0);
    expect(buildings.stock(plot, BARLEY)).toBe(0);
  });
});

describe("D-2: a crop that stays on its plot names the one cause that holds", () => {
  it("a road that breaks off: apart, with the gap; a way beyond the limit: far, in numbers", () => {
    const town = foundTown(sandboxMission("fair"));
    const { buildings } = town.view;
    const plot = townSlot(town, TOWN.plot);
    const granary = townSlot(town, TOWN.granary);
    town.sim.enqueue(demolishArea(18, TOWN.street, 18, TOWN.street));
    let seen = false;
    for (let day = 0; day < 340 && !seen; day++) {
      days(town, 1);
      seen = buildings.report(plot) === "report.cart.nowhere";
    }
    expect(seen).toBe(true);
    expect(buildings.cartBlock(plot)).toEqual({ reason: "report.cart.apart", store: buildings.idAt(granary) });
    expect(buildings.roadGap(plot, granary)).toEqual({ x: 18, y: TOWN.street, tiles: 1, building: -1 });

    // The same plot, with a granary at the end of a road longer than a carter goes.
    const long = townOf(createSim(content, withFertility(valley(LIMIT + 20, 6, 14), 200), sandboxMission("meagre"), 5));
    expect(long.order(placeRoad("road_dirt", [0, 7], [LIMIT + 19, 7]), placeBuilding("granary", 0, 8), placePlot("flood_plot", LIMIT + 20, 6, LIMIT + 23, 9))).toEqual([]);
    const field = slotAt(long.view, LIMIT + 20, 6);
    let stuck = false;
    for (let day = 0; day < 340 && !stuck; day++) {
      days(long, 1);
      stuck = long.view.buildings.report(field) === "report.cart.nowhere";
    }
    expect(stuck).toBe(true);
    const block = long.view.buildings.cartBlock(field);
    expect(block).toMatchObject({ reason: "report.cart.far", limit: LIMIT });
    expect(block?.steps ?? 0).toBeGreaterThan(LIMIT);
  });
});
