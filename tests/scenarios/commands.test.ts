// One scenario per command kind (API-M6), plus every rejection reason of those commands.
import { describe, expect, it } from "vitest";
import { REJECT_REASONS } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import {
  buildingAt, countRoads, demolishArea, openLand, placeBuilding, placeRoad, roadAt, scenario,
} from "./dsl";

const VALLEY = [
  "..........~~",
  "..........~~",
  "....##....~~",
  "....##..dd~~",
  "........ddmm",
  "ffff....ddmm",
];

describe("command: place road along a path", () => {
  it("lays the road on every tile of the path and reports the changed rectangle", () => {
    const run = scenario("road along a path")
      .given(VALLEY)
      .at(0, placeRoad("road_dirt", [0, 0], [3, 0], [3, 4]))
      .expectAt(0, "no road before the first step", (view) => countRoads(view) === 0)
      .expectAt(1, "eight road tiles", (view) => countRoads(view) === 8)
      .expectAt(1, "the corner is road", (view, { content }) => roadAt(view, content, 3, 0) === "road_dirt")
      .expectAt(1, "the end is road", (view, { content }) => roadAt(view, content, 3, 4) === "road_dirt")
      .expectAt(1, "a tile off the path is not", (view, { content }) => roadAt(view, content, 4, 0) === null)
      .run(2);
    expect(run.eventsOf("roadsChanged")).toEqual([{ kind: "roadsChanged", x0: 0, y0: 0, x1: 3, y1: 4 }]);
    expect(run.view.commandLog).toHaveLength(1);
  });

  it("crosses dunes and floodplain, and upgrades a road of another kind", () => {
    const run = scenario("road kinds")
      .given(VALLEY)
      .at(0, placeRoad("road_dirt", [0, 5], [9, 5]))
      .at(1, placeRoad("road_paved", [2, 5], [4, 5]))
      .expectAt(2, "the middle is paved", (view, { content }) => roadAt(view, content, 3, 5) === "road_paved")
      .expectAt(2, "the rest stays dirt", (view, { content }) => roadAt(view, content, 1, 5) === "road_dirt" && roadAt(view, content, 9, 5) === "road_dirt")
      .run(2);
    expect(run.eventsOf("roadsChanged")[1]).toEqual({ kind: "roadsChanged", x0: 2, y0: 5, x1: 4, y1: 5 });
  });

  it("is all or nothing: a blocked tile rejects the whole path", () => {
    const run = scenario("road rejections")
      .given(VALLEY)
      .at(0, placeRoad("road_dirt", [0, 2], [6, 2])) // runs into rock at 4,2
      .expectRejected(0, "reject.road.terrain")
      .at(1, placeRoad("road_dirt", [8, 0], [11, 0])) // runs into the river
      .expectRejected(1, "reject.road.terrain")
      .at(2, placeRoad("road_dirt", [8, 0], [14, 0])) // leaves the map (the river is met first)
      .expectRejected(2, "reject.road.terrain")
      .at(3, placeRoad("road_dirt", [0, 4], [0, 7]))
      .expectRejected(3, "reject.place.outOfBounds")
      .at(4, { kind: "placeRoad", road: "road_dirt", path: [0, 0, 2, 0] })
      .expectRejected(4, "reject.road.pathBroken")
      .at(5, { kind: "placeRoad", road: "road_dirt", path: [0, 0, 1, 1] })
      .expectRejected(5, "reject.road.pathBroken")
      .at(6, placeRoad("road_of_glass", [0, 0], [1, 0]))
      .expectRejected(6, "reject.content.unknownRoad")
      .at(7, placeBuilding("well", 1, 1), placeRoad("road_dirt", [0, 1], [2, 1]))
      .expectRejected(7, "reject.road.occupied")
      .at(8, placeRoad("road_dirt", [0, 0], [3, 0]))
      .at(9, placeRoad("road_dirt", [1, 0], [2, 0]))
      .expectRejected(9, "reject.road.nothingToDo")
      .expectAt(10, "only the one valid road exists", (view) => countRoads(view) === 4)
      .run(10);
    expect(run.rejections.map((r) => [r.rejection.reason, r.rejection.x, r.rejection.y])).toEqual([
      ["reject.road.terrain", 4, 2],
      ["reject.road.terrain", 10, 0],
      ["reject.road.terrain", 10, 0],
      ["reject.place.outOfBounds", 0, 6],
      ["reject.road.pathBroken", 2, 0],
      ["reject.road.pathBroken", 1, 1],
      ["reject.content.unknownRoad", -1, -1],
      ["reject.road.occupied", 1, 1],
      ["reject.road.nothingToDo", 1, 0],
    ]);
    // Only accepted commands are in the log: the well and the one valid road.
    expect(run.view.commandLog.map((entry) => entry.command.kind)).toEqual(["placeBuilding", "placeRoad"]);
  });
});

describe("command: place building", () => {
  it("covers the kind's footprint from data and reports the building", () => {
    const run = scenario("place building")
      .given(VALLEY)
      .at(0, placeBuilding("granary", 1, 1), placeBuilding("well", 6, 0))
      .expectAt(1, "two buildings", (view) => view.buildings.count === 2)
      .expectAt(1, "the granary covers 2x3", (view, { content }) => {
        for (let y = 1; y <= 3; y++) for (let x = 1; x <= 2; x++) if (buildingAt(view, content, x, y) !== "granary") return false;
        return buildingAt(view, content, 3, 1) === null && buildingAt(view, content, 1, 4) === null;
      })
      .expectAt(1, "the well covers one tile", (view, { content }) => buildingAt(view, content, 6, 0) === "well" && buildingAt(view, content, 7, 0) === null)
      .run(1);
    const added = run.eventsOf("buildingAdded");
    expect(added.map((e) => [run.content.buildings[e.building]?.id, e.x, e.y])).toEqual([["granary", 1, 1], ["well", 6, 0]]);
    expect(added.map((e) => run.view.buildings.slotOf(e.id))).toEqual([0, 1]);
    expect(run.view.grid.layers.occupant[1 * 12 + 1]).toBe(added[0]?.id);
  });

  it("rejects bad ground, roads, other buildings, map edges and unknown kinds", () => {
    const run = scenario("building rejections")
      .given(VALLEY)
      .at(0, placeRoad("road_dirt", [0, 0], [4, 0]), placeBuilding("house_lot", 6, 0)) // two tiles from the road's end
      .at(1, placeBuilding("house_lot", 3, 2)) // touches rock at 4,2
      .expectRejected(1, "reject.building.terrain")
      .at(2, placeBuilding("well", 8, 3)) // dune
      .expectRejected(2, "reject.building.terrain")
      .at(3, placeBuilding("house_lot", 2, 0)) // on the road
      .expectRejected(3, "reject.building.road")
      .at(4, placeBuilding("granary", 7, 1)) // overlaps the house lot at 7,1
      .expectRejected(4, "reject.building.occupied")
      .at(5, placeBuilding("granary", 0, 4)) // 2x3 does not fit above the south edge
      .expectRejected(5, "reject.place.outOfBounds")
      .at(6, placeBuilding("well", -1, 0))
      .expectRejected(6, "reject.place.outOfBounds")
      .at(7, placeBuilding("palace_of_wishes", 0, 2))
      .expectRejected(7, "reject.content.unknownBuilding")
      .expectAt(8, "only the first house lot stands", (view) => view.buildings.count === 1)
      .run(8);
    expect(run.rejections.map((r) => [r.rejection.x, r.rejection.y])).toEqual([
      [4, 2], [8, 3], [2, 0], [7, 1], [0, 4], [-1, 0], [-1, -1],
    ]);
    // The view answers the same question without a command (SIM-M15).
    expect(run.view.canPlaceBuilding("house_lot", 2, 0)).toBe("reject.building.road");
    expect(run.view.canPlaceBuilding("house_lot", 0, 2)).toBeNull();
    expect(run.view.canPlaceBuilding("house_lot", 0, 5)).toBe("reject.place.outOfBounds");
    expect(run.view.buildings.count).toBe(1);
  });
});

describe("command: demolish area", () => {
  it("removes roads in the rectangle and every building that touches it", () => {
    const run = scenario("demolish area")
      .given(VALLEY)
      .at(0,
        placeRoad("road_dirt", [0, 0], [9, 0]),
        placeBuilding("granary", 1, 1), // covers 1..2, 1..3
        placeBuilding("well", 6, 1),
        placeBuilding("watch_post", 6, 4),
      )
      .at(3, demolishArea(6, 2, 2, 0)) // corners in any order; clips the granary's corner tile 2,1
      .expectAt(3, "three buildings before", (view) => view.buildings.count === 3)
      .expectAt(4, "the granary and the well are gone", (view, { content }) =>
        view.buildings.count === 1 && buildingAt(view, content, 1, 3) === null && buildingAt(view, content, 6, 1) === null)
      .expectAt(4, "the watch post outside the rectangle stays", (view, { content }) => buildingAt(view, content, 6, 4) === "watch_post")
      .expectAt(4, "roads inside are gone, outside stay", (view, { content }) =>
        roadAt(view, content, 2, 0) === null && roadAt(view, content, 6, 0) === null
        && roadAt(view, content, 1, 0) === "road_dirt" && roadAt(view, content, 7, 0) === "road_dirt")
      .run(4);
    const removed = run.eventsOf("buildingRemoved");
    // West to east along the first row that meets them: the granary (tile 2,1), then the well.
    expect(removed.map((e) => [run.content.buildings[e.building]?.id, e.x, e.y])).toEqual([["granary", 1, 1], ["well", 6, 1]]);
    expect(run.eventsOf("roadsChanged")[1]).toEqual({ kind: "roadsChanged", x0: 2, y0: 0, x1: 6, y1: 0 });
    // The removed buildings' ids no longer resolve.
    for (const event of removed) expect(run.view.buildings.slotOf(event.id)).toBe(-1);
  });

  it("frees the lowest slot for the next building", () => {
    const run = scenario("slot reuse through commands")
      .given(openLand(8, 4))
      .at(0, placeBuilding("well", 0, 0), placeBuilding("well", 2, 0), placeBuilding("well", 4, 0))
      .at(1, demolishArea(0, 0, 2, 0))
      .at(2, placeBuilding("granary", 6, 0), placeBuilding("well", 0, 2))
      .run(3);
    const added = run.eventsOf("buildingAdded");
    expect(added.map((e) => e.id & 0xffff)).toEqual([0, 1, 2, 0, 1]);
    expect(added[3]?.id).not.toBe(added[0]?.id);
    expect(run.view.buildings.count).toBe(3);
  });

  it("rejects an empty area and an area off the map", () => {
    const run = scenario("demolish rejections")
      .given(VALLEY)
      .at(0, demolishArea(0, 0, 3, 3))
      .expectRejected(0, "reject.demolish.nothingThere")
      .at(1, demolishArea(20, 20, 30, 30))
      .expectRejected(1, "reject.place.outOfBounds")
      .at(2, placeBuilding("well", 0, 0))
      .at(3, demolishArea(-5, -5, 0, 0)) // clipped to the map, still finds the well
      .expectAt(4, "the well is gone", (view) => view.buildings.count === 0)
      .run(4);
    expect(run.rejections).toHaveLength(2);
  });
});

describe("commands that cannot be read", () => {
  it("are refused in the receipt with a text-key reason and never throw", () => {
    const run = scenario("malformed commands").given(openLand(4, 4)).run(0);
    const broken: unknown[] = [
      null, 42, "placeRoad", {}, { kind: 7 },
      { kind: "placeRoad", road: "road_dirt" },
      { kind: "placeRoad", road: "road_dirt", path: [0, 0, 1] },
      { kind: "placeRoad", road: "road_dirt", path: [0, 0.5] },
      { kind: "placeRoad", road: "road_dirt", path: [] },
      { kind: "placeBuilding", building: "well", x: "1", y: 2 },
      { kind: "placeBuilding", building: "well", x: 1e12, y: 2 },
      { kind: "demolishArea", x0: 0, y0: 0, x1: Number.NaN, y1: 0 },
    ];
    for (const input of broken) {
      const receipt = run.sim.enqueue(input as Command);
      expect(receipt.queued).toBe(false);
      expect(receipt.reason).toBe("reject.command.malformed");
    }
    const unknown = run.sim.enqueue({ kind: "summonRain" } as unknown as Command);
    expect(unknown).toMatchObject({ queued: false, reason: "reject.command.unknownKind" });
    expect(run.view.pendingCommands).toBe(0);
    expect(run.sim.applyCommands()).toEqual({ tick: 0, events: [], rejected: [] });
  });

  it("every reason code is a dotted text key", () => {
    for (const reason of REJECT_REASONS) expect(reason).toMatch(/^reject\.[a-z]+\.[a-zA-Z]+$/);
  });
});
