// M1-22: treasury v1 and mission v1 (FR-ECON-01; FR-MISS-02, 03, 05; SIM-X4). The town is
// the small town of town.ts with seed 11; every tick named here follows from that seed.
import { describe, expect, it } from "vitest";
import type { MissionDef } from "@rc/content";
import { LEDGER_LINES, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { SimView } from "../../packages/sim-core/src/index";
import { demolishArea, placeBuilding, placeLots, placePlot, placeRoad, undoLastPlacement } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, TOWN, buildingKind, content, foundTown, sandboxMission, strictMission, townOf, townSlot, valley } from "./town";

const BARLEY = content.goods.findIndex((good) => good.id === "barley");
const index = (table: readonly { readonly id: string }[], id: string): number => table.findIndex((entry) => entry.id === id);

/** A real mission with goals: so many residents and so much barley in store. */
function withGoals(population: number, barley: number): MissionDef {
  return { ...strictMission(1500), goals: [{ kind: "population", atLeast: population }, { kind: "stock", good: BARLEY, atLeast: barley }] } as MissionDef;
}

const line = (view: SimView, name: (typeof LEDGER_LINES)[number]): { thisYear: number; lastYear: number } => {
  const found = view.ledger().lines.find((entry) => entry.line === name);
  if (found === undefined) throw new Error(`no ledger line ${name}`);
  return { thisYear: found.thisYear, lastYear: found.lastYear };
};

describe("mission 1 as shipped (mission.json)", () => {
  const mission = content.missions[0] as MissionDef;
  const town = townOf(createSim(content, valley(20, 6, 14), mission, 3));
  const view = town.view;

  it("opens on its own date with its own purse, and the Council pays the wages", () => {
    const mudfoot = content.calendar.months.findIndex((month) => month.id === "mudfoot");
    expect(view.tick).toBe(mudfoot * TICKS_PER_MONTH);
    expect(view.date()).toMatchObject({ yearIndex: 0, monthIndex: mudfoot, dayIndex: 0, tickOfDay: 0 });
    expect(view.funds).toBe(500);
    expect(view.city()).toMatchObject({ funds: 500, sandbox: false });
    expect(view.mission.councilPaysWages).toBe(true);
    expect(view.mission.status).toBe("playing");
    expect(view.mission.wonTick).toBe(-1);
  });

  it("gives its start parameters for the save envelope, and they never change", () => {
    const start = { missionId: "m01_first_furrow", mapId: "valley-20-6-14", seed: 3, startTick: 2880, startFunds: 500, sandbox: false, councilPaysWages: true };
    expect(view.start).toEqual(start);
    const later = townOf(createSim(content, valley(20, 6, 14), mission, 3));
    expect(later.order(placeRoad("road_dirt", [0, 7], [19, 7]), placeLots("house_lot", 6, 5, 9, 6))).toEqual([]);
    later.run(2880 + 3 * TICKS_PER_MONTH);
    expect(later.view.funds).toBeLessThan(500);
    expect(later.view.start).toEqual(start);
    expect(loadSim(content, later.sim.serialize()).view.start).toEqual(start);
  });

  it("has the two goals of the first mission, with live progress", () => {
    expect(view.goals()).toEqual([
      { kind: "population", good: -1, tier: -1, strand: -1, knot: -1, building: -1, current: 0, target: 250, met: false },
      { kind: "stock", good: BARLEY, tier: -1, strand: -1, knot: -1, building: -1, current: 0, target: 60, met: false },
    ]);
  });

  it("lets the player place what its lists name and nothing else", () => {
    expect(view.mission.limited).toBe(true);
    expect(["house_lot", "well", "flood_plot", "granary", "food_stall", "watch_post"].map((id) => view.mission.allowsBuilding(id))).toEqual([true, true, true, true, true, true]);
    expect([view.mission.allowsRoad("road_dirt"), view.mission.allowsRoad("road_paved"), view.mission.allowsRoad("road_of_glass"), view.mission.allowsBuilding("palace")]).toEqual([true, false, false, false]);
    // The paved road arrives in a later mission: refused with the reason, at no cost.
    const hash = town.sim.hash();
    expect(view.canPlaceRoad("road_paved", [0, 7, 1, 7])).toMatchObject({ reason: "reject.mission.roadNotAllowed", cost: 0 });
    expect(town.order(placeRoad("road_paved", [0, 7], [5, 7]))).toEqual(["reject.mission.roadNotAllowed"]);
    expect([town.sim.hash(), view.funds]).toEqual([hash, 500]);
    expect(town.order(placeRoad("road_dirt", [0, 7], [5, 7]))).toEqual([]);
  });
});

describe("the mission's list of buildings is enforced by placement", () => {
  const limited = {
    ...strictMission(1500),
    allowedRoads: [index(content.roads, "road_dirt")],
    allowedBuildings: ["house_lot", "well", "watch_post"].map((id) => index(content.buildings, id)),
  } as MissionDef;

  it("a kind that is not allowed is refused with a reason code by every placement command, and the view says so first", () => {
    const town = townOf(createSim(content, valley(20, 6, 14), limited, 4));
    const view = town.view;
    expect(town.order(placeRoad("road_dirt", [0, 7], [19, 7]))).toEqual([]);
    const funds = view.funds;
    const hash = town.sim.hash();
    expect([view.mission.allowsBuilding("granary"), view.mission.allowsBuilding("flood_plot"), view.mission.allowsBuilding("well")]).toEqual([false, false, true]);
    expect(view.canPlaceBuilding("granary", 2, 8)).toBe("reject.mission.buildingNotAllowed");
    expect(view.canPlacePlot("flood_plot", 21, 5, 24, 8).reason).toBe("reject.mission.buildingNotAllowed");
    expect(town.order(
      placeBuilding("granary", 2, 8), placeBuilding("food_stall", 1, 6), placePlot("flood_plot", 21, 5, 24, 8), placeLots("granary", 2, 8, 3, 10),
    )).toEqual(["reject.mission.buildingNotAllowed", "reject.mission.buildingNotAllowed", "reject.mission.buildingNotAllowed", "reject.mission.buildingNotAllowed"]);
    expect([view.funds, view.buildings.count, town.sim.hash()]).toEqual([funds, 0, hash]);
    // An unknown kind is still an unknown kind, and an allowed one is placed.
    expect(town.order(placeBuilding("palace", 2, 8))).toEqual(["reject.content.unknownBuilding"]);
    expect(town.order(placeLots("house_lot", 6, 5, 9, 6), placeBuilding("watch_post", 4, 6))).toEqual([]);
    expect(view.buildings.count).toBe(3);
    // The lists are state: they come back with a save.
    const loaded = loadSim(content, town.sim.serialize());
    expect(loaded.hash()).toBe(town.sim.hash());
    expect(loaded.view.canPlaceBuilding("granary", 2, 8)).toBe("reject.mission.buildingNotAllowed");
    expect(loaded.view.mission.allowsBuilding("house_lot")).toBe(true);
  });

  it("a mission without lists, and a sandbox city, may place every kind", () => {
    for (const mission of [strictMission(1500), sandboxMission("fair")]) {
      const town = townOf(createSim(content, valley(20, 6, 14), mission, 4));
      expect(town.view.mission.limited).toBe(false);
      expect(content.buildings.every((kind) => town.view.mission.allowsBuilding(kind.id))).toBe(true);
      expect(town.order(placeRoad("road_paved", [0, 7], [19, 7]), placeBuilding("granary", 2, 8))).toEqual([]);
    }
  });
});

describe("the treasury and its ledger (FR-ECON-01)", () => {
  it("every ring spent or paid back stands on a named line, and the lines add up to the change of the purse", () => {
    const town = foundTown(strictMission(1500));
    const view = town.view;
    expect(view.ledger().lines.map((entry) => entry.line)).toEqual([...LEDGER_LINES]);
    expect([...LEDGER_LINES]).toEqual(["ledger.construction", "ledger.repairs", "ledger.gifts", "ledger.allowance", "ledger.steps", "ledger.questions", "ledger.tax", "ledger.wages", "ledger.orders", "ledger.trade", "ledger.share", "ledger.requests"]);
    // The town of town.ts: 20 road tiles, 12 lots, 2 wells, a granary, a stall, a post and a 4 x 4 plot.
    const plot = buildingKind("flood_plot");
    const built = 20 * (content.roads[0]?.cost ?? 0) + 12 * buildingKind("house_lot").cost + 2 * buildingKind("well").cost
      + buildingKind("granary").cost + buildingKind("food_stall").cost + buildingKind("watch_post").cost + plot.cost + 16 * (plot.plot?.costPerTile ?? 0);
    expect(built).toBe(387);
    expect(view.funds).toBe(1500 - built);
    expect(line(view, "ledger.construction")).toEqual({ thisYear: -built, lastYear: 0 });
    expect(view.ledger()).toMatchObject({ thisYearTotal: -built, lastYearTotal: 0 });
    // Clearing in the refund window pays the price back onto the same line.
    expect(town.order(demolishArea(16, 8, 17, 9))).toEqual([]);
    const lot = buildingKind("house_lot").cost;
    expect(view.funds).toBe(1500 - built + lot);
    expect(line(view, "ledger.construction").thisYear).toBe(-built + lot);
    // So does taking back the last placement.
    expect(town.order(placeBuilding("well", 18, 10))).toEqual([]);
    expect(line(view, "ledger.construction").thisYear).toBe(-built + lot - buildingKind("well").cost);
    expect(town.order(undoLastPlacement())).toEqual([]);
    expect(line(view, "ledger.construction").thisYear).toBe(-built + lot);
    // A refused order books nothing.
    expect(town.order(placeBuilding("well", 18, 30))).toEqual(["reject.place.outOfBounds"]);
    expect(view.ledger().thisYearTotal).toBe(view.funds - view.start.startFunds);
  });

  it("when the year turns, this year's lines become last year's and a new year starts from nothing", () => {
    const town = foundTown(strictMission(1500));
    const view = town.view;
    town.run(TICKS_PER_YEAR);
    expect(line(view, "ledger.construction")).toEqual({ thisYear: -387, lastYear: 0 });
    town.run(TICKS_PER_YEAR + 1);
    expect(line(view, "ledger.construction")).toEqual({ thisYear: 0, lastYear: -387 });
    expect(town.order(placeBuilding("well", 18, 10))).toEqual([]);
    expect(view.ledger()).toMatchObject({ thisYearTotal: -buildingKind("well").cost, lastYearTotal: -387 });
    // The ledger is state.
    const loaded = loadSim(content, town.sim.serialize());
    expect(loaded.view.ledger()).toEqual(view.ledger());
    expect(loaded.hash()).toBe(town.sim.hash());
    town.run(2 * TICKS_PER_YEAR + 1);
    expect(view.ledger()).toMatchObject({ thisYearTotal: 0, lastYearTotal: -buildingKind("well").cost });
  });

  it("a city that is not held to a purse is never refused for money, and its spending is booked all the same", () => {
    const town = foundTown(sandboxMission("fair"));
    expect(town.view.city().sandbox).toBe(true);
    expect([town.view.start.startFunds, town.view.funds, town.view.ledger().thisYearTotal]).toEqual([0, -387, -387]);
    expect(town.view.mission.councilPaysWages).toBe(true);
  });

  it("the Council pays the wages only when the mission says so", () => {
    const pays = townOf(createSim(content, valley(20, 6, 14), { ...strictMission(900), councilPaysWages: true } as MissionDef, 4));
    const paysNot = townOf(createSim(content, valley(20, 6, 14), strictMission(900), 4));
    expect([pays.view.mission.councilPaysWages, pays.view.start.councilPaysWages]).toEqual([true, true]);
    expect([paysNot.view.mission.councilPaysWages, paysNot.view.start.councilPaysWages]).toEqual([false, false]);
    expect(loadSim(content, paysNot.sim.serialize()).view.mission.councilPaysWages).toBe(false);
    expect(pays.sim.hash()).not.toBe(paysNot.sim.hash());
  });
});

describe("goals and victory (FR-MISS-02, FR-MISS-03)", () => {
  const POPULATION_TICK = 4950;
  const WON_TICK = 6908;

  it("shows the progress of each goal, and tells when a goal is reached", () => {
    const town = foundTown(withGoals(40, 20));
    const view = town.view;
    expect(view.goals().map((goal) => [goal.kind, goal.good, goal.current, goal.target, goal.met])).toEqual([["population", -1, 0, 40, false], ["stock", BARLEY, 0, 20, false]]);
    town.run(POPULATION_TICK);
    expect(view.goals()[0]?.met).toBe(false);
    expect(view.goals()[0]?.current).toBeLessThan(40);
    expect(town.eventsOf("goalChanged")).toEqual([]);
    town.run(POPULATION_TICK + 1);
    expect(view.goals()[0]?.met).toBe(true);
    expect(view.goals()[0]?.current).toBeGreaterThanOrEqual(40);
    expect(view.goals()[0]?.current).toBe(view.city().population);
    expect(town.eventsOf("goalChanged")).toEqual([{ kind: "goalChanged", goal: 0, met: true, tick: POPULATION_TICK }]);
    // One goal of two is no victory.
    town.run(POPULATION_TICK + 10 * TICKS_PER_DAY);
    expect([view.mission.status, view.mission.wonTick, town.eventsOf("missionWon").length]).toEqual(["playing", -1, 0]);
  });

  it("victory comes in the tick in which all goals hold, and not one tick early", () => {
    const town = foundTown(withGoals(40, 20));
    const view = town.view;
    // Every tick up to the last one before the harvest reaches the granary: no victory.
    while (view.tick < WON_TICK) {
      town.run(view.tick + 1);
      expect(view.mission.status).toBe("playing");
    }
    expect(town.eventsOf("missionWon")).toEqual([]);
    expect(view.goals().map((goal) => goal.met)).toEqual([true, false]);
    expect(view.goals()[1]?.current).toBeLessThan(20);
    expect([view.mission.wonTick, view.mission.canContinue("stayAndGovern"), view.mission.canContinue("moveOn")]).toEqual([-1, "reject.mission.notWon", "reject.mission.notWon"]);
    // The tick that brings the barley in.
    town.run(WON_TICK + 1);
    expect(view.goals().map((goal) => goal.met)).toEqual([true, true]);
    expect(view.goals()[1]?.current).toBeGreaterThanOrEqual(20);
    expect(town.eventsOf("missionWon")).toEqual([{ kind: "missionWon", tick: WON_TICK }]);
    expect([view.mission.status, view.mission.wonTick]).toEqual(["won", WON_TICK]);
    // The goal's own event comes first, then the victory, in the same step.
    const kinds = town.events.filter((e) => e.tick === WON_TICK).map((e) => e.event.kind);
    expect(kinds.indexOf("missionWon")).toBe(kinds.indexOf("goalChanged") + 1);
    // It is announced once, and the city plays on while the player chooses.
    town.run(WON_TICK + 3 * TICKS_PER_MONTH);
    expect(town.eventsOf("missionWon").length).toBe(1);
    expect([view.mission.status, view.mission.wonTick]).toEqual(["won", WON_TICK]);
  });

  it("the same seed wins in the same tick; a goal that is never reached never wins", () => {
    const again = foundTown(withGoals(40, 20));
    again.run(WON_TICK + 1);
    expect(again.eventsOf("missionWon").map((e) => e.tick)).toEqual([WON_TICK]);
    const hard = foundTown(withGoals(40, 20_000));
    hard.run(2 * TICKS_PER_YEAR);
    expect(hard.eventsOf("missionWon")).toEqual([]);
    expect(hard.view.mission.status).toBe("playing");
    // A city without goals has nothing to win.
    const none = foundTown(strictMission(1500));
    none.run(TICKS_PER_YEAR);
    expect([none.view.goals(), none.view.mission.status, none.eventsOf("missionWon")]).toEqual([[], "playing", []]);
  });

  it("a goal can be lost again before the victory, and that is told too", () => {
    const mission = { ...strictMission(1500), goals: [{ kind: "funds", atLeast: 1400 }, { kind: "population", atLeast: 9999 }] } as MissionDef;
    const town = townOf(createSim(content, valley(20, 6, 14), mission, 4));
    town.run(1);
    expect(town.view.goals()[0]).toEqual({ kind: "funds", good: -1, tier: -1, strand: -1, knot: -1, building: -1, current: 1500, target: 1400, met: true });
    expect(town.order(placeRoad("road_dirt", [0, 7], [19, 7]), placeLots("house_lot", 6, 5, 17, 6))).toEqual([]);
    expect(town.view.funds).toBeLessThan(1400);
    town.run(2);
    expect(town.eventsOf("goalChanged").map((e) => [e.tick, e.goal, e.met])).toEqual([[0, 0, true], [1, 0, false]]);
    expect(town.view.goals()[0]?.met).toBe(false);
  });

  it("goals count what the PRD says: residents in homes of a tier or better, and all food in store", () => {
    const hut = content.housing.tiers.findIndex((tier) => tier.id === "mud_hut");
    const mission = { ...strictMission(1500), goals: [{ kind: "housing_tier", tier: hut, residents: 30 }, { kind: "stock", good: -1, atLeast: 5 }] } as MissionDef;
    const town = foundTown(mission);
    town.run(TICKS_PER_YEAR);
    const goals = town.view.goals();
    expect(goals.map((goal) => [goal.kind, goal.good, goal.tier, goal.target])).toEqual([["housing_tier", -1, hut, 30], ["stock", -1, -1, 5]]);
    let inHuts = 0;
    for (let slot = 0; slot < town.view.buildings.slots; slot++) {
      if (town.view.buildings.alive[slot] === 1 && (town.view.house(slot)?.tier ?? -1) >= hut) inHuts += town.view.buildings.residents[slot] ?? 0;
    }
    expect(goals[0]?.current).toBe(inHuts);
    // Food in store is what the granary holds; what stands on the stall or in a larder is not in store.
    expect(goals[1]?.current).toBe(town.view.buildings.stockTotal(townSlot(town, TOWN.granary)));
    expect(goals[1]?.current).toBeGreaterThan(0);
  });
});

describe("after the victory (FR-MISS-05)", () => {
  function wonTown(): ReturnType<typeof foundTown> {
    const town = foundTown(withGoals(40, 20));
    town.run(6909);
    expect(town.view.mission.status).toBe("won");
    return town;
  }

  it("before the victory neither continuation is accepted", () => {
    const town = foundTown(withGoals(40, 20));
    town.run(100);
    const hash = town.sim.hash();
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" }, { kind: "continueMission", choice: "moveOn" })).toEqual(["reject.mission.notWon", "reject.mission.notWon"]);
    expect(town.sim.enqueue({ kind: "continueMission", choice: "retire" } as never).reason).toBe("reject.command.malformed");
    expect(town.sim.hash()).toBe(hash);
  });

  it("stay and govern: the city plays on without goals, and the victory stays recorded", () => {
    const town = wonTown();
    const view = town.view;
    expect([view.mission.canContinue("stayAndGovern"), view.mission.canContinue("moveOn")]).toEqual([null, null]);
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" })).toEqual([]);
    expect(town.eventsOf("missionContinued").map((e) => e.choice)).toEqual(["stayAndGovern"]);
    expect([view.mission.status, view.mission.wonTick, view.goals()]).toEqual(["governing", 6908, []]);
    // It cannot be chosen twice; the city keeps running and is never won again.
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" })).toEqual(["reject.mission.notWon"]);
    const population = view.city().population;
    town.run(view.tick + TICKS_PER_YEAR);
    expect(view.city().population).toBeGreaterThanOrEqual(population);
    expect([view.mission.status, town.eventsOf("missionWon").length, town.eventsOf("goalChanged").length]).toEqual(["governing", 1, 2]);
    // A governor may still move on later.
    const loaded = loadSim(content, town.sim.serialize());
    expect([loaded.view.mission.status, loaded.view.mission.wonTick, loaded.hash()]).toEqual(["governing", 6908, town.sim.hash()]);
    expect(view.mission.canContinue("moveOn")).toBeNull();
    expect(town.order({ kind: "continueMission", choice: "moveOn" })).toEqual([]);
    expect(view.mission.status).toBe("movedOn");
  });

  it("move on: the choice is state and is final", () => {
    const town = wonTown();
    expect(town.order({ kind: "continueMission", choice: "moveOn" })).toEqual([]);
    expect(town.eventsOf("missionContinued").map((e) => e.choice)).toEqual(["moveOn"]);
    expect([town.view.mission.status, town.view.mission.wonTick]).toEqual(["movedOn", 6908]);
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" }, { kind: "continueMission", choice: "moveOn" })).toEqual(["reject.mission.notWon", "reject.mission.notWon"]);
    const fork = town.fork();
    expect([fork.view.mission.status, fork.sim.hash()]).toEqual(["movedOn", town.sim.hash()]);
  });
});
