// The Council pays for deeds (decision D_council_pays_for_deeds; rule in sim-core
// systems/mission/steps.ts): each kind of step, that it is paid once, in the order of the list,
// on its own ledger line and with an event; what debt is for; and that mission 1 leaves no town
// without a way back. The towns are those of town.ts.
import { describe, expect, it } from "vitest";
import type { MissionDef, MissionSpec } from "@rc/content";
import { STEP_KINDS, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { SimView } from "../../packages/sim-core/src/index";
import { compileContent, missingTextKeys, rawBaseContent, textCatalogues } from "../../packages/content/src/index";
import { demolishArea, placeBuilding, placeLots, placeRoad } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_YEAR, buildingKind, content, foundTown, goodIndex, sandboxMission, strictMission, tierIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const BARLEY = goodIndex("barley");
const first = content.missions[0] as MissionSpec;
type Step = Record<string, unknown>;

/** The small town's mission with these steps, and a goal it does not meet in the tests' time. */
function mission(councilSteps: Step[], more: object = {}): MissionDef {
  return { ...strictMission(1500, "fair", tierIndex("mud_hut")), goals: [{ kind: "population", atLeast: 9999 }], councilSteps, ...more } as unknown as MissionDef;
}
const stepsLine = (view: SimView): number => view.ledger().lines.find((entry) => entry.line === "ledger.steps")?.thisYear ?? Number.NaN;
/** Plays tick by tick until something holds; a town in which it never does fails the test instead of running for ever. */
function until(town: Town, holds: () => boolean, years = 2): void {
  const end = town.view.tick + years * TICKS_PER_YEAR;
  while (!holds()) {
    if (town.view.tick >= end) throw new Error(`test: not reached in ${String(years)} years`);
    town.run(town.view.tick + 1);
  }
}
const bare = (def: MissionDef): Town => townOf(createSim(content, valley(20, 6, 14), def, 11));

describe("the conditions of the steps", () => {
  it("people: paid in the first tick in which so many live here, on its own ledger line, with an event", () => {
    const town = foundTown(mission([{ kind: "population", atLeast: 20, rings: 70 }]));
    const before = town.view.funds;
    while (town.view.city().population < 20) {
      expect(town.eventsOf("councilStepPaid")).toEqual([]);
      town.run(town.view.tick + 1);
    }
    expect(town.eventsOf("councilStepPaid")).toEqual([
      { kind: "councilStepPaid", step: 0, condition: "population", good: -1, tier: -1, target: 20, amount: 70, funds: before + 70, tick: town.view.tick - 1 },
    ]);
    expect([town.view.funds, stepsLine(town.view)]).toEqual([before + 70, 70]);
    expect(town.view.ledger().thisYearTotal).toBe(town.view.funds - town.view.start.startFunds);
    expect(town.view.mission.councilSteps()).toMatchObject([{ condition: "population", target: 20, rings: 70, paid: true, open: false }]);
    // It is not one of the Council's gifts: those are told with a reason of their own.
    expect(town.eventsOf("councilGift")).toEqual([]);
  });

  it("people with water: a town of the same size without a well is not paid", () => {
    const steps = [{ kind: "watered", atLeast: 5, rings: 40 }];
    const wet = foundTown(mission(steps));
    const dry = foundTown(mission(steps));
    expect(dry.order(demolishArea(12, 4, 12, 4), demolishArea(12, 10, 12, 10))).toEqual([]);
    for (const town of [wet, dry]) until(town, () => town.view.city().population >= 5);
    expect(wet.eventsOf("councilStepPaid").length).toBe(1);
    expect(dry.eventsOf("councilStepPaid")).toEqual([]);
    expect(dry.view.mission.councilSteps()[0]).toMatchObject({ current: 0, paid: false, open: true });
  });

  it("units in store: the Council's own grain does not reach the step, the harvest does", () => {
    const town = foundTown(mission([{ kind: "stock", good: BARLEY, atLeast: 30, rings: 90 }], { councilGrain: 20 }));
    // The granary has the gift on the second day; the harvest is cut in the fifth month after the flood.
    town.run(TICKS_PER_DAY * 3);
    expect(town.eventsOf("councilGrain").length).toBe(1);
    expect(town.eventsOf("councilStepPaid")).toEqual([]);
    while (town.eventsOf("councilStepPaid").length === 0 && town.view.tick < 2 * TICKS_PER_YEAR) town.run(town.view.tick + TICKS_PER_DAY);
    const [paid] = town.eventsOf("councilStepPaid");
    expect(paid).toMatchObject({ condition: "stock", good: BARLEY, target: 30, amount: 90 });
    expect(town.eventsOf("plotHarvested").some((cut) => cut.tick <= (paid?.tick ?? 0))).toBe(true);
  });

  it("days without a fire: counted only while somebody lives here, and set back by a fire", () => {
    const steps = [{ kind: "fire_free_days", days: 12, residents: 5, rings: 25 }];
    const empty = bare(mission(steps));
    empty.run(TICKS_PER_DAY * 20);
    expect(empty.view.mission.councilSteps()[0]).toMatchObject({ current: 0, residents: 5, target: 12 });
    const town = foundTown(mission(steps));
    until(town, () => town.view.city().population > 0);
    const settled = Math.trunc((town.view.tick - 1) / TICKS_PER_DAY);
    until(town, () => town.eventsOf("councilStepPaid").length > 0);
    expect(town.eventsOf("councilStepPaid")[0]).toMatchObject({ condition: "fire_free_days", target: 12, amount: 25 });
    expect(Math.trunc((town.view.tick - 1) / TICKS_PER_DAY)).toBe(settled + 12);
    // A fire sets the count back. The post goes and every building stands at the cap, so one of them soon burns.
    expect(town.order(demolishArea(4, 6, 4, 6))).toEqual([]);
    const doc = town.sim.serialize();
    const dusty = townOf(loadSim(content, { ...doc, buildings: { ...doc.buildings, columns: { ...doc.buildings.columns, fireRisk: new Uint8Array(doc.buildings.slots).fill(content.risk.eventAt) } } }));
    const days = (): number => dusty.view.mission.councilSteps()[0]?.current ?? -1;
    expect(days()).toBeGreaterThanOrEqual(12);
    until(dusty, () => dusty.eventsOf("fireStarted").length > 0, 1);
    expect(days()).toBe(0);
  });
});

describe("how steps are paid", () => {
  it("once each, whatever the town does afterwards, and a loaded city remembers", () => {
    const town = foundTown(mission([{ kind: "population", atLeast: 10, rings: 70 }]));
    until(town, () => town.eventsOf("councilStepPaid").length > 0);
    // Everybody leaves with their houses, and new lots fill again.
    expect(town.order(demolishArea(6, 5, 17, 6), demolishArea(6, 8, 17, 9))).toEqual([]);
    expect(town.view.city().population).toBe(0);
    const loaded = townOf(loadSim(content, town.sim.serialize()));
    expect(loaded.sim.hash()).toBe(town.sim.hash());
    for (const again of [town, loaded]) {
      expect(again.order(placeLots("house_lot", 6, 5, 17, 6))).toEqual([]);
      again.run(again.view.tick + TICKS_PER_YEAR);
      expect(again.view.city().population).toBeGreaterThan(10);
      expect(stepsLine(again.view) + (again.view.ledger().lines.find((entry) => entry.line === "ledger.steps")?.lastYear ?? 0)).toBe(70);
    }
    expect(town.eventsOf("councilStepPaid").length).toBe(1);
    expect(loaded.eventsOf("councilStepPaid")).toEqual([]);
  });

  it("several in one tick in the order of the list, and a later one before an earlier one", () => {
    const town = foundTown(mission([
      { kind: "population", atLeast: 9000, rings: 1 }, { kind: "population", atLeast: 5, rings: 2 }, { kind: "watered", atLeast: 5, rings: 3 }, { kind: "population", atLeast: 5, rings: 4 },
    ]));
    until(town, () => town.eventsOf("councilStepPaid").length >= 3);
    const paid = town.eventsOf("councilStepPaid");
    expect(paid.map((event) => event.step)).toEqual([1, 2, 3]);
    expect(new Set(paid.map((event) => event.tick)).size).toBe(1);
    expect(paid.map((event) => event.funds)).toEqual([2, 5, 9].map((sum) => (paid[0]?.funds ?? 0) - 2 + sum));
    expect(town.view.mission.councilSteps().map((step) => step.open)).toEqual([true, false, false, false]);
  });

  it("the step of the victory's own tick is still paid; after the victory none is", () => {
    const steps = [{ kind: "population", atLeast: 10, rings: 5 }, { kind: "population", atLeast: 20, rings: 6 }];
    const town = foundTown(mission(steps, { goals: [{ kind: "population", atLeast: 10 }] }));
    until(town, () => town.view.mission.status !== "playing");
    expect(town.eventsOf("councilStepPaid").map((event) => event.amount)).toEqual([5]);
    expect(town.order({ kind: "continueMission", choice: "stayAndGovern" })).toEqual([]);
    town.run(town.view.tick + TICKS_PER_YEAR);
    expect(town.view.city().population).toBeGreaterThanOrEqual(20);
    expect(town.eventsOf("councilStepPaid").length).toBe(1);
    expect(town.view.mission.councilSteps()[1]).toMatchObject({ paid: false, open: false });
  });

  it("a mission may leave the list empty or out, and a sandbox city has none", () => {
    for (const def of [mission([]), strictMission(1500), { ...sandboxMission("fair"), councilSteps: [{ kind: "population", atLeast: 1, rings: 9 }] } as unknown as MissionDef]) {
      const town = foundTown(def);
      town.run(TICKS_PER_DAY * 60);
      expect(town.view.city().population).toBeGreaterThan(0);
      expect([town.view.mission.councilSteps(), town.eventsOf("councilStepPaid")]).toEqual([[], []]);
    }
  });
});

describe("steps in a mission file", () => {
  const withTreasury = (change: object): unknown[] => rawBaseContent.missions.map((file) => {
    const doc = file as { treasury: object };
    return { ...doc, treasury: { ...doc.treasury, ...change } };
  });
  const compiled = (change: object) => () => compileContent({ ...rawBaseContent, missions: withTreasury(change) });

  it("are checked: the kinds are a fixed set, the Council's grain earns nothing, and debt is for allowed buildings", () => {
    expect(compiled({ steps: [] })().missions[0]?.councilSteps).toEqual([]);
    expect(compiled({ debtOnlyFor: null, debtLimit: null, rescueGift: null })().missions[0]).toMatchObject({ debtOnlyFor: null, debtLimit: null, rescueGift: null });
    expect(compiled({ steps: [{ kind: "mood", atLeast: 5, rings: 5 }] })).toThrow(/steps/);
    expect(compiled({ steps: [{ kind: "population", atLeast: 0, rings: 5 }] })).toThrow(/atLeast/);
    expect(compiled({ steps: [{ kind: "population", atLeast: 5, rings: 0 }] })).toThrow(/rings/);
    expect(compiled({ steps: [{ kind: "stock", good: "barley", atLeast: first.councilGrain, rings: 5 }] })).toThrow(/grain/);
    expect(compiled({ steps: [{ kind: "stock", good: "barley", atLeast: first.councilGrain + 1, rings: 5 }] })).not.toThrow();
    expect(compiled({ debtOnlyFor: ["well", "kiln_of_nowhere"] })).toThrow(/debtOnlyFor/);
  });

  it("have a text for every kind in both catalogues", () => {
    const keys = ["council.next.none", ...STEP_KINDS.flatMap((kind) => [`council.next.${kind}`, `herald.council.step.${kind}`, `book.fig.deed.${kind}`])];
    expect(missingTextKeys(textCatalogues.ru, keys)).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, keys)).toEqual([]);
  });
});

describe("mission 1: the purse and the way back", () => {
  const cost = (id: string): number => buildingKind(id).cost;
  const path = content.roads[first.allowedRoads[0] ?? 0]?.cost ?? 0;

  it("gives as much as before in all, in portions: a third at the start and the rest for deeds", () => {
    const deeds = first.councilSteps.reduce((sum, step) => sum + step.rings, 0);
    expect([first.startFunds, deeds, first.startFunds + deeds]).toEqual([500, 1000, 1500]);
    // The first step needs no more than the first purse: two lots, a well and a street of 100 tiles.
    expect(2 * cost("house_lot") + cost("well") + 100 * path).toBeLessThanOrEqual(first.startFunds);
  });

  it("lends for water and food only, which is what the texts say", () => {
    const kinds = (first.debtOnlyFor ?? []).map((index) => content.buildings[index]);
    expect(kinds.every((kind) => kind !== undefined && (kind.water !== null || kind.plot !== null || kind.storage !== null || kind.vendor !== null))).toBe(true);
    const others = first.allowedBuildings.filter((index) => !(first.debtOnlyFor ?? []).includes(index)).map((index) => content.buildings[index]?.id).sort();
    expect(others).toEqual(["house_lot", "watch_post"]);
    // Its limit carries a granary with a well, or a stall and a plot beside them on another day.
    expect(-(first.debtLimit ?? 0)).toBe(cost("granary") + cost("well"));
  });

  it("refuses a road, a lot and a post below zero, and lets a well go down to the limit", () => {
    const debtOnlyFor = first.debtOnlyFor;
    const town = bare(mission([], { startFunds: 60, debtLimit: -30, debtOnlyFor, rescueGift: 0 }));
    expect(town.order(placeRoad("road_dirt", [0, 7], [19, 7]))).toEqual([]);
    expect(town.view.funds).toBe(0);
    expect([town.view.spendable("well"), town.view.spendable("house_lot"), town.view.spendable(null)]).toEqual([30, 0, 0]);
    expect(town.order(placeRoad("road_dirt", [0, 8], [0, 8]))).toEqual(["reject.funds.short"]);
    expect(town.order(placeLots("house_lot", 2, 5, 3, 6))).toEqual(["reject.funds.short"]);
    expect(town.order(placeBuilding("watch_post", 6, 6))).toEqual(["reject.funds.short"]);
    expect(town.order(placeBuilding("well", 15, 5))).toEqual([]);
    expect(town.view.funds).toBe(-cost("well"));
    expect(town.order(placeBuilding("well", 17, 5))).toEqual(["reject.funds.short"]);
    // The terms are the city's own state: a loaded one keeps them.
    const loaded = townOf(loadSim(content, town.sim.serialize()));
    expect(loaded.sim.hash()).toBe(town.sim.hash());
    expect(loaded.order(placeRoad("road_dirt", [0, 8], [0, 8]))).toEqual(["reject.funds.short"]);
    expect([loaded.view.spendable("well"), loaded.view.mission.debtSelective]).toEqual([10, true]);
  });

  it("no town is stuck: an allowance alone reaches the cheapest step, from the deepest debt as well", () => {
    // What the cheapest step asks for from nothing: people enough for the step, with a well.
    const step = first.councilSteps.find((entry) => entry.kind === "watered");
    if (step === undefined || step.kind !== "watered") throw new Error("test: mission 1 pays for water");
    const lots = Math.ceil(step.atLeast / (content.housing.tiers[0]?.capacity ?? 1));
    const needed = lots * cost("house_lot") + cost("well") + 15 * path;
    expect(needed).toBeLessThanOrEqual(first.yearlyAllowance);
    // Debt is spent on water and food, so a town at the limit has a well already: it needs lots.
    expect(first.yearlyAllowance + (first.debtLimit ?? 0)).toBeGreaterThanOrEqual(lots * cost("house_lot"));
  });

  it("a purse wasted on paths comes back: the allowance builds two lots and a well, and the first step pays", () => {
    const def = { ...first, ...strictMission(60, "fair", tierIndex("mud_hut")), startFunds: 60, goals: [{ kind: "population", atLeast: 9999 }] } as unknown as MissionDef;
    const town = bare(def);
    expect(town.order(placeRoad("road_dirt", [0, 7], [19, 7]))).toEqual([]);
    expect(town.view.funds).toBe(0);
    until(town, () => town.view.funds > 0);
    expect(town.eventsOf("councilGift")).toMatchObject([{ reason: "council.gift.allowance", amount: first.yearlyAllowance }]);
    expect(town.order(placeLots("house_lot", 12, 5, 15, 6), placeBuilding("well", 14, 4))).toEqual([]);
    until(town, () => town.eventsOf("councilStepPaid").length > 0, 1);
    expect(town.eventsOf("councilStepPaid")[0]).toMatchObject({ condition: "watered", target: 10 });
  });
});
