// Buildings stand on one level; a road climbs one level at a time. The rule is for new
// placements: what a save already holds stays as it is.
//
// The terraces, 12 x 9. Rows 0..5 are land in three terraces: columns 0..3 at height 2,
// columns 4..7 at height 3 (one level up) and columns 8..11 at height 5 (two levels up, a
// bank). Rows 6 and 7 are floodplain in two bands (columns 0..5 at height 1, 6..11 at
// height 2), row 8 is the river.
import { describe, expect, it } from "vitest";
import type { MapDoc, MissionDef } from "@rc/content";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Sim } from "../../packages/sim-core/src/index";
import { buildingAt, countRoads, placeBuilding, placeLots, placePlot, placeRoad, roadAt } from "./dsl";
import { buildingKind, content, strictMission } from "./town";

const WIDTH = 12;
const HEIGHT = 9;
const FUNDS = 1500;

function terraces(): MapDoc {
  const terrain = new Uint8Array(WIDTH * HEIGHT);
  const height = new Uint8Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const t = y * WIDTH + x;
      if (y < 6) { terrain[t] = 0; height[t] = x < 4 ? 2 : x < 8 ? 3 : 5; }
      else if (y < 8) { terrain[t] = 1; height[t] = x < 6 ? 1 : 2; }
      else { terrain[t] = 2; height[t] = 0; }
    }
  }
  return { id: "terraces", width: WIDTH, height: HEIGHT, terrainIds: ["land", "floodplain", "river"], layers: { terrain, height } };
}

function city(mission: MissionDef = strictMission(FUNDS)): Sim {
  return createSim(content, terraces(), mission, 5);
}

/** Applies orders at once and returns what was refused: reason and tile. */
function order(sim: Sim, ...commands: Parameters<Sim["enqueue"]>[0][]): [string, number, number][] {
  for (const command of commands) sim.enqueue(command);
  return sim.applyCommands().rejected.map((r) => [r.reason, r.x, r.y]);
}

const LOT = buildingKind("house_lot");
const DIRT = content.roads.find((road) => road.id === "road_dirt");

describe("a building needs a level footprint", () => {
  it("the data holds the road's number: one level between neighbouring road tiles", () => {
    expect(content.roads.map((road) => [road.id, road.maxStep])).toEqual([["road_dirt", 1], ["road_paved", 1]]);
  });

  it("a house lot across a step is refused with the reason and costs nothing; one tile away on level ground it stands", () => {
    const sim = city();
    expect(order(sim, placeRoad("road_dirt", [0, 3], [3, 3]))).toEqual([]);
    const funds = sim.view.funds;
    const hash = sim.hash();
    // Columns 3 and 4 lie on two terraces.
    expect(sim.view.canPlaceBuilding("house_lot", 3, 1)).toBe("reject.building.uneven");
    expect(sim.view.canPlaceLots("house_lot", 3, 1, 4, 2)).toMatchObject({ reason: "reject.building.uneven", x: 4, y: 1, cost: 0 });
    expect(order(sim, placeBuilding("house_lot", 3, 1))).toEqual([["reject.building.uneven", 4, 1]]);
    expect(order(sim, placeLots("house_lot", 3, 1, 4, 2))).toEqual([["reject.building.uneven", 4, 1]]);
    expect([sim.view.funds, sim.view.buildings.count, sim.hash()]).toEqual([funds, 0, hash]);
    // The same lot one tile to the west lies on one terrace.
    expect(sim.view.canPlaceBuilding("house_lot", 2, 1)).toBeNull();
    expect(order(sim, placeBuilding("house_lot", 2, 1))).toEqual([]);
    expect(buildingAt(sim.view, content, 3, 2)).toBe("house_lot");
    expect(sim.view.funds).toBe(funds - LOT.cost);
  });

  it("holds for every kind and in a city that is not held to a purse", () => {
    const sim = city({ id: "terraces-sandbox" });
    expect(order(sim, placeRoad("road_dirt", [0, 3], [7, 3]))).toEqual([]);
    // A granary (2 x 3) over the step between the first two terraces, and beside it.
    expect(order(sim, placeBuilding("granary", 3, 0))).toEqual([["reject.building.uneven", 4, 0]]);
    expect(order(sim, placeBuilding("granary", 4, 0))).toEqual([]);
    // A one-tile building has nothing to straddle: it stands on either side of a step.
    expect(order(sim, placeBuilding("watch_post", 3, 4), placeBuilding("watch_post", 7, 4))).toEqual([]);
    // The two-level bank: no lot across it either.
    expect(order(sim, placeBuilding("house_lot", 7, 1))).toEqual([["reject.building.uneven", 8, 1]]);
  });

  it("a rectangle of lots leaves out the lots that would straddle a step and places the rest", () => {
    const sim = city();
    expect(order(sim, placeRoad("road_dirt", [0, 3], [7, 3]))).toEqual([]);
    const funds = sim.view.funds;
    // Lots at columns 1..2, 3..4 and 5..6: the middle one lies on two terraces.
    expect(sim.view.canPlaceLots("house_lot", 1, 1, 6, 2)).toMatchObject({ reason: null, cost: 2 * LOT.cost });
    expect(order(sim, placeLots("house_lot", 1, 1, 6, 2))).toEqual([]);
    expect([1, 3, 4, 5].map((x) => buildingAt(sim.view, content, x, 1))).toEqual(["house_lot", null, null, "house_lot"]);
    expect(sim.view.buildings.count).toBe(2);
    expect(sim.view.funds).toBe(funds - 2 * LOT.cost);
  });

  it("a flood plot lies in one band of the plain", () => {
    const sim = city();
    expect(order(sim, placeRoad("road_dirt", [0, 5], [7, 5]))).toEqual([]);
    const funds = sim.view.funds;
    expect(sim.view.canPlacePlot("flood_plot", 4, 6, 7, 7)).toMatchObject({ reason: "reject.building.uneven", x: 6, y: 6 });
    expect(order(sim, placePlot("flood_plot", 4, 6, 7, 7))).toEqual([["reject.building.uneven", 6, 6]]);
    expect(sim.view.funds).toBe(funds);
    expect(sim.view.canPlacePlot("flood_plot", 2, 6, 5, 7).reason).toBeNull();
    expect(order(sim, placePlot("flood_plot", 2, 6, 5, 7), placePlot("flood_plot", 6, 6, 7, 7))).toEqual([]);
    expect(sim.view.buildings.count).toBe(2);
  });
});

describe("a road climbs one level at a time", () => {
  it("a road across a one-level step is laid, and the view says where it changes level", () => {
    const sim = city();
    expect(sim.view.canPlaceRoad("road_dirt", [2, 3, 3, 3, 4, 3, 5, 3]).reason).toBeNull();
    expect(order(sim, placeRoad("road_dirt", [0, 3], [7, 3]))).toEqual([]);
    expect(countRoads(sim.view)).toBe(8);
    expect(sim.view.funds).toBe(FUNDS - 8 * (DIRT?.cost ?? 0));
    // The step lies between columns 3 and 4: up to the east, down to the west.
    expect(sim.view.roadStep(3, 3)).toEqual({ north: 0, east: 1, south: 0, west: 0 });
    expect(sim.view.roadStep(4, 3)).toEqual({ north: 0, east: 0, south: 0, west: -1 });
    expect(sim.view.roadStep(1, 3)).toEqual({ north: 0, east: 0, south: 0, west: 0 });
    // No road on the tile, or no road beside it: nothing to draw. The ground itself is `grid.layers.height`.
    expect(sim.view.roadStep(3, 2)).toEqual({ north: 0, east: 0, south: 0, west: 0 });
    expect(sim.view.roadStep(-1, 3)).toEqual({ north: 0, east: 0, south: 0, west: 0 });
    expect(sim.view.roadStep(7, 3)).toEqual({ north: 0, east: 0, south: 0, west: 0 });
    // A side street down to the plain, one level per tile: land 2, plain 1.
    expect(order(sim, placeRoad("road_dirt", [2, 3], [2, 7]))).toEqual([]);
    expect(sim.view.roadStep(2, 5)).toEqual({ north: 0, east: 0, south: -1, west: 0 });
    expect(sim.view.route(7, 3, 2, 7).reason).toBeNull();
  });

  it("a road across a two-level step is refused, with the tile, and costs nothing", () => {
    const sim = city();
    const hash = sim.hash();
    expect(sim.view.canPlaceRoad("road_dirt", [6, 3, 7, 3, 8, 3, 9, 3])).toMatchObject({ reason: "reject.road.tooSteep", x: 7, y: 3, cost: 0 });
    expect(order(sim, placeRoad("road_dirt", [0, 3], [11, 3]))).toEqual([["reject.road.tooSteep", 7, 3]]);
    expect([countRoads(sim.view), sim.view.funds, sim.hash()]).toEqual([0, FUNDS, hash]);
    // Up to the foot of the bank it is laid; the next tile, on top of it, is refused.
    expect(order(sim, placeRoad("road_dirt", [0, 3], [7, 3]))).toEqual([]);
    expect(order(sim, placeRoad("road_dirt", [7, 3], [8, 3]))).toEqual([["reject.road.tooSteep", 8, 3]]);
    expect(roadAt(sim.view, content, 8, 3)).toBeNull();
  });

  it("two roads never meet across a bank, whichever is laid first and however the path runs", () => {
    const sim = city({ id: "terraces-sandbox" });
    // A road along the top of the bank, well away from any other road.
    expect(order(sim, placeRoad("road_dirt", [9, 0], [9, 5]))).toEqual([]);
    expect(order(sim, placeRoad("road_dirt", [8, 1], [9, 1]))).toEqual([]);
    // A road at the foot of the bank would touch the tile (8, 1) two levels above it.
    expect(order(sim, placeRoad("road_dirt", [7, 0], [7, 5]))).toEqual([["reject.road.tooSteep", 7, 1]]);
    expect(order(sim, placeRoad("road_dirt", [7, 2], [7, 5]))).toEqual([]);
    // A path that doubles back beside itself across the bank: its own tiles are judged as neighbours too.
    const other = city({ id: "terraces-sandbox" });
    expect(order(other, placeRoad("road_dirt", [7, 1], [7, 0], [8, 0]))).toEqual([["reject.road.tooSteep", 7, 0]]);
    expect(order(other, placeRoad("road_dirt", [6, 1], [6, 0], [7, 0], [7, 1]))).toEqual([]);
  });
});

describe("what a save already holds", () => {
  it("a town with a house and a road on a step keeps loading and stepping, and its road can be resurfaced", () => {
    const sim = city({ id: "terraces-sandbox" });
    expect(order(sim, placeRoad("road_dirt", [0, 3], [7, 3]), placeLots("house_lot", 0, 1, 1, 2), placeBuilding("watch_post", 5, 4))).toEqual([]);
    for (let i = 0; i < 400; i++) sim.step();
    // The same town as an older build could have left it: the lot stands across a step in
    // the ground, and the street runs on up the two-level bank.
    const doc = sim.serialize();
    const height = Uint8Array.from(doc.grid.layers["height"] as ArrayLike<number>);
    height[1 * WIDTH + 1] = 4;
    height[2 * WIDTH + 1] = 4;
    const road = Uint8Array.from(doc.grid.layers["road"] as ArrayLike<number>);
    for (let x = 8; x < WIDTH; x++) road[3 * WIDTH + x] = road[3 * WIDTH + 7] as number;
    const older = loadSim(content, { ...doc, grid: { ...doc.grid, layers: { ...doc.grid.layers, height, road } } });
    expect(older.debugCheck()).toEqual([]);
    expect(buildingAt(older.view, content, 1, 1)).toBe("house_lot");
    expect(older.view.roadStep(7, 3)).toEqual({ north: 0, east: 2, south: 0, west: 0 });
    for (let i = 0; i < 1000; i++) {
      expect(older.step().rejected).toEqual([]);
      if (i % 100 === 0) expect(older.debugCheck()).toEqual([]);
    }
    expect(loadSim(content, older.serialize()).hash()).toBe(older.hash());
    // Paving the old street changes no ground: it is not judged again.
    expect(order(older, placeRoad("road_paved", [0, 3], [11, 3]))).toEqual([]);
    expect(roadAt(older.view, content, 8, 3)).toBe("road_paved");
    // A new tile beside it is judged: from the top of the bank (5) down to the terrace (3).
    expect(order(older, placeRoad("road_dirt", [7, 2], [7, 2]))).toEqual([]);
    expect(order(older, placeRoad("road_dirt", [8, 2], [8, 2]))).toEqual([["reject.road.tooSteep", 8, 2]]);
  });
});
