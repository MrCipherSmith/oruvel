// TR-09, economy closure test v1 (tier 1, content test). It recomputes PRD 8.10 from the data
// files and fails when a line stops closing. Run alone with `pnpm --filter @rc/content closure`.
//
// v1 covers what data set 1 holds: lines A1 to A8 (food, for the flood plot and mission 1),
// C3 (mission 1's purse) and the rule that every housing tier a mission reaches can be
// served with that mission's buildings. A9, A10 and lines B to F join as their data arrives.
import { describe, expect, it } from "vitest";
import { closureLines, compileContent, loadBaseContent, rawBaseContent } from "./index";
import type { ClosureLine, RawContent } from "./index";

type Json = Record<string, unknown>;

/** A deep copy of a JSON document. */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The shipped data with one document changed (the first file of a list of files). */
function altered(key: keyof RawContent, change: (doc: Json) => void): RawContent {
  const value = rawBaseContent[key];
  if (Array.isArray(value)) {
    const files = clone(value as unknown[]);
    change(files[0] as Json);
    return { ...rawBaseContent, [key]: files };
  }
  const doc = clone(value as Json);
  change(doc);
  return { ...rawBaseContent, [key]: doc };
}

const entry = (doc: Json, id: string, list = "kinds"): Json => (doc[list] as Json[]).find((k) => k["id"] === id) as Json;
const plotOf = (doc: Json): Json => entry(doc, "flood_plot")["plot"] as Json;
const failed = (raw: RawContent): string[] => closureLines(compileContent(raw)).filter((l) => !l.pass).map((l) => l.id);

describe("TR-09 economy closure (PRD 8.10)", () => {
  const lines = closureLines(loadBaseContent());
  const find = (id: string): ClosureLine => {
    const found = lines.find((l) => l.id === id);
    if (found === undefined) throw new Error(`test: no closure line ${id}`);
    return found;
  };

  it("prints the table", () => {
    // This package is compiled without DOM or Node types, so the console is reached by shape.
    const out = (globalThis as { console?: { log(text: string): void } }).console;
    for (const l of lines) out?.log(`${l.pass ? "ok  " : "FAIL"} ${l.id.padEnd(5)} ${l.subject.padEnd(18)} ${l.detail}`);
    expect(lines.map((l) => l.id)).toEqual(["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "C3", "TIERS"]);
  });

  it("every line closes on the shipped data", () => {
    expect(lines.filter((l) => !l.pass).map((l) => `${l.id} ${l.subject}: ${l.detail}`)).toEqual([]);
  });

  it("recomputes the figures of PRD 8.10", () => {
    // A1: a resident eats 1 unit a year.
    expect(find("A1").values).toEqual({ eatenPerResidentYearX100: 100 });
    // A2: a 4x4 flood plot at 70% fertility yields 67 units.
    expect(find("A2").values).toEqual({ tiles: 16, harvest: 67 });
    // A3: it employs 4 field hands for 5 of 10 months.
    expect(find("A3").values).toEqual({ hands: 4, jobMonths: 5, months: 10 });
    // A4: 67 residents supply about 21 workers.
    expect(find("A4").values).toEqual({ eaters: 67, workforcePercent: 31, workersSupplied: 21 });
    // A5: the plot uses 19% of its eaters' labour, and feeds 5.19 times its staffing residents.
    expect(find("A5").values).toMatchObject({ labourSharePercent: 19, eatersPerStaffingResidentX100: 519, boundX100: 300 });
    // A6: a plot gives about 17 units per worker a year.
    expect(find("A6").values).toMatchObject({ unitsPerWorkerYearX100: 1675, boundX100: 800 });
    // A7: 5 plots give 335 (the PRD's 336 before each plot's harvest is rounded down) against 250 eaten.
    expect(find("A7").values).toEqual({ population: 250, places: 256, produced: 335, eaten: 250, surplus: 85, stockGoal: 60, foodRoom: 600 });
    // A8: 20 field hands + 6 granary + 4 (two stalls) + 6 (two watch posts) = 36 jobs; workforce about 76.
    expect(find("A8").values).toEqual({ jobs: 36, fieldHands: 20, workforce: 75, workforceAtPlanTier: 77 });
    // C3: what the Council gives without fail covers about 910 of building: 500 rings at the
    // start and 900 for deeds (the 100 for a year without a fire are not counted on).
    expect(find("C3").values).toMatchObject({ cost: 910, startFunds: 500, deeds: 900 });
    expect(find("TIERS").values).toEqual({ tiersChecked: 2, waterLevel: 1, foodKinds: 1, unmet: 0 });
  });

  it("an unchanged copy of the data still closes", () => {
    expect(failed(altered("housing", () => undefined))).toEqual([]);
    expect(failed(altered("buildingRules", () => undefined))).toEqual([]);
  });
});

describe("TR-09 negative tests: one deliberately broken value makes a line fail", () => {
  const cases: Record<string, [RawContent, string[]]> = {
    // Barley yields 2 a tile instead of 6: a plot no longer feeds the people who work it.
    "flood plot yield 6 -> 2": [altered("buildingRules", (doc) => { ((plotOf(doc)["crops"] as Json[])[0] as Json)["yieldPerTile"] = 2; }), ["A5", "A6", "A7"]],
    // One field hand per tile: the plot takes all the labour of its eaters.
    "tiles per field hand 4 -> 1": [altered("buildingRules", (doc) => { plotOf(doc)["tilesPerWorker"] = 1; }), ["A5", "A6", "A8"]],
    // Residents eat five times as much: one harvest feeds a fifth of the people.
    "one food unit feeds 10 -> 2 residents a month": [altered("housing", (doc) => { (doc["consumption"] as Json)["foodResidentsPerUnitMonth"] = 2; }), ["A5", "A6", "A7"]],
    // A mud hut's workforce share falls to 5%: 67 eaters supply 3 workers for 4 hands.
    "mud hut workforce 31% -> 5%": [altered("housing", (doc) => { entry(doc, "mud_hut", "tiers")["workforcePercent"] = 5; }), ["A4", "A5", "A8"]],
    // The goal asks for more people than the reference plan feeds and houses.
    "goal population 250 -> 400": [altered("missions", (doc) => { ((doc["goals"] as Json[])[0] as Json)["atLeast"] = 400; }), ["A7"]],
    // A stock goal larger than a year's surplus.
    "goal stock 60 -> 100": [altered("missions", (doc) => { ((doc["goals"] as Json[])[1] as Json)["atLeast"] = 100; }), ["A7"]],
    // A granary too small for one harvest.
    "granary room 600 -> 300": [altered("buildingRules", (doc) => { (entry(doc, "granary")["storage"] as Json)["capacity"] = 300; }), ["A7"]],
    // A granary that needs most of the town to run it.
    "granary workers 6 -> 60": [altered("buildingRules", (doc) => { entry(doc, "granary")["workers"] = 60; }), ["A8"]],
    // The plot ties its hands from the first month to the last: no seasonal hands are left for the works.
    "plot season greening..sickle -> swell..dust": [altered("buildingRules", (doc) => { plotOf(doc)["growSeason"] = "swell"; plotOf(doc)["harvestMonth"] = "dust"; }), ["A3"]],
    // A purse that with all its deeds is smaller than the plan.
    "starting funds 500 -> 0": [altered("missions", (doc) => { (doc["start"] as Json)["funds"] = 0; }), ["C3"]],
    // No pay for deeds: the starting purse alone does not carry the plan.
    "no steps": [altered("missions", (doc) => { (doc["treasury"] as Json)["steps"] = []; }), ["C3"]],
    // A dear house lot: the plan no longer fits the purse.
    "house lot cost 10 -> 40": [altered("buildingRules", (doc) => { entry(doc, "house_lot")["cost"] = 40; }), ["C3"]],
    // The second tier asks for a second food kind, which mission 1 cannot give.
    "mud hut food kinds 1 -> 2": [altered("housing", (doc) => {
      for (const tier of doc["tiers"] as Json[]) if ((tier["foodKinds"] as number) < 2 && tier["id"] !== "reed_shelter") tier["foodKinds"] = 2;
    }), ["TIERS"]],
    // The second tier asks for carried water, which arrives in mission 2.
    "mud hut water level 1 -> 2": [altered("housing", (doc) => {
      for (const tier of doc["tiers"] as Json[]) if (tier["waterLevel"] === 1) tier["waterLevel"] = 2;
    }), ["TIERS"]],
    // Mission 1 lets houses rise to tier 3, which needs baskets and a healer.
    "mission 1 highest tier mud_hut -> brick_cottage": [altered("missions", (doc) => { doc["maxHousingTier"] = "brick_cottage"; }), ["TIERS"]],
    // The stall stops selling food: nothing reaches a larder.
    "food stall sells food -> crafted": [altered("buildingRules", (doc) => { (entry(doc, "food_stall")["vendor"] as Json)["sells"] = ["crafted"]; }), ["TIERS"]],
    // The bound itself is data: asking for 6 times instead of 3 fails a plot that gives 5.19.
    "closure bound 3 -> 6": [altered("closure", (doc) => { doc["minEatersPerStaffingResident"] = 6; }), ["A5"]],
    // A poorer typical year: at 40% fertility a plot feeds under 3 times its staffing residents
    // and the plan no longer feeds its town.
    "typical fertility 70% -> 40%": [altered("closure", (doc) => { doc["typicalFertilityPercent"] = 40; }), ["A5", "A7"]],
  };

  for (const [name, [raw, expected]] of Object.entries(cases)) {
    it(name, () => {
      expect(failed(raw)).toEqual(expected);
    });
  }
});
