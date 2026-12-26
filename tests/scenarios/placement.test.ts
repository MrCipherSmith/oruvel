// M1-14: roads, placement, demolish and undo (PRD 7.1: FR-ROAD-01, 03, 07, 08; FR-ECON-05).
// The acceptance criteria of PRD 7.1 that are about placement are the tests marked "PRD 7.1".
import { describe, expect, it } from "vitest";
import { createSim, roadDragPath, runReplay } from "../../packages/sim-core/src/index";
import type { Command, Sim } from "../../packages/sim-core/src/index";
import {
  SANDBOX_MISSION, countRoads, demolishArea, mapFromRows, openLand, placeBuilding, placeLots, placePlot, placeRoad, scenario, slotAt,
  undoLastPlacement,
} from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_TILE, buildingKind, content, slotsOf, strictMission, valley } from "./town";

const DIRT = content.roads.find((r) => r.id === "road_dirt")?.cost ?? 0;
const LOT = buildingKind("house_lot").cost;
const REFUND_DAYS = content.economy.fullRefundDays;
const REFUND_PERCENT = content.economy.refundPercent;

/** Applies commands at once (as a paused shell does) and returns the reasons of the refused ones. */
function apply(sim: Sim, ...commands: Command[]): string[] {
  for (const command of commands) sim.enqueue(command);
  return sim.applyCommands().rejected.map((r) => r.reason);
}

function pairs(path: readonly number[]): string {
  const out: string[] = [];
  for (let i = 0; i < path.length; i += 2) out.push(`${String(path[i])},${String(path[i + 1])}`);
  return out.join(" ");
}

describe("road drag (FR-ROAD-01)", () => {
  it("is the L between two tiles, longer leg first, and the flip flag bends it at the other corner", () => {
    expect(pairs(roadDragPath(1, 1, 4, 3, false))).toBe("1,1 2,1 3,1 4,1 4,2 4,3");
    expect(pairs(roadDragPath(1, 1, 4, 3, true))).toBe("1,1 1,2 1,3 2,3 3,3 4,3");
    expect(pairs(roadDragPath(4, 3, 3, 0, false))).toBe("4,3 4,2 4,1 4,0 3,0");
    expect(pairs(roadDragPath(2, 2, 2, 2, false))).toBe("2,2");
    // Equal legs: east-west first.
    expect(pairs(roadDragPath(0, 0, 2, 2, false))).toBe("0,0 1,0 2,0 2,1 2,2");
  });

  it("is never longer than the straight count of tiles between the two ends, whichever way it bends", () => {
    for (const [x0, y0, x1, y1] of [[0, 0, 7, 3], [5, 6, 1, 0], [3, 3, 3, 9], [8, 2, 0, 2]] as const) {
      const shortest = (Math.abs(x1 - x0) + Math.abs(y1 - y0) + 1) * 2;
      expect(roadDragPath(x0, y0, x1, y1, false)).toHaveLength(shortest);
      expect(roadDragPath(x0, y0, x1, y1, true)).toHaveLength(shortest);
    }
  });

  it("a drag is accepted as the path of a road command, and a flip can avoid a rock", () => {
    const map = mapFromRows("rock-corner", [
      "......",
      "....#.",
      "......",
      "......",
    ]);
    const sim = createSim(content, map, SANDBOX_MISSION, 1);
    // PRD 7.1: a preview across a rock tile marks that tile and names the reason.
    const blocked = sim.view.canPlaceRoad("road_dirt", roadDragPath(4, 0, 0, 3, true)); // south first: 4,1 is rock
    expect(blocked).toEqual({ reason: "reject.road.terrain", x: 4, y: 1, cost: 0, count: 0 });
    const open = sim.view.canPlaceRoad("road_dirt", roadDragPath(4, 0, 0, 3, false));
    expect(open).toEqual({ reason: null, x: -1, y: -1, cost: 8 * DIRT, count: 8 });
    // The preview sent nothing and changed nothing.
    expect(sim.view.pendingCommands).toBe(0);
    expect(countRoads(sim.view)).toBe(0);
    expect(apply(sim, { kind: "placeRoad", road: "road_dirt", path: roadDragPath(4, 0, 0, 3, false) })).toEqual([]);
    expect(countRoads(sim.view)).toBe(8);
  });
});

describe("placement costs rings (FR-ECON-05, canPlace)", () => {
  it("roads, buildings, plots and lots take their price from data, and the preview names the same price", () => {
    const sim = createSim(content, valley(12, 6, 8), strictMission(1000), 1);
    const view = sim.view;
    expect(view.funds).toBe(1000);
    expect(view.canPlaceRoad("road_dirt", roadDragPath(0, 4, 13, 4, false))).toMatchObject({ reason: null, cost: 14 * DIRT, count: 14 });
    apply(sim, placeRoad("road_dirt", [0, 4], [13, 4]));
    expect(view.funds).toBe(1000 - 14 * DIRT);
    // A tile that is already this road is not paid for twice.
    expect(view.canPlaceRoad("road_dirt", roadDragPath(10, 4, 13, 6, false))).toMatchObject({ reason: null, cost: 2 * DIRT, count: 2 });

    expect(view.placementCost("granary")).toBe(buildingKind("granary").cost);
    apply(sim, placeBuilding("granary", 0, 5));
    expect(view.funds).toBe(1000 - 14 * DIRT - buildingKind("granary").cost);

    const plot = buildingKind("flood_plot").plot;
    expect(view.canPlacePlot("flood_plot", 13, 0, 16, 2)).toEqual({ reason: null, x: -1, y: -1, cost: 12 * (plot?.costPerTile ?? 0), count: 1 });
    expect(view.placementCost("flood_plot", 4, 3)).toBe(12 * (plot?.costPerTile ?? 0));
    const before = view.funds;
    apply(sim, placePlot("flood_plot", 16, 2, 13, 0)); // corners in any order
    expect(view.funds).toBe(before - 12 * (plot?.costPerTile ?? 0));
    const plotSlot = slotAt(view, 14, 1);
    expect([view.buildings.x[plotSlot], view.buildings.y[plotSlot], view.buildings.w[plotSlot], view.buildings.h[plotSlot]]).toEqual([13, 0, 4, 3]);
    expect(view.buildings.count).toBe(2); // one plot is one building

    expect(view.canPlaceLots("house_lot", 2, 2, 7, 3)).toMatchObject({ reason: null, cost: 3 * LOT, count: 3 });
    const beforeLots = view.funds;
    apply(sim, placeLots("house_lot", 2, 2, 7, 3));
    expect(view.funds).toBe(beforeLots - 3 * LOT);
    expect(slotsOf(view, "house_lot")).toHaveLength(3);
  });

  it("an empty purse refuses with a reason; a sandbox purse never does", () => {
    const debt = content.economy.debtLimit;
    // Enough for the road and nothing more: the purse may sink to the debt limit, not below.
    const sim = createSim(content, openLand(12, 6), strictMission(debt + 5 * DIRT + LOT - 1), 1);
    expect(apply(sim, placeRoad("road_dirt", [0, 2], [4, 2]))).toEqual([]);
    expect(sim.view.funds).toBe(debt + LOT - 1);
    expect(sim.view.canPlaceBuilding("house_lot", 0, 0)).toBe("reject.funds.short");
    expect(apply(sim, placeBuilding("house_lot", 0, 0))).toEqual(["reject.funds.short"]);
    expect(sim.view.canPlaceRoad("road_dirt", roadDragPath(5, 2, 9, 2, false)).reason).toBe("reject.funds.short");
    expect(sim.view.buildings.count).toBe(0);

    const sandbox = createSim(content, openLand(12, 6), SANDBOX_MISSION, 1);
    expect(apply(sandbox, placeRoad("road_dirt", [0, 2], [11, 2]), placeBuilding("granary", 0, 3))).toEqual([]);
    expect(sandbox.view.funds).toBe(-(12 * DIRT + buildingKind("granary").cost));
  });

  it("a plot must be drawn on floodplain between its smallest and largest side; lots and plots have their own commands", () => {
    const sim = createSim(content, valley(8, 8, 9), SANDBOX_MISSION, 1);
    apply(sim, placeRoad("road_dirt", [0, 4], [15, 4]));
    const plot = buildingKind("flood_plot").plot;
    expect([plot?.minSide, plot?.maxSide]).toEqual([2, 6]);
    expect(sim.view.canPlacePlot("flood_plot", 8, 0, 8, 3).reason).toBe("reject.plot.size"); // one tile wide
    expect(sim.view.canPlacePlot("flood_plot", 8, 5, 14, 8).reason).toBe("reject.plot.size"); // seven wide
    expect(sim.view.canPlacePlot("flood_plot", 6, 0, 9, 3)).toMatchObject({ reason: "reject.building.terrain", x: 6, y: 0 }); // land
    expect(sim.view.canPlacePlot("house_lot", 8, 0, 9, 1).reason).toBe("reject.building.wrongKind");
    expect(sim.view.canPlaceLots("flood_plot", 8, 0, 9, 1).reason).toBe("reject.building.wrongKind");
    expect(sim.view.canPlacePlot("crystal_field", 8, 0, 9, 1).reason).toBe("reject.content.unknownBuilding");
    expect(apply(sim, placePlot("flood_plot", 8, 0, 8, 3), placeLots("flood_plot", 8, 0, 9, 1))).toEqual(["reject.plot.size", "reject.building.wrongKind"]);
    expect(sim.view.canPlacePlot("flood_plot", 8, 0, 13, 3).reason).toBeNull();
  });
});

describe("road access (FR-ROAD-03)", () => {
  it("PRD 7.1: a lot two tiles from a road is settled, three tiles away it is refused, and a building that needs a touching road shows \"no road\"", () => {
    const run = scenario("road distance")
      .given(openLand(16, 12))
      .at(0,
        placeRoad("road_dirt", [0, 5], [15, 5]),
        placeBuilding("house_lot", 4, 2), // rows 2..3: two tiles from the road in row 5
        placeBuilding("house_lot", 8, 1), // rows 1..2: three tiles
        placeBuilding("granary", 10, 7), // rows 7..9: the road is two tiles away, it needs one that touches
        placeBuilding("granary", 13, 6), // touches the road
      )
      .expectRejected(0, "reject.building.tooFarFromRoad")
      .run(TICKS_PER_DAY * 12);
    const view = run.view;
    expect(run.rejections[0]?.rejection).toMatchObject({ x: 8, y: 1 });
    expect(view.canPlaceBuilding("house_lot", 8, 1)).toBe("reject.building.tooFarFromRoad");
    expect(view.canPlaceLots("house_lot", 0, 0, 15, 1).reason).toBe("reject.building.tooFarFromRoad");
    // The lot at distance two has road access and a family moved in.
    const lot = slotAt(view, 4, 2);
    expect(view.buildings.hasRoadAccess(lot)).toBe(true);
    expect(view.buildings.residents[lot]).toBeGreaterThan(0);
    // The granary without a touching road stands, does not work and says why.
    const far = slotAt(view, 10, 7);
    const near = slotAt(view, 13, 6);
    expect(view.buildings.hasRoadAccess(far)).toBe(false);
    expect(view.buildings.report(far)).toBe("report.noRoad");
    expect(view.buildings.workers(far)).toBe(0);
    expect(view.buildings.hasRoadAccess(near)).toBe(true);
    expect(view.buildings.report(near)).toBeNull();
    expect(view.buildings.workers(near)).toBe(buildingKind("granary").workers);
  });

  it("lots fill a rectangle in a grid; the ones that cannot stand are left out", () => {
    const sim = createSim(content, mapFromRows("lots", [
      "..........",
      "....#.....",
      "..........",
      "..........",
    ]), SANDBOX_MISSION, 1);
    apply(sim, placeRoad("road_dirt", [0, 2], [9, 2]));
    // Five places in the 10 x 2 rectangle; the one over the rock is left out.
    expect(sim.view.canPlaceLots("house_lot", 0, 0, 9, 1)).toMatchObject({ reason: null, count: 4, cost: 4 * LOT });
    expect(apply(sim, placeLots("house_lot", 0, 0, 9, 1))).toEqual([]);
    expect(slotsOf(sim.view, "house_lot").map((slot) => sim.view.buildings.x[slot])).toEqual([0, 2, 6, 8]);
    // Nothing left to place there.
    expect(apply(sim, placeLots("house_lot", 0, 0, 9, 1))).toEqual(["reject.building.occupied"]);
  });
});

describe("demolish and the refund window (FR-ROAD-07, FR-ECON-05)", () => {
  it("pays the refund share back for fullRefundDays of game time and nothing after; the preview counts the same", () => {
    expect([REFUND_PERCENT, REFUND_DAYS]).toEqual([100, 6]);
    const sim = createSim(content, openLand(14, 8), strictMission(500), 1);
    apply(sim, placeRoad("road_dirt", [0, 3], [9, 3]), placeBuilding("granary", 0, 4), placeBuilding("watch_post", 4, 2));
    const spent = 10 * DIRT + buildingKind("granary").cost + buildingKind("watch_post").cost;
    expect(sim.view.funds).toBe(500 - spent);
    // The last tick of the last refund day.
    for (let t = 0; t < REFUND_DAYS * TICKS_PER_DAY - 1; t++) sim.step();
    expect(sim.view.date().dayIndex).toBe(REFUND_DAYS - 1);
    expect(sim.view.canDemolish(0, 3, 2, 6)).toEqual({ reason: null, buildings: 1, roadTiles: 3, refund: buildingKind("granary").cost + 3 * DIRT, monument: -1 });
    expect(sim.view.buildings.refund(slotAt(sim.view, 4, 2))).toBe(buildingKind("watch_post").cost);
    expect(apply(sim, demolishArea(0, 3, 2, 6))).toEqual([]);
    expect(sim.view.funds).toBe(500 - spent + buildingKind("granary").cost + 3 * DIRT);
    // One tick later the window is over for what was placed on day 0.
    sim.step();
    expect(sim.view.date().dayIndex).toBe(REFUND_DAYS);
    expect(sim.view.canDemolish(3, 2, 9, 3)).toEqual({ reason: null, buildings: 1, roadTiles: 7, refund: 0, monument: -1 });
    const before = sim.view.funds;
    // A road laid today is refunded; the old ones beside it are not.
    apply(sim, placeRoad("road_dirt", [10, 3], [12, 3]));
    expect(sim.view.canDemolish(8, 3, 12, 3).refund).toBe(3 * DIRT);
    expect(apply(sim, demolishArea(3, 2, 12, 3))).toEqual([]);
    expect(sim.view.funds).toBe(before);
    expect(sim.view.buildings.count).toBe(0);
    expect(countRoads(sim.view)).toBe(0);
  });

  it("game days do not pass while paused, so a slip made while paused is always refunded", () => {
    const sim = createSim(content, openLand(10, 6), strictMission(300), 1);
    for (let t = 0; t < TICKS_PER_DAY * 20; t++) sim.step();
    apply(sim, placeBuilding("granary", 2, 2));
    for (let i = 0; i < 50; i++) sim.applyCommands();
    expect(apply(sim, demolishArea(2, 2, 2, 2))).toEqual([]);
    expect(sim.view.funds).toBe(300);
  });
});

describe("undo last placement (FR-ROAD-08)", () => {
  it("PRD 7.1: undo of a just-placed road gives back its full cost and leaves the city exactly as before", () => {
    // Two cities with the same start; only one lays a branch road and takes it back.
    const city = (): Sim => {
      const sim = createSim(content, openLand(14, 8), strictMission(500), 3);
      apply(sim, placeRoad("road_dirt", [0, 3], [6, 3]), placeBuilding("granary", 2, 4));
      for (let t = 0; t < 5; t++) sim.step();
      // Leave no undo record from the first placements, so that "before" has none either.
      apply(sim, placeRoad("road_dirt", [10, 0], [12, 0]), undoLastPlacement());
      return sim;
    };
    const untouched = city();
    const sim = city();
    expect(sim.view.canUndo()).toBe("reject.undo.nothing");
    const funds = sim.view.funds;
    const roads = Array.from(sim.view.grid.layers.road);
    apply(sim, placeRoad("road_dirt", [6, 4], [6, 7], [9, 7]));
    expect(sim.view.funds).toBe(funds - 7 * DIRT);
    expect(sim.view.canUndo()).toBeNull();
    expect(apply(sim, undoLastPlacement())).toEqual([]);
    expect(sim.view.funds).toBe(funds);
    expect(Array.from(sim.view.grid.layers.road)).toEqual(roads);
    expect(sim.view.buildings.count).toBe(1);
    expect(sim.view.canUndo()).toBe("reject.undo.nothing");
    expect(apply(sim, undoLastPlacement())).toEqual(["reject.undo.nothing"]);
    // Everything else too: from the next tick on the two cities are the same state.
    sim.step();
    untouched.step();
    expect(sim.hash()).toBe(untouched.hash());
  });

  it("PRD 7.1: after a walker has stepped on the road the undo is refused with a reason code", () => {
    const sim = createSim(content, openLand(14, 5), SANDBOX_MISSION, 3);
    apply(sim, placeRoad("road_dirt", [0, 2], [3, 2]), placeBuilding("watch_post", 0, 1));
    sim.step(); // the warden sets out east along the only way
    apply(sim, placeRoad("road_dirt", [4, 2], [9, 2]));
    expect(sim.view.canUndo()).toBeNull();
    // It reaches 3,2 after three tiles and sets out for 4,2, the first tile of the new piece.
    for (let t = 0; t < 3 * TICKS_PER_TILE - 1; t++) sim.step();
    expect(sim.view.canUndo()).toBeNull();
    sim.step();
    expect(sim.view.walkers.toTile[0]).toBe(2 * 14 + 4);
    expect(sim.view.canUndo()).toBe("reject.undo.used");
    const before = sim.hash();
    expect(apply(sim, undoLastPlacement())).toEqual(["reject.undo.used"]);
    expect(sim.hash()).toBe(before);
    expect(countRoads(sim.view)).toBe(10);
  });

  it("a later placement replaces the record, and a clearing that meets a piece ends it", () => {
    const sim = createSim(content, openLand(14, 8), strictMission(500), 3);
    apply(sim, placeRoad("road_dirt", [0, 3], [6, 3]));
    apply(sim, placeLots("house_lot", 0, 1, 5, 2));
    const afterRoad = 500 - 7 * DIRT;
    expect(sim.view.funds).toBe(afterRoad - 3 * LOT);
    // The undo takes back the whole rectangle of lots, not the road before it.
    expect(apply(sim, undoLastPlacement())).toEqual([]);
    expect(sim.view.funds).toBe(afterRoad);
    expect(sim.view.buildings.count).toBe(0);
    expect(countRoads(sim.view)).toBe(7);

    apply(sim, placeBuilding("granary", 8, 4));
    apply(sim, demolishArea(8, 4, 8, 4));
    expect(sim.view.canUndo()).toBe("reject.undo.nothing");

    apply(sim, placeRoad("road_dirt", [7, 3], [9, 3]));
    apply(sim, demolishArea(9, 3, 9, 3));
    expect(sim.view.canUndo()).toBe("reject.undo.nothing");
  });

  it("a building that has been used cannot be taken back: a lot with a family on its way", () => {
    const sim = createSim(content, openLand(14, 8), SANDBOX_MISSION, 3);
    apply(sim, placeRoad("road_dirt", [0, 3], [6, 3]), placeBuilding("house_lot", 2, 1));
    expect(sim.view.canUndo()).toBeNull();
    sim.step(); // the first family of the month sets out for the lot
    expect(sim.view.buildings.arriving[0]).toBeGreaterThan(0);
    expect(sim.view.canUndo()).toBe("reject.undo.used");
  });

  it("PRD 7.1: the result is the same whatever real time passed: a replay of the commands gives the same hashes", () => {
    const run = scenario("undo replay")
      .given(openLand(14, 8), { checkpointEvery: 20, seed: 9 })
      .at(0, placeRoad("road_dirt", [0, 3], [6, 3]), placeBuilding("watch_post", 2, 2))
      .at(7, placeRoad("road_dirt", [6, 4], [6, 7]))
      .at(8, undoLastPlacement())
      .at(30, placeLots("house_lot", 0, 4, 3, 5))
      .at(31, undoLastPlacement())
      .at(40, placeRoad("road_dirt", [7, 3], [12, 3]))
      .at(200, undoLastPlacement()) // the warden has walked it by now
      .expectRejected(200, "reject.undo.used")
      .run(240);
    expect(run.view.funds).toBe(-13 * DIRT - buildingKind("watch_post").cost);
    const replay = run.toReplay();
    expect(replay.commands.map((c) => c.command.kind)).toEqual([
      "placeRoad", "placeBuilding", "placeRoad", "undoLastPlacement", "placeLots", "undoLastPlacement", "placeRoad",
    ]);
    const result = runReplay(content, run.map, run.mission, replay);
    expect(result.problem).toBeNull();
    expect(result.ok).toBe(true);
    expect(result.finalHash).toBe(run.finalHash);
  });
});
