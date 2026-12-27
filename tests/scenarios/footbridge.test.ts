// The footbridge (FR-ROAD-05; decision D_footbridge): a straight run of water from bank to bank, walked on like a road, with boats below.
import { describe, expect, it } from "vitest";
import { withFootbridge } from "../../packages/content/src/bridgeSet";
import { compileContent, loadContentFor } from "../../packages/content/src/index";
import { rawMission2Content } from "../../packages/content/src/mission2";
import { createSim } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, mapFromRows, placeBuilding, placeRoad } from "./dsl";
import { TICKS_PER_DAY, townOf } from "./town";
import type { Town } from "./town";

const db = compileContent(withFootbridge(rawMission2Content));
/** A river four tiles wide in the upper rows, five in the lower ones; two rock banks at the bottom. */
const ROWS = [...Array.from({ length: 8 }, () => "............~~~~............"), ...Array.from({ length: 4 }, () => "............~~~~~..........."), "...........#~~~~............"];
const town = (): Town => townOf(createSim(db, mapFromRows("bridges", ROWS), { ...SANDBOX_MISSION } as Parameters<typeof createSim>[2], 7), db);
const bridge = (y: number, x0 = 11, x1 = 16) => placeRoad("road_footbridge", [x0, y], [x1, y]);
const roadsOn = (place: Town, y: number): number[] => Array.from({ length: 28 }, (_, x) => place.view.grid.layers.road[y * 28 + x] ?? 0);

describe("laying it", () => {
  it("spans four tiles of water and no more, and costs for the water alone", () => {
    const place = town();
    expect(place.view.canPlaceRoad("road_footbridge", [11, 2, 12, 2, 13, 2, 14, 2, 15, 2, 16, 2])).toMatchObject({ reason: null, count: 4, cost: 160 });
    expect(place.order(bridge(2))).toEqual([]);
    expect(roadsOn(place, 2).flatMap((value, x) => (value === 0 ? [] : [x]))).toEqual([12, 13, 14, 15]);
    expect(place.order(bridge(2))).toEqual(["reject.road.nothingToDo"]);
    expect(place.order(bridge(9, 11, 17))).toEqual(["reject.bridge.tooWide"]);
  });

  it("is refused with its reason: a bend, an end on water, a bank that takes no road, no water, and any other road over water", () => {
    const place = town();
    expect(place.order(placeRoad("road_footbridge", [11, 2], [13, 2], [13, 5]))).toEqual(["reject.bridge.notStraight"]);
    expect(place.order(bridge(2, 11, 14))).toEqual(["reject.bridge.noBanks"]);
    expect(place.order(bridge(12))).toEqual(["reject.bridge.noBanks"]);
    expect(place.order(bridge(2, 3, 6))).toEqual(["reject.bridge.noWater"]);
    expect(place.order(placeRoad("road_dirt", [11, 2], [16, 2]))).toEqual(["reject.road.terrain"]);
    expect(place.order(placeBuilding("well", 16, 4))).toEqual([]);
    expect(place.order(bridge(4))).toEqual(["reject.bridge.noBanks"]);
    expect(place.sim.debugCheck()).toEqual([]);
  });

  it("can be taken back at once, and cleared like a road", () => {
    const place = town();
    place.order(bridge(2));
    expect(place.order({ kind: "undoLastPlacement" })).toEqual([]);
    expect(roadsOn(place, 2).some((value) => value !== 0)).toBe(false);
    place.order(bridge(2));
    expect(place.order({ kind: "demolishArea", x0: 12, y0: 2, x1: 15, y1: 2 })).toEqual([]);
    expect(roadsOn(place, 2).some((value) => value !== 0)).toBe(false);
  });
});

describe("walking on it", () => {
  it("joins the roads of both banks into one, and the two banks into one piece of ground", () => {
    const place = town();
    place.order(placeRoad("road_dirt", [4, 2], [11, 2]), placeRoad("road_dirt", [16, 2], [22, 2]));
    const { width, layers } = place.view.grid;
    expect(layers.region[2 * width + 4]).not.toBe(layers.region[2 * width + 22]);
    place.order(bridge(2));
    expect(layers.region[2 * width + 4]).toBe(layers.region[2 * width + 22]);
    expect(place.view.roadStep(11, 2)).toEqual({ north: 0, east: 0, south: 0, west: 0 });
    const again = place.fork();
    expect(again.sim.hash()).toBe(place.sim.hash());
    expect(again.view.grid.layers.road[2 * width + 13]).toBe(db.roads.findIndex(({ id }) => id === "road_footbridge") + 1);
  });

  it("a walker whose bridge is cleared away goes home or on, and nothing is left wrong", () => {
    const place = town();
    place.order(placeRoad("road_dirt", [4, 2], [11, 2]), placeRoad("road_dirt", [16, 2], [22, 2]), bridge(2), placeBuilding("watch_post", 9, 3));
    const { walkers, grid } = place.view;
    const onIt = (): boolean => Array.from({ length: walkers.slots }, (_, w) => walkers.alive[w] === 1 && Math.abs(((walkers.toTile[w] ?? 0) % grid.width) - 13.5) < 1).includes(true);
    for (let i = 0; i < 60 * TICKS_PER_DAY && !onIt(); i++) place.run(place.view.tick + 1);
    expect(onIt()).toBe(true);
    expect(place.order({ kind: "demolishArea", x0: 12, y0: 2, x1: 15, y1: 2 })).toEqual([]);
    place.run(place.view.tick + 5 * TICKS_PER_DAY);
    expect(onIt()).toBe(false);
    expect(place.sim.debugCheck()).toEqual([]);
  });
});

it("Dalmuth is the first mission with it", async () => {
  const [third, fourth] = await Promise.all([loadContentFor("m03_keepers_hill"), loadContentFor("m04_road_keepers_port")]);
  expect(third.roads.some((road) => road.bridge !== null)).toBe(false);
  const at = fourth.roads.findIndex((road) => road.bridge !== null);
  expect([fourth.roads[at]?.cost, fourth.roads[at]?.bridge?.maxSpan, fourth.missions[0]?.allowedRoads.includes(at)]).toEqual([40, 4, true]);
});
