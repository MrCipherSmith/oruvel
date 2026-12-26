// Turning a building (decision D_turn_buildings): a heading chosen when it is placed, and the
// order "turnBuilding" for one that stands. No rule reads the heading; only the footprint of
// a building that is not square follows it.
//
// The place: open land 20 x 14 with a dirt path along row 6. A granary is two tiles by three.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RUIN_NONE, RUIN_RUBBLE, createSim, loadSim, runReplay } from "../../packages/sim-core/src/index";
import type { Command, Sim } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, demolishArea, openLand, placeBuilding, placeLots, placePlot, placeRoad, scenario, slotAt, undoLastPlacement } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_MONTH, buildingKind, content, sandboxMission, strictMission, townOf, valley } from "./town";

const GRANARY = buildingKind("granary");

const turned = (building: string, x: number, y: number, turn: number): Command => ({ kind: "placeBuilding", building, x, y, turn });
const turnTo = (x: number, y: number, turn: number): Command => ({ kind: "turnBuilding", x, y, turn });

function apply(sim: Sim, ...commands: Command[]): string[] {
  for (const command of commands) sim.enqueue(command);
  return sim.applyCommands().rejected.map((r) => r.reason);
}

function land(funds?: number): Sim {
  const sim = createSim(content, openLand(20, 14), funds === undefined ? SANDBOX_MISSION : strictMission(funds), 1);
  expect(apply(sim, placeRoad("road_dirt", [0, 6], [19, 6]))).toEqual([]);
  return sim;
}

const rectOf = (sim: Sim, x: number, y: number): number[] => {
  const b = sim.view.buildings;
  const slot = slotAt(sim.view, x, y);
  return [b.x[slot] ?? -1, b.y[slot] ?? -1, b.w[slot] ?? -1, b.h[slot] ?? -1, b.turnPlusOne[slot] ?? -1];
};

describe("placing with a heading", () => {
  it("an odd quarter turn lays the footprint the other way; without one nothing is chosen", () => {
    expect([GRANARY.w, GRANARY.h]).toEqual([2, 3]);
    const sim = land();
    expect(apply(sim, placeBuilding("granary", 0, 7), turned("granary", 3, 7, 0), turned("granary", 6, 7, 1), turned("granary", 10, 7, 2), turned("granary", 13, 7, 3))).toEqual([]);
    expect([0, 3, 6, 10, 13].map((x) => rectOf(sim, x, 7))).toEqual([[0, 7, 2, 3, 0], [3, 7, 2, 3, 1], [6, 7, 3, 2, 2], [10, 7, 2, 3, 3], [13, 7, 3, 2, 4]]);
    // The tiles are taken as it lies, and no others.
    expect(slotAt(sim.view, 8, 8)).toBe(slotAt(sim.view, 6, 7));
    expect(slotAt(sim.view, 6, 9)).toBe(-1);
    expect(sim.debugCheck()).toEqual([]);
  });

  it("the place, the warning, the marks and the reach are asked for the footprint as it lies", () => {
    const sim = land();
    const { view } = sim;
    // Two rows are free between the path and a row of wells: only a granary on its side fits.
    apply(sim, ...[0, 1, 2, 3, 4].map((x) => turned("watch_post", x, 9, 0)));
    expect(view.canPlaceBuilding("granary", 0, 7)).toBe("reject.building.occupied");
    expect(view.canPlaceBuilding("granary", 0, 7, 2)).toBe("reject.building.occupied");
    expect(view.canPlaceBuilding("granary", 0, 7, 1)).toBeNull();
    expect(view.canPlaceBuilding("granary", 18, 7, 3)).toBe("reject.place.outOfBounds");
    expect(view.canPlaceBuilding("granary", 18, 7, 2)).toBeNull();
    // Beside the path on its long side, but one row short of it on its side.
    expect(view.placementWarning("granary", 8, 3)).toBeNull();
    expect(view.placementWarning("granary", 8, 3, 1)).toBe("warn.building.noRoadBeside");
    expect(view.placementWarning("granary", 8, 4, 1)).toBeNull();
    const width = view.grid.width;
    expect([view.placeable("granary")[8 * width], view.placeable("granary", 2)[8 * width], view.placeable("granary", 1)[8 * width]]).toEqual([0, 0, 1]);
    expect(view.reachAt("well", 8, 3, 1)).toEqual(view.reachAt("well", 8, 3));
  });

  it("costs what it costs unturned, and the undo gives all of it back", () => {
    const sim = land(1000);
    const before = sim.view.funds;
    expect(apply(sim, turned("granary", 6, 7, 1))).toEqual([]);
    expect(before - sim.view.funds).toBe(GRANARY.cost);
    expect(apply(sim, undoLastPlacement())).toEqual([]);
    expect(sim.view.funds).toBe(before);
    expect(slotAt(sim.view, 6, 7)).toBe(-1);
    // The slot is used again: what stands there next has no heading of the one before.
    apply(sim, placeBuilding("granary", 6, 7));
    expect(rectOf(sim, 6, 7)).toEqual([6, 7, 2, 3, 0]);
  });

  it("refuses a heading for what has no front, and a turn that is none", () => {
    const sim = land();
    expect(sim.view.hasFront("flood_plot")).toBe(false);
    expect(sim.view.hasFront("granary")).toBe(true);
    expect(sim.view.canPlaceBuilding("flood_plot", 2, 8, 1)).toBe("reject.turn.noFront");
    for (const turn of [4, -1, 1.5, "1"]) {
      expect(sim.enqueue({ kind: "placeBuilding", building: "granary", x: 0, y: 7, turn } as never).reason).toBe("reject.command.malformed");
      expect(sim.enqueue({ kind: "turnBuilding", x: 0, y: 7, turn } as never).reason).toBe("reject.command.malformed");
    }
    expect(sim.view.buildings.count).toBe(0);
  });
});

describe("turning a building that stands", () => {
  it("a square one takes any heading, a long one half turns only, on the same ground and for nothing", () => {
    const sim = land(1000);
    apply(sim, placeBuilding("house_lot", 0, 7), placeBuilding("granary", 4, 7), turned("granary", 8, 7, 1));
    const funds = sim.view.funds;
    // Any tile of it will do.
    for (const turn of [1, 2, 3, 0]) expect(apply(sim, turnTo(1, 8, turn))).toEqual([]);
    expect(rectOf(sim, 0, 7)).toEqual([0, 7, 2, 2, 1]);
    expect(apply(sim, turnTo(4, 9, 2), turnTo(4, 9, 0), turnTo(4, 9, 1), turnTo(4, 9, 3))).toEqual(["reject.turn.quarter", "reject.turn.quarter"]);
    expect(rectOf(sim, 4, 7)).toEqual([4, 7, 2, 3, 1]);
    expect(apply(sim, turnTo(8, 7, 3), turnTo(8, 7, 0))).toEqual(["reject.turn.quarter"]);
    expect(rectOf(sim, 8, 7)).toEqual([8, 7, 3, 2, 4]);
    expect(sim.view.funds).toBe(funds);
    expect(sim.debugCheck()).toEqual([]);
  });

  it("refuses where there is nothing to turn, with a reason, and says the same beforehand", () => {
    const town = townOf(createSim(content, valley(12, 6, 10), sandboxMission("fair"), 1));
    town.order(placeRoad("road_dirt", [0, 4], [13, 4]), placePlot("flood_plot", 13, 0, 16, 2));
    const cases: [number, number, string][] = [[3, 3, "reject.turn.nothingThere"], [2, 4, "reject.turn.nothingThere"], [14, 1, "reject.turn.noFront"], [-1, 3, "reject.place.outOfBounds"], [500, 3, "reject.place.outOfBounds"]];
    for (const [x, y, reason] of cases) {
      expect(town.view.canTurn(x, y, 1), `${String(x)},${String(y)}`).toBe(reason);
      expect(town.order(turnTo(x, y, 1))).toEqual([reason]);
    }
  });

  it("tells it with an event, and leaves an undo of the placement whole", () => {
    const sim = land(1000);
    const before = sim.view.funds;
    apply(sim, placeBuilding("granary", 4, 7));
    sim.enqueue(turnTo(4, 7, 2));
    const { events } = sim.applyCommands();
    const id = sim.view.buildings.idAt(slotAt(sim.view, 4, 7));
    expect(events).toEqual([{ kind: "buildingTurned", id, building: content.buildings.findIndex((kind) => kind.id === "granary"), x: 4, y: 7, turn: 2 }]);
    expect(sim.view.canUndo()).toBeNull();
    expect(apply(sim, undoLastPlacement())).toEqual([]);
    expect([sim.view.funds, sim.view.buildings.count]).toEqual([before, 0]);
  });

  it("changes nothing else: a town whose buildings are turned every day lives as one that is left alone", () => {
    const make = (): Sim => {
      const town = townOf(createSim(content, valley(20, 6, 10), sandboxMission("fair"), 5));
      expect(town.order(
        placeRoad("road_dirt", [0, 5], [19, 5]), placeLots("house_lot", 8, 3, 15, 4), placeBuilding("well", 12, 2), placeBuilding("granary", 4, 6),
        placeBuilding("food_stall", 8, 6), placeBuilding("watch_post", 11, 6), placePlot("flood_plot", 20, 2, 23, 5),
      )).toEqual([]);
      return town.sim;
    };
    const [left, played] = [make(), make()];
    for (let day = 0; day < 80; day++) {
      for (const [x, y, turn] of [[8, 3, day % 4], [4, 6, (day % 2) * 2], [8, 6, (day + 1) % 4], [11, 6, (day + 2) % 4]] as const) played.enqueue(turnTo(x, y, turn));
      for (let i = 0; i < TICKS_PER_DAY; i++) {
        left.step();
        expect(played.step().rejected).toEqual([]);
      }
    }
    expect(left.view.city().population).toBeGreaterThan(0);
    const [a, b] = [left.serialize(), played.serialize()];
    expect(b.buildings.columns["turnPlusOne"]).not.toEqual(a.buildings.columns["turnPlusOne"]);
    const same = (doc: typeof a): unknown => ({ ...doc, buildings: { ...doc.buildings, columns: { ...doc.buildings.columns, turnPlusOne: null } } });
    expect(same(b)).toEqual(same(a));
  });

  it("a fire leaves rubble that cannot be turned, and rebuilt it looks where it looked", () => {
    const founded = createSim(content, valley(20, 6, 10), sandboxMission("fair"), 1);
    expect(apply(founded, placeRoad("road_dirt", [0, 5], [19, 5]), turned("granary", 6, 6, 3))).toEqual([]);
    // Its fire is written into the save: none has to be waited for.
    const doc = founded.serialize();
    (doc.buildings.columns["burnDays"] as Uint8Array)[slotAt(founded.view, 6, 6)] = 1;
    const town = townOf(loadSim(content, doc));
    // It can be turned while it burns; nothing about the fire changes.
    expect(town.order(turnTo(6, 6, 1), turnTo(6, 6, 3))).toEqual([]);
    const b = town.view.buildings;
    town.run(TICKS_PER_MONTH);
    const slot = slotAt(town.view, 6, 6);
    expect([b.ruin[slot], b.w[slot], b.h[slot], b.turnPlusOne[slot]]).toEqual([RUIN_RUBBLE, 3, 2, 4]);
    expect(town.view.canTurn(6, 6, 1)).toBe("reject.turn.rubble");
    expect(town.order(turnTo(6, 6, 1))).toEqual(["reject.turn.rubble"]);
    expect(loadSim(content, town.sim.serialize()).hash()).toBe(town.sim.hash());
    expect(town.order({ kind: "rebuild", x: 6, y: 6 })).toEqual([]);
    const again = slotAt(town.view, 6, 6);
    expect(b.ruin[again]).not.toBe(RUIN_RUBBLE);
    expect(b.ruin[again]).not.toBe(RUIN_NONE);
    expect([b.w[again], b.h[again], b.turnPlusOne[again]]).toEqual([3, 2, 4]);
    expect(town.order(turnTo(6, 6, 1))).toEqual([]);
  });
});

describe("saves and replays", () => {
  it("a save keeps every heading, those of the waiting orders too, and refuses a footprint its heading does not give", () => {
    const sim = land();
    apply(sim, placeBuilding("granary", 0, 7), turned("granary", 6, 7, 1), turned("house_lot", 12, 7, 2));
    sim.enqueue(turned("granary", 14, 7, 3));
    sim.enqueue(turnTo(0, 7, 2));
    const doc = sim.serialize();
    const loaded = loadSim(content, structuredClone(doc));
    expect(loaded.hash()).toBe(sim.hash());
    for (const each of [sim, loaded]) for (let i = 0; i < 10; i++) expect(each.step().rejected).toEqual([]);
    expect(loaded.hash()).toBe(sim.hash());
    expect(rectOf(loaded, 14, 7)).toEqual([14, 7, 3, 2, 4]);
    expect(rectOf(loaded, 0, 7)).toEqual([0, 7, 2, 3, 3]);

    const slot = slotAt(sim.view, 0, 7);
    for (const turnPlusOne of [2, 5]) {
      const broken = structuredClone(doc);
      const column = broken.buildings.columns["turnPlusOne"] as Uint8Array;
      column[slot] = turnPlusOne;
      expect(() => loadSim(content, broken)).toThrow();
    }
  });

  it("the state hash knows the heading, of a building and of an order", () => {
    const [plain, other] = [land(), land()];
    apply(plain, placeBuilding("house_lot", 0, 7));
    apply(other, turned("house_lot", 0, 7, 0));
    expect(other.hash()).not.toBe(plain.hash());
    const [a, b, c] = [land(), land(), land()];
    a.enqueue(placeBuilding("house_lot", 0, 7));
    b.enqueue(turned("house_lot", 0, 7, 0));
    c.enqueue({ ...placeBuilding("house_lot", 0, 7), turn: undefined } as unknown as Command);
    expect(b.hash()).not.toBe(a.hash());
    expect(c.hash()).toBe(a.hash()); // none named is none chosen, as in every older log
  });

  it("a replay plays the headings back", () => {
    const run = scenario("turned").given(openLand(20, 14)).at(0, placeRoad("road_dirt", [0, 6], [19, 6]), turned("granary", 6, 7, 1)).at(5, turnTo(6, 7, 3)).at(9, demolishArea(6, 7, 6, 7)).at(12, turned("granary", 6, 7, 2)).run(40);
    const replay = run.toReplay();
    expect(replay.commands).toHaveLength(5);
    expect(runReplay(content, openLand(20, 14), SANDBOX_MISSION, replay)).toMatchObject({ ok: true });
  });
});

describe("what is drawn", () => {
  it("the model, the signs, the smoke and the people ask one function for the heading; none of them reads the roads for itself", () => {
    const folder = new URL("../../packages/render-babylon/src/game/", import.meta.url);
    const sources = readdirSync(folder).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && name !== "facing.ts");
    const using = (word: string): string[] => sources.filter((name) => readFileSync(new URL(name, folder), "utf8").includes(`${word}(`)).sort();
    expect(using("headingOf")).toEqual(["buildingLayer.ts", "buildingSigns.ts", "cordLayer.ts", "packAnimals.ts", "saplingLayer.ts", "streetLife.ts", "troubleLayer.ts", "workSigns.ts"]);
    // The ghost alone: what is not built yet has no row to be read.
    expect(using("buildingFacing")).toEqual(["buildingLayer.ts"]);
  });
});
