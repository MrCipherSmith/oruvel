// Grain from the Council for the town's first granary (the owner's decision "milder fire
// and grain from the Council"; rule in sim-core systems/mission/mission.ts): what a mission
// promises, when it arrives, and that it arrives once whatever the player does with the
// granary. The towns are a street on the valley of town.ts.
import { describe, expect, it } from "vitest";
import type { MissionDef, MissionSpec } from "@rc/content";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { SaveDoc } from "../../packages/sim-core/src/index";
import { compileContent, missingTextKeys, rawBaseContent, textCatalogues } from "../../packages/content/src/index";
import { demolishArea, placeBuilding, placeLots, placeRoad, slotAt, undoLastPlacement } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_MONTH, buildingKind, content, foundTown, goodIndex, sandboxMission, strictMission, tierIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const GRANARY = buildingKind("granary");
const GRAIN = 20;

/** A real mission with a purse that promises grain, and goals like the first mission's. */
function mission(councilGrain: number | null = GRAIN, more: object = {}): MissionDef {
  return {
    ...strictMission(1500, "fair", tierIndex("mud_hut")), ...(councilGrain === null ? {} : { councilGrain }),
    goals: [{ kind: "population", atLeast: 250 }, { kind: "stock", good: BARLEY, atLeast: 60 }], ...more,
  } as MissionDef;
}

/** An empty valley with one street along row 7. The clock has run a few ticks, so a day is under way. */
function street(def: MissionDef = mission(), seed = 11): Town {
  const town = townOf(createSim(content, valley(20, 6, 14), def, seed));
  expect(town.order(placeRoad("road_dirt", [0, 7], [19, 7]))).toEqual([]);
  town.run(5);
  return town;
}

const granaryAt = (town: Town, x: number, y: number): string[] => town.order(placeBuilding("granary", x, y));
const barleyAt = (town: Town, x: number, y: number): number => town.view.buildings.stock(slotAt(town.view, x, y), BARLEY);
const nextDay = (town: Town): number => (Math.trunc(town.view.tick / TICKS_PER_DAY) + 1) * TICKS_PER_DAY;
/** Runs until the first tick of the next day has been played. */
const overnight = (town: Town): void => { town.run(nextDay(town) + 1); };

describe("the Council's grain in the data", () => {
  const first = content.missions[0] as MissionSpec;
  const barleyGoal = first.goals.find((goal) => goal.kind === "stock");

  it("mission 1 promises barley for the first granary, less than half of its barley goal", () => {
    expect([first.id, content.goods[content.economy.councilGrainGood]?.id]).toEqual(["m01_first_furrow", "barley"]);
    expect(first.councilGrain).toBeGreaterThan(0);
    expect(barleyGoal).toMatchObject({ kind: "stock", good: BARLEY, atLeast: 60 });
    // The gift alone neither meets the goal nor reaches the half at which the goal's first line is spoken.
    expect(first.councilGrain * 2).toBeLessThan(barleyGoal?.kind === "stock" ? barleyGoal.atLeast : 0);
    const view = createSim(content, valley(20, 6, 14), first, 3).view;
    expect([view.mission.councilGrainWaiting, view.mission.councilGrainGood]).toEqual([first.councilGrain, BARLEY]);
  });

  it("a mission file may not promise as much as a stock goal asks for, and the grain must be a food", () => {
    const raw = rawBaseContent;
    const withGrain = (amount: unknown): unknown[] => raw.missions.map((file) => {
      const doc = file as { treasury: object };
      // Without steps: a step for a stock has a rule of its own (council-steps.test.ts).
      return { ...doc, treasury: { ...doc.treasury, steps: [], councilGrain: amount } };
    });
    expect(compileContent({ ...raw, missions: withGrain(59) }).missions[0]?.councilGrain).toBe(59);
    expect(compileContent({ ...raw, missions: withGrain(0) }).missions[0]?.councilGrain).toBe(0);
    expect(() => compileContent({ ...raw, missions: withGrain(60) })).toThrow(/councilGrain/);
    expect(() => compileContent({ ...raw, missions: withGrain(-1) })).toThrow(/councilGrain/);
    expect(() => compileContent({ ...raw, missions: withGrain("much") })).toThrow(/councilGrain/);
    expect(() => compileContent({ ...raw, economy: { ...(raw.economy as object), councilGrainGood: "clay" } })).toThrow(/councilGrainGood/);
    expect(() => compileContent({ ...raw, economy: { ...(raw.economy as object), councilGrainGood: "gold" } })).toThrow(/councilGrainGood/);
  });

  it("every text the interface shows about the grain is in both catalogues", () => {
    const keys = [
      "herald.council.grain", "herald.council.grain.advice", "guide.step.store.grain", "guide.step.granary.grain", "building.granary.purpose.councilGrain",
    ];
    expect(missingTextKeys(textCatalogues.ru, keys)).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, keys)).toEqual([]);
  });
});

describe("when the grain arrives", () => {
  it("comes on the first tick of the day after the first granary with a road was placed, and is told twice in one tick", () => {
    const town = street();
    const view = town.view;
    expect(view.mission.councilGrainWaiting).toBe(GRAIN);
    town.run(TICKS_PER_DAY * 3);
    // No granary: nothing comes, however long the town waits.
    expect([view.mission.councilGrainWaiting, town.eventsOf("councilGrain")]).toEqual([GRAIN, []]);
    expect(granaryAt(town, 2, 8)).toEqual([]);
    const due = nextDay(town);
    town.run(due);
    expect([view.tick, barleyAt(town, 2, 8), view.mission.councilGrainWaiting]).toEqual([due, 0, GRAIN]);
    town.run(due + 1);
    const id = view.buildings.idAt(slotAt(view, 2, 8));
    expect(town.eventsOf("councilGrain")).toEqual([{ kind: "councilGrain", id, good: BARLEY, amount: GRAIN, tick: due }]);
    expect(town.eventsOf("goodsStored")).toEqual([{ kind: "goodsStored", id, good: BARLEY, amount: GRAIN, tick: due }]);
    const kinds = town.events.filter((e) => e.tick === due).map((e) => e.event.kind);
    expect(kinds.indexOf("councilGrain")).toBeLessThan(kinds.indexOf("goodsStored"));
    expect([barleyAt(town, 2, 8), view.mission.councilGrainWaiting]).toEqual([GRAIN, 0]);
    // It needed no worker: nobody lives here.
    expect([view.city().population, view.buildings.staff[slotAt(view, 2, 8)]]).toEqual([0, 0]);
    // It is counted towards the goal like any barley in store, and is far from meeting it.
    expect(view.goals().map((goal) => [goal.kind, goal.current, goal.met])).toEqual([["population", 0, false], ["stock", GRAIN, false]]);
    expect(view.mission.status).toBe("playing");
  });

  it("waits for a road: a granary that no road touches gets it on the day after the road came", () => {
    const town = street();
    expect(granaryAt(town, 2, 10)).toEqual([]);
    town.run(TICKS_PER_DAY * 4);
    expect([barleyAt(town, 2, 10), town.view.mission.councilGrainWaiting]).toEqual([0, GRAIN]);
    expect(town.order(placeRoad("road_dirt", [1, 7], [1, 11]))).toEqual([]);
    overnight(town);
    expect([barleyAt(town, 2, 10), town.view.mission.councilGrainWaiting]).toEqual([GRAIN, 0]);
  });

  it("goes to the older of two granaries, and to the other one when the older has no road", () => {
    const town = street();
    expect(granaryAt(town, 2, 8)).toEqual([]);
    expect(granaryAt(town, 6, 8)).toEqual([]);
    overnight(town);
    expect([barleyAt(town, 2, 8), barleyAt(town, 6, 8)]).toEqual([GRAIN, 0]);
    const other = street();
    expect(granaryAt(other, 2, 10)).toEqual([]);
    other.run(TICKS_PER_DAY * 2);
    expect(granaryAt(other, 6, 8)).toEqual([]);
    overnight(other);
    expect([barleyAt(other, 2, 10), barleyAt(other, 6, 8), other.view.mission.councilGrainWaiting]).toEqual([0, GRAIN, 0]);
  });

  it("is promised to no sandbox city and by no mission that does not name it", () => {
    for (const def of [sandboxMission("fair"), { ...sandboxMission("fair"), councilGrain: GRAIN } as MissionDef, mission(null), mission(0)]) {
      const town = street(def);
      expect(town.view.mission.councilGrainWaiting).toBe(0);
      expect(granaryAt(town, 2, 8)).toEqual([]);
      town.run(TICKS_PER_DAY * 3);
      expect([barleyAt(town, 2, 8), town.eventsOf("councilGrain")]).toEqual([0, []]);
    }
    expect(() => createSim(content, valley(20, 6, 14), mission(-1), 1)).toThrow(/councilGrain/);
    expect(() => createSim(content, valley(20, 6, 14), mission(70000), 1)).toThrow(/councilGrain/);
    expect(() => createSim(content, valley(20, 6, 14), mission(1.5), 1)).toThrow(/councilGrain/);
  });
});

describe("the grain comes once", () => {
  /** A town whose granary at (2, 8) holds the Council's grain. */
  function delivered(): Town {
    const town = street();
    expect(granaryAt(town, 2, 8)).toEqual([]);
    overnight(town);
    expect([barleyAt(town, 2, 8), town.view.mission.councilGrainWaiting]).toEqual([GRAIN, 0]);
    return town;
  }
  const grainEvents = (town: Town): number => town.eventsOf("councilGrain").length;

  it("a second granary gets nothing", () => {
    const town = delivered();
    expect(granaryAt(town, 6, 8)).toEqual([]);
    town.run(town.view.tick + TICKS_PER_DAY * 5);
    expect([barleyAt(town, 2, 8), barleyAt(town, 6, 8), grainEvents(town)]).toEqual([GRAIN, 0, 1]);
  });

  it("clearing the granary loses the grain, and a granary built anew gets nothing", () => {
    const town = delivered();
    const funds = town.view.funds;
    expect(town.order(demolishArea(2, 8, 2 + GRANARY.w - 1, 8 + GRANARY.h - 1))).toEqual([]);
    // Inside the refund days the rings come back; the grain does not.
    expect(town.view.funds).toBe(funds + GRANARY.cost);
    expect(granaryAt(town, 2, 8)).toEqual([]);
    expect(granaryAt(town, 6, 8)).toEqual([]);
    town.run(town.view.tick + TICKS_PER_DAY * 5);
    expect([barleyAt(town, 2, 8), barleyAt(town, 6, 8), grainEvents(town), town.view.mission.councilGrainWaiting]).toEqual([0, 0, 1, 0]);
    expect(town.view.goals()[1]).toMatchObject({ kind: "stock", current: 0, met: false });
  });

  it("a granary that holds the grain cannot be taken back with undo", () => {
    const town = delivered();
    const funds = town.view.funds;
    expect(town.view.canUndo()).not.toBeNull();
    expect(town.order(undoLastPlacement())).toEqual(["reject.undo.used"]);
    expect([town.view.funds, barleyAt(town, 2, 8)]).toEqual([funds, GRAIN]);
  });

  it("a granary taken back or cleared on the day it was placed has received nothing, and the next one gets the grain", () => {
    for (const takeBack of [undoLastPlacement(), demolishArea(2, 8, 2 + GRANARY.w - 1, 8 + GRANARY.h - 1)]) {
      const town = street();
      const funds = town.view.funds;
      expect(granaryAt(town, 2, 8)).toEqual([]);
      // The clock runs on, but the day has not turned.
      town.run(nextDay(town));
      expect(town.order(takeBack)).toEqual([]);
      expect([town.view.funds, town.view.mission.councilGrainWaiting, grainEvents(town)]).toEqual([funds, GRAIN, 0]);
      town.run(town.view.tick + TICKS_PER_DAY * 2);
      expect(grainEvents(town)).toBe(0);
      expect(granaryAt(town, 6, 8)).toEqual([]);
      overnight(town);
      expect([barleyAt(town, 6, 8), town.view.mission.councilGrainWaiting, grainEvents(town)]).toEqual([GRAIN, 0, 1]);
    }
  });

  it("placing and taking back a granary day after day never brings a second delivery", () => {
    const town = delivered();
    for (let day = 0; day < 6; day++) {
      expect(granaryAt(town, 6, 8)).toEqual([]);
      overnight(town);
      expect(town.order(demolishArea(6, 8, 6 + GRANARY.w - 1, 8 + GRANARY.h - 1))).toEqual([]);
    }
    expect([grainEvents(town), barleyAt(town, 2, 8), town.view.mission.councilGrainWaiting]).toEqual([1, GRAIN, 0]);
  });

  it("is state: a save taken before the delivery still brings it, once, and a save taken after it brings nothing", () => {
    const town = street();
    expect(granaryAt(town, 2, 8)).toEqual([]);
    const before = town.fork();
    expect(before.sim.hash()).toBe(town.sim.hash());
    expect(before.view.mission.councilGrainWaiting).toBe(GRAIN);
    overnight(town);
    overnight(before);
    expect(before.sim.hash()).toBe(town.sim.hash());
    expect([barleyAt(before, 2, 8), before.view.mission.councilGrainWaiting, grainEvents(before)]).toEqual([GRAIN, 0, 1]);
    // Loading the earlier save again and again gives the same one delivery each time, never more in one city.
    const after = before.fork();
    expect(after.view.mission.councilGrainWaiting).toBe(0);
    expect(granaryAt(after, 6, 8)).toEqual([]);
    after.run(after.view.tick + TICKS_PER_DAY * 3);
    expect([barleyAt(after, 2, 8), barleyAt(after, 6, 8), grainEvents(after)]).toEqual([GRAIN, 0, 0]);
  });

  it("what is still owed is in the save and in the state hash, and a save with a count the core cannot hold is refused", () => {
    const town = street();
    const doc = town.sim.serialize();
    expect(doc.city.councilGrainDue).toBe(GRAIN);
    const less: SaveDoc = { ...doc, city: { ...doc.city, councilGrainDue: GRAIN - 1 } };
    expect(loadSim(content, less).hash()).not.toBe(town.sim.hash());
    expect(loadSim(content, less).view.mission.councilGrainWaiting).toBe(GRAIN - 1);
    for (const bad of [-1, 65536, 1.5, undefined]) {
      expect(() => loadSim(content, { ...doc, city: { ...doc.city, councilGrainDue: bad as number } })).toThrow();
    }
  });

  it("two towns with the same seed and orders stand the same; without the promise the same town differs only by the grain", () => {
    const play = (def: MissionDef): Town => {
      const town = street(def, 23);
      expect(granaryAt(town, 2, 8)).toEqual([]);
      town.run(TICKS_PER_DAY * 6);
      return town;
    };
    const first = play(mission());
    expect(play(mission()).sim.hash()).toBe(first.sim.hash());
    const none = play(mission(0));
    expect(none.sim.hash()).not.toBe(first.sim.hash());
    expect([barleyAt(first, 2, 8), barleyAt(none, 2, 8)]).toEqual([GRAIN, 0]);
  });
});

describe("what the grain does in a town", () => {
  /** The small town of town.ts, with or without the promise, played for four months from its founding. */
  function grown(councilGrain: number): Town {
    const town = foundTown(mission(councilGrain));
    town.run(TICKS_PER_MONTH * 4);
    return town;
  }

  it("a stall carries it to the houses months before the first harvest, and families come faster for it", () => {
    const fed = grown(GRAIN);
    const hungry = grown(0);
    // Nothing has been harvested in either town.
    expect([fed.eventsOf("plotHarvested"), hungry.eventsOf("plotHarvested")]).toEqual([[], []]);
    expect(hungry.view.city().fedResidents).toBe(0);
    expect(fed.view.city().fedResidents).toBeGreaterThan(0);
    expect(fed.view.city().mood).toBeGreaterThan(hungry.view.city().mood);
    expect(fed.view.city().population).toBeGreaterThanOrEqual(hungry.view.city().population);
    // The grain is being eaten, not kept: it is no step towards the barley goal.
    expect(fed.view.goals()[1]?.current).toBeLessThan(GRAIN);
    expect(fed.view.mission.status).toBe("playing");
  });

  it("lots placed after the granary change nothing about who gets the grain", () => {
    const town = street();
    expect(granaryAt(town, 2, 8)).toEqual([]);
    expect(town.order(placeLots("house_lot", 6, 5, 9, 6))).toEqual([]);
    overnight(town);
    expect(barleyAt(town, 2, 8)).toBe(GRAIN);
  });
});
