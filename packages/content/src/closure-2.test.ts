// TR-09 v2 (roadmap M2-03): the economy closure of data set 2 and mission 2. Food as in v1,
// then workshops (B), the mission's own food, houses and goods, and its money, which is told
// and not judged. Mission 1's own lines stay in closure.test.ts. Run both with
// `pnpm --filter @rc/content closure`.
import { describe, expect, it } from "vitest";
import { closureLines, compileContent } from "./index";
import type { ClosureLine, RawContent } from "./index";
import { loadMission2Content, rawMission2Content } from "./mission2";

type Json = Record<string, unknown>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Data set 2 with one document changed (the last file of a list of files: set 2's own). */
function altered(key: keyof RawContent, change: (doc: Json) => void): RawContent {
  const value = rawMission2Content[key];
  if (Array.isArray(value)) {
    const files = clone(value as unknown[]);
    change(files[files.length - 1] as Json);
    return { ...rawMission2Content, [key]: files };
  }
  const doc = clone(value as Json);
  change(doc);
  return { ...rawMission2Content, [key]: doc };
}

const entry = (doc: Json, id: string, list = "kinds"): Json => (doc[list] as Json[]).find((k) => k["id"] === id) as Json;
const recipeOf = (doc: Json, id: string): Json => ((entry(doc, id)["producer"] as Json)["recipes"] as Json[])[0] as Json;
const planned = (doc: Json, id: string): Json => ((doc["referencePlan"] as Json)["buildings"] as Json[]).find((b) => b["building"] === id) as Json;
const failed = (raw: RawContent): string[] => closureLines(compileContent(raw)).filter((l) => !l.pass).map((l) => `${l.id} ${l.subject}`);

/** A producer of food the year round, as missions 3 and 5 will bring: `units` every 4 days from `workers` hands. */
const jetty = (workers: number, units: number): RawContent => altered("buildingRules", (doc) => {
  (doc["kinds"] as Json[]).push({
    id: "test_jetty", nameKey: "building.test_jetty.name", footprint: { w: 2, h: 2 }, role: "producer", cost: 55, workers, sector: "water_food",
    roadAccess: { rule: "adjacent" },
    producer: { recipes: [{ cycleDays: 4, inputs: [], output: { good: "fish", units } }], inputRoom: 0, outputRoom: 24, carter: "carter", carters: 1 },
  });
});

const M2 = "m02_clay_and_reed";

describe("TR-09 v2: economy closure of data set 2 (PRD 8.10, campaign-mechanics.md 6.3)", () => {
  const lines = closureLines(loadMission2Content());
  const find = (id: string, subject?: string): ClosureLine => {
    const found = lines.find((l) => l.id === id && (subject === undefined || l.subject === subject));
    if (found === undefined) throw new Error(`test: no closure line ${id} ${subject ?? ""}`);
    return found;
  };

  it("prints the table", () => {
    const out = (globalThis as { console?: { log(text: string): void } }).console;
    for (const l of lines) out?.log(`${l.reported === true ? "told" : l.pass ? "ok  " : "FAIL"} ${l.id.padEnd(5)} ${l.subject.padEnd(26)} ${l.detail}`);
    expect(lines.map((l) => l.id)).toEqual([
      "A1", "A2", "A3", "A4", "A5", "A6", "B1", "B2", "B3", "B5", "B2", "B3", "B5", "A7", "A8", "SHARE", "B6", "B6", "C1", "C4", "HANDS", "C3", "TIERS",
    ]);
  });

  it("every judged line closes, and only the money and the idle hands are told instead", () => {
    expect(lines.filter((l) => !l.pass).map((l) => `${l.id} ${l.subject}: ${l.detail}`)).toEqual([]);
    expect(lines.filter((l) => l.reported === true).map((l) => l.id)).toEqual(["C1", "C4", "HANDS", "C3"]);
  });

  it("one workshop supplies at least 300 residents with its good", () => {
    expect(find("B1").values).toEqual({ usedPerResidentYearX100: 25 });
    for (const workshop of ["basket_weaver:baskets", "kiln:pottery"]) {
      expect(find("B2", workshop).values).toEqual({ made: 120 });
      expect(find("B3", workshop).values).toMatchObject({ residentsSupplied: 480, bound: 300 });
    }
    expect(find("B5", "basket_weaver:reeds").values).toEqual({ taken: 120, onePerSource: 120 });
    expect(find("B5", "kiln:clay").values).toEqual({ taken: 120, onePerSource: 120 });
  });

  it("mission 2 eats, lives and stores what its plan gives", () => {
    // Ten plots, not the nine of the first sum: 9 give 603 against 600 eaten, and nothing for a bad year.
    expect(find("A7").values).toEqual({ population: 600, places: 605, produced: 670, eaten: 600, surplus: 70, stockGoal: 0, foodRoom: 1200 });
    expect(find("SHARE").values).toEqual({ places: 154, residents: 150 });
    expect(find("B6", `${M2}:baskets`).values).toEqual({ residents: 605, need: 152, made: 240, over: 88 });
    expect(find("B6", `${M2}:pottery`).values).toEqual({ residents: 154, need: 39, made: 120, over: 81 });
    expect(find("TIERS").values).toEqual({ tiersChecked: 4, waterLevel: 2, foodKinds: 1, unmet: 0 });
  });

  it("tells the finished town's money", () => {
    expect(find("C1").values).toMatchObject({ tax: 3179, wagesOfWholeWorkforce: 1552 });
    expect(find("C4").values).toEqual({ chain: 275, floor: 300 });
    expect(find("C3").values["startFunds"]).toBe(800);
    expect(find("C3").values["deeds"]).toBe(900);
  });

  it("an unchanged copy of the data still closes, and a steady food source joins line A6", () => {
    expect(failed(altered("town", () => undefined))).toEqual([]);
    const added = closureLines(compileContent(jetty(5, 2))).find((l) => l.subject === "test_jetty:fish");
    expect(added).toMatchObject({ id: "A6", pass: true, values: { unitsPerWorkerYearX100: 2400, boundX100: 800 } });
  });
});

describe("TR-09 v2 negative tests: one deliberately broken value makes a line fail", () => {
  const mission = (change: (doc: Json) => void) => altered("missions", change);
  const kinds = (change: (doc: Json) => void) => altered("buildingRules", change);
  const cases: Record<string, [RawContent, string[]]> = {
    // A cycle twice as long: a weaver supplies 240 residents, and a camp still feeds it.
    "weaver's cycle 4 -> 8 days": [kinds((doc) => { recipeOf(doc, "basket_weaver")["cycleDays"] = 8; }), ["B3 basket_weaver:baskets", `B6 ${M2}:baskets`]],
    // A slow camp: one no longer keeps a weaver going, and two no longer bring the reeds the town needs.
    "reed camp's cycle 4 -> 8 days": [kinds((doc) => { recipeOf(doc, "reed_camp")["cycleDays"] = 8; }), ["B5 basket_weaver:reeds", `B6 ${M2}:baskets`]],
    // Houses use four times as much of each good.
    "one good serves 40 -> 10 residents a month": [altered("housing", (doc) => { (doc["consumption"] as Json)["goodResidentsPerUnitMonth"] = 10; }),
      ["B3 basket_weaver:baskets", "B3 kiln:pottery", `B6 ${M2}:baskets`, `B6 ${M2}:pottery`]],
    // The bound is data.
    "bound 300 -> 500 residents per workshop": [altered("closureTown", (doc) => { doc["minResidentsPerWorkshop"] = 500; }), ["B3 basket_weaver:baskets", "B3 kiln:pottery"]],
    // A steady source with too many hands: 60 units a year from 9 of them.
    "a jetty of 9 hands and 1 unit a cycle": [jetty(9, 1), ["A6 test_jetty:fish"]],
    // Eight plots leave a tenth of the town hungry; nine would close with three units over.
    "plots 10 -> 8": [mission((doc) => { (((doc["referencePlan"] as Json)["plots"] as Json[])[0] as Json)["count"] = 8; }), [`A7 ${M2}`]],
    // One granary cannot take the harvest of ten plots.
    "granaries 2 -> 1": [mission((doc) => { planned(doc, "granary")["count"] = 1; }), [`A7 ${M2}`]],
    // One weaver supplies 480 of 605 residents.
    "weavers 2 -> 1": [mission((doc) => { planned(doc, "basket_weaver")["count"] = 1; }), [`B6 ${M2}:baskets`]],
    // Ten courtyard houses hold 140 of the 150 the goal asks for (and one place less in all than it needs).
    "better houses 11 -> 10": [mission((doc) => { (((doc["referencePlan"] as Json)["housing"] as Json)["better"] as Json)["lots"] = 10; }), [`SHARE ${M2}`]],
    // Without the water carriers no house reaches tier 4. The knot that needs them has to go too.
    "no carriers' station": [mission((doc) => {
      for (const list of [doc, doc["treasury"] as Json]) for (const key of ["allowedBuildings", "debtOnlyFor"]) if (list[key] !== undefined) list[key] = (list[key] as string[]).filter((id) => id !== "carrier_station");
      const plan = doc["referencePlan"] as Json;
      plan["buildings"] = (plan["buildings"] as Json[]).filter((b) => b["building"] !== "carrier_station");
      doc["knots"] = (doc["knots"] as string[]).filter((id) => id !== "clean_cups");
    }), [`TIERS ${M2}`]],
    // Without clay there are no pots.
    "no clay pit": [mission((doc) => {
      doc["allowedBuildings"] = (doc["allowedBuildings"] as string[]).filter((id) => id !== "clay_pit");
      const plan = doc["referencePlan"] as Json;
      plan["buildings"] = (plan["buildings"] as Json[]).filter((b) => b["building"] !== "clay_pit");
    }), [`B6 ${M2}:pottery`, `TIERS ${M2}`]],
    // Without gardens and palms nothing lifts a street to the desirability of tier 4.
    "no gardens": [mission((doc) => {
      doc["allowedBuildings"] = (doc["allowedBuildings"] as string[]).filter((id) => id !== "garden_bed" && id !== "palm_row");
      const plan = doc["referencePlan"] as Json;
      plan["buildings"] = (plan["buildings"] as Json[]).filter((b) => b["building"] !== "garden_bed");
    }), [`TIERS ${M2}`]],
  };

  for (const [name, [raw, expected]] of Object.entries(cases)) {
    it(name, () => {
      expect(failed(raw)).toEqual(expected);
    });
  }

  it("money never fails the test: a purse of nothing is told", () => {
    const poor = mission((doc) => { (doc["start"] as Json)["funds"] = 0; (doc["treasury"] as Json)["steps"] = []; delete doc["hallFrom"]; });
    expect(failed(poor)).toEqual([]);
    expect(closureLines(compileContent(poor)).find((l) => l.id === "C3")).toMatchObject({ reported: true, values: { startFunds: 0, deeds: 0 } });
  });
});
