// A grove grows for years before it gives, and then gives once a year whatever the river does
// (PRD FR-FARM-05; docs/planning/mission-5/core-needs.md, section 1). Mission 5 has them; here the kind
// is laid over mission 2's documents, so that its numbers do not follow that town's.
import { describe, expect, it } from "vitest";
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb, MissionDef } from "../../packages/content/src/index";
import { rawMission2Content } from "../../packages/content/src/mission2";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { STREET, bookkeeper, chainMap, goodOf } from "./chain-town";
import { placeBuilding, placeRoad, slotAt } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_YEAR, floodAlways, monthStart, strengthIndex, townOf } from "./town";
import type { Town } from "./town";

type Json = Record<string, unknown>;
const GROVE = { growsInMonth: "mudfoot", fullYearMonths: 8, bearsFromAge: 2, picksInMonth: "sickle", youngWorkers: 1 };
const kindWith = (grove: Json = {}, recipe: Json = {}, more: Json = {}): Json => ({
  id: "date_grove", nameKey: "building.date_grove.name", footprint: { w: 3, h: 2 }, role: "producer", cost: 50, workers: 3, sector: "water_food",
  roadAccess: { rule: "adjacent" }, placeOn: ["land"], needsGroundwater: true,
  producer: {
    recipes: [{ cycleDays: 240, inputs: [], output: { good: "dates", units: 36 }, ...recipe }], inputRoom: 0, outputRoom: 72, carter: "carter", carters: 1,
    grove: { ...GROVE, ...grove },
  },
  ...more,
});
const contentWith = (kind: Json): ContentDb => {
  const mission = rawMission2Content.missions[0] as Json;
  return compileContent({
    ...rawMission2Content, buildingRules: [...rawMission2Content.buildingRules, { _note: "test", kinds: [kind] }],
    missions: [{ ...mission, allowedBuildings: [...(mission["allowedBuildings"] as string[]), "date_grove"] }],
  });
};
const db = contentWith(kindWith());
/** A sandbox from the first day of a year on: every building with a road has its hands. */
const free = { ...(db.missions[0] as MissionDef), id: "town-sandbox", startFunds: undefined, startMonth: 0 } as unknown as MissionDef;

const AT = [20, 5] as const;
const grove = placeBuilding("date_grove", AT[0], AT[1]);
const start = (...more: Command[]): Town => {
  const town = townOf(createSim(db, chainMap(), free, 5), db);
  expect(town.order(placeRoad("road_dirt", [2, STREET], [33, STREET]), ...more)).toEqual([]);
  return town;
};
const slot = (town: Town): number => slotAt(town.view, AT[0], AT[1]);
const dates = (town: Town): number => town.view.buildings.stock(slot(town), goodOf("dates", db));
const answer = (town: Town) => town.view.buildings.producer(slot(town))?.grove ?? null;
/** Runs to the end of the first day of a month; years count from 1 as the player counts them. */
const toMonth = (town: Town, month: string, year: number): void => { town.run(monthStart(month, year - 1) + TICKS_PER_DAY); };
/** A town that plants its grove on the first day of a month. */
const planted = (month: string, year: number): Town => {
  const town = start();
  town.run(monthStart(month, year - 1));
  expect(town.order(grove)).toEqual([]);
  return town;
};

describe("a grove (FR-FARM-05)", () => {
  it("gives nothing at the first two harvests and a full year's dates at the third", () => {
    const town = planted("mudfoot", 2);
    toMonth(town, "sickle", 2);
    expect([dates(town), answer(town)]).toEqual([0, { age: 0, bears: false, nextMonth: 7, nextYear: 3 }]);
    toMonth(town, "sickle", 3);
    expect([dates(town), answer(town)?.age]).toEqual([0, 1]);
    toMonth(town, "sickle", 4);
    expect([dates(town), answer(town)]).toEqual([36, { age: 2, bears: true, nextMonth: 7, nextYear: 4 }]);
    // No store takes them here: they wait, and the next year's lie beside them.
    toMonth(town, "sickle", 5);
    expect(dates(town)).toBe(72);
  });

  it("does not count a year of which it stood less than eight months", () => {
    const town = planted("ear", 2);
    toMonth(town, "mudfoot", 3);
    expect(answer(town)?.age).toBe(0);
    toMonth(town, "mudfoot", 4);
    expect([answer(town)?.age, answer(town)?.nextYear]).toEqual([1, 4]);
  });

  it("asks for one hand while it is young and for three once it bears", () => {
    const town = planted("mudfoot", 1);
    const asked = (): number => town.view.buildings.workersNeeded(slot(town));
    expect(asked()).toBe(1);
    town.run(monthStart("mudfoot", 2) - 1);
    expect(asked()).toBe(1);
    town.run(monthStart("mudfoot", 2));
    expect(asked()).toBe(3);
  });

  it("gives half with half a year's work", () => {
    const town = planted("mudfoot", 1);
    toMonth(town, "sickle", 3);
    expect(dates(town)).toBe(36);
    const turn = (on: boolean): Command => ({ kind: "switchBuilding", x: AT[0], y: AT[1], on });
    town.run(monthStart("dust", 2));
    town.order(turn(false));
    town.run(monthStart("dust", 2) + TICKS_PER_YEAR / 2);
    town.order(turn(true));
    toMonth(town, "sickle", 4);
    expect(dates(town) - 36).toBe(18);
  });

  it("gives the same in a year of little water as in one of much", () => {
    const giving = ["meagre", "generous"].map((strength) => {
      const town = townOf(createSim(db, chainMap(), { ...free, ...floodAlways(strength) } as unknown as MissionDef, 5), db);
      expect(town.order(placeRoad("road_dirt", [2, STREET], [33, STREET]), grove)).toEqual([]);
      toMonth(town, "sickle", 3);
      return [town.view.flood.strength, dates(town)];
    });
    expect(giving).toEqual([[strengthIndex("meagre"), 36], [strengthIndex("generous"), 36]]);
  });

  it("has all of its dates carried to a granary, and the book of goods agrees", () => {
    const town = start(grove, placeBuilding("granary", 14, 8));
    const book = bookkeeper(town, db);
    book.run(monthStart("dust", 2));
    const store = slotAt(town.view, 14, 8);
    expect([dates(town), town.view.buildings.stock(store, goodOf("dates", db)), book.sum.made[goodOf("dates", db)]]).toEqual([0, 36, 36]);
  });

  it("stands only where groundwater lies", () => {
    // In a sandbox groundwater is not asked for: a town with a purse.
    const town = townOf(createSim(db, chainMap(), { ...free, id: "town-strict", startFunds: 1000 } as unknown as MissionDef, 5), db);
    // The plain begins at column 34, and groundwater lies up to `reach` tiles from it: under all three columns, then under two.
    const last = 34 - db.flood.groundwaterDistance;
    expect(town.view.canPlaceBuilding("date_grove", last, AT[1])).toBeNull();
    expect(town.view.canPlaceBuilding("date_grove", last - 1, AT[1])).toBe("reject.building.groundwater");
  });

  it("has no walls that wear, and can burn", () => {
    const kind = db.buildings.findIndex(({ id }) => id === "date_grove");
    expect(db.townRisk?.wear.risePerMonth[kind]).toBe(0);
    expect(db.townRisk?.wear.risePerMonth[db.buildings.findIndex(({ id }) => id === "kiln")]).toBeGreaterThan(0);
    const burning = contentWith(kindWith({}, {}, { fireRisePerMonth: 2 }));
    expect(burning.buildings.find(({ id }) => id === "date_grove")?.fireRisePerMonth).toBe(2);
  });

  it("goes on the same from a save, in whatever month it was made", () => {
    const town = planted("mudfoot", 1);
    town.run(monthStart("stalk", 2) + 17);
    const again = townOf(loadSim(db, town.sim.serialize(), chainMap()), db);
    for (const one of [town, again]) toMonth(one, "thresh", 3);
    expect(again.sim.hash()).toBe(town.sim.hash());
    expect(dates(again)).toBe(36);
  });
});

describe("the sheet of a grove", () => {
  it("refuses a cycle that is not a year, an input, and a crew that the young one does not divide", () => {
    expect(() => contentWith(kindWith({}, { cycleDays: 120 }))).toThrow("whole year");
    expect(() => contentWith(kindWith({ youngWorkers: 2 }))).toThrow("multiple");
    expect(() => contentWith(kindWith({ picksInMonth: "noon" }))).toThrow("unknown month");
  });
});
