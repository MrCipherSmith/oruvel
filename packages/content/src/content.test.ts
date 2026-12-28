import { describe, expect, it } from "vitest";
import {
  ContentError, compileContent, contentTextKeys, loadBaseContent, missingTextKeys, rawBaseContent,
  textCatalogues,
} from "./index";
import type { RawContent } from "./index";

type Json = Record<string, unknown>;

/** A deep copy of a JSON document. */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
type DocKey = keyof RawContent;

/** Every raw document of the shipped set, with a name for messages. */
function documents(raw: RawContent): { name: string; doc: Json }[] {
  const list: { name: string; doc: Json }[] = [];
  for (const key of Object.keys(raw) as DocKey[]) {
    const value = raw[key];
    if (Array.isArray(value)) value.forEach((doc, i) => list.push({ name: `${key}[${String(i)}]`, doc: doc as Json }));
    else list.push({ name: key, doc: value as Json });
  }
  return list;
}

/**
 * The shipped data with one document changed. `key` names the document (the first file of
 * a list of files); `change` edits a deep copy of it.
 */
function altered(key: DocKey, change: (doc: Json) => void): RawContent {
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

/** The entry of `doc[list]` (default "kinds") whose id is `id`. */
function entry(doc: Json, id: string, list = "kinds"): Json {
  const found = (doc[list] as Json[]).find((k) => k["id"] === id);
  if (found === undefined) throw new Error(`test: no entry "${id}"`);
  return found;
}

describe("shipped content", () => {
  const content = loadBaseContent();

  it("compiles and keeps table order as index order", () => {
    expect(content.terrain.map((t) => t.id)).toEqual(["land", "floodplain", "river", "rock", "dune", "marsh"]);
    expect(content.roads.map((r) => r.id)).toEqual(["road_dirt", "road_paved"]);
    // Kernel kinds first, in their file's order; kinds of the rule documents after them.
    expect(content.buildings.map((b) => b.id)).toEqual(["well", "watch_post", "house_lot", "granary", "food_stall", "flood_plot"]);
    expect(content.walkers.kinds.map((w) => w.id)).toEqual(["warden", "vendor", "carter", "buyer", "migrant_family", "leaving_family", "field_hand", "drover", "soku_carter"]);
    expect(content.buildings.find((b) => b.id === "granary")).toMatchObject({ w: 2, h: 3, patrol: null });
    const post = content.buildings.find((b) => b.id === "watch_post");
    expect(content.walkers.kinds[post?.patrol?.walkerKind ?? -1]?.id).toBe("warden");
  });

  it("has two stable hashes: the kernel version and the version of all data", () => {
    expect(content.version).toMatch(/^[0-9a-f]{8}$/);
    expect(content.dataVersion).toMatch(/^[0-9a-f]{8}$/);
    expect(loadBaseContent().version).toBe(content.version);
    expect(loadBaseContent().dataVersion).toBe(content.dataVersion);
    // A kernel value changes both.
    const kernel = compileContent(altered("walkers", (doc) => { doc["ticksPerTile"] = 11; }));
    expect(kernel.version).not.toBe(content.version);
    expect(kernel.dataVersion).not.toBe(content.dataVersion);
    // A rule value changes the data version only.
    const rule = compileContent(altered("economy", (doc) => { doc["rescueGift"] = 1501; }));
    expect(rule.version).toBe(content.version);
    expect(rule.dataVersion).not.toBe(content.dataVersion);
  });

  it("the data version changes with a value in any document", () => {
    for (const key of Object.keys(rawBaseContent) as DocKey[]) {
      const changed = altered(key, (doc) => { doc["_note"] = `${String(doc["_note"])} (edited)`; });
      expect(compileContent(changed).dataVersion, key).not.toBe(content.dataVersion);
    }
  });

  it("every data file says how its values were derived, and compile refuses a file that does not", () => {
    const files = documents(rawBaseContent);
    expect(files.length).toBe(18);
    for (const { name, doc } of files) {
      expect(typeof doc["_note"], name).toBe("string");
      expect((doc["_note"] as string).length, name).toBeGreaterThan(40);
    }
    // Negative test, once per document: without its header the data set does not compile.
    for (const key of Object.keys(rawBaseContent) as DocKey[]) {
      const headless = altered(key, (doc) => { delete doc["_note"]; });
      expect(() => compileContent(headless), key).toThrow(ContentError);
      expect(() => compileContent(headless), key).toThrow(/_note: every data file needs a note/);
      const blank = altered(key, (doc) => { doc["_note"] = "  "; });
      expect(() => compileContent(blank), key).toThrow(/_note/);
    }
  });

  it("every text key used by the data exists in both catalogues", () => {
    const keys = contentTextKeys(content);
    expect(keys.length).toBeGreaterThan(80);
    expect(new Set(keys).size).toBe(keys.length);
    expect(missingTextKeys(textCatalogues.ru, keys)).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, keys)).toEqual([]);
  });

  it("both catalogues hold the same keys", () => {
    expect(Object.keys(textCatalogues.ru).sort()).toEqual(Object.keys(textCatalogues.en).sort());
  });

  it("rejects bad data with the path of the problem", () => {
    const badCalendar = { ...(rawBaseContent.calendar as object), ticksPerDay: 0 };
    expect(() => compileContent({ ...rawBaseContent, calendar: badCalendar })).toThrow(/calendar\.ticksPerDay/);
    const badPatrol = { _note: "test", kinds: [{ id: "post", nameKey: "building.post.name", footprint: { w: 1, h: 1 }, patrol: { walker: "nobody", intervalDays: 1, stepBudget: 1 } }] };
    expect(() => compileContent({ ...rawBaseContent, buildings: [badPatrol] })).toThrow(/unknown walker/);
    const twice = { _note: "test", kinds: [{ id: "well", nameKey: "building.well.name", footprint: { w: 1, h: 1 } }] };
    expect(() => compileContent({ ...rawBaseContent, buildings: [...rawBaseContent.buildings, twice] })).toThrow(/duplicate id/);
  });
});

describe("data set 1 (PRD sections 6 to 8)", () => {
  const content = loadBaseContent();
  const building = (id: string) => {
    const kind = content.buildings.find((b) => b.id === id);
    if (kind === undefined) throw new Error(`test: no building "${id}"`);
    return kind;
  };

  it("holds all 25 goods in their categories", () => {
    expect(content.goods.length).toBe(25);
    const count = (category: string) => content.goods.filter((g) => g.category === category).length;
    expect([count("food"), count("material"), count("block"), count("crafted"), count("luxury")]).toEqual([5, 10, 2, 7, 1]);
    expect(content.goods.find((g) => g.id === "barley")).toMatchObject({ category: "food", basePrice: 4 });
    expect(content.goods.find((g) => g.id === "name_cords")).toMatchObject({ category: "luxury", basePrice: 75 });
    expect(content.goods.find((g) => g.id === "silt")).toMatchObject({ category: "material", basePrice: 2 });
    expect(content.goods.find((g) => g.id === "dried_fish")).toMatchObject({ category: "food", basePrice: 8 });
    // Goods that left the list (D_goods_own_chains) do not come back under another role.
    expect(content.goods.filter((g) => g.id === "fowl" || g.id === "jewellery")).toEqual([]);
  });

  it("holds all 8 housing tiers, each needing everything the tier below needs", () => {
    const tiers = content.housing.tiers;
    expect(tiers.map((t) => t.capacity)).toEqual([5, 8, 11, 14, 18, 22, 26, 30]);
    expect(tiers.map((t) => t.workforcePercent)).toEqual([30, 31, 32, 33, 33, 31, 28, 24]);
    expect(tiers.map((t) => t.taxPerTenResidents)).toEqual([0, 2, 4, 6, 9, 12, 16, 22]);
    expect(tiers.map((t) => t.goods.length)).toEqual([0, 0, 1, 2, 3, 4, 5, 6]);
    expect(tiers[7]?.goods.map((g) => content.goods[g]?.id)).toEqual(["baskets", "pottery", "lamp_oil", "beer", "linen", "name_cords"]);
    expect(tiers[7]?.services.map((s) => content.services[s]?.id)).toEqual(["healing", "learning", "music", "tales", "advanced_learning", "advanced_healing"]);
    expect(content.housing).toMatchObject({ riseDelayMonths: 2, fallGraceMonths: 3, foodResidentsPerUnitMonth: 10, goodResidentsPerUnitMonth: 40 });
  });

  it("gives the building kinds of mission 1 their footprints, costs, staffing and road rule", () => {
    const sector = (id: string) => content.labour.sectors[building(id).sector]?.id;
    expect(building("house_lot")).toMatchObject({ w: 2, h: 2, role: "house", cost: 10, workers: 0, sector: -1, roadAccess: "within", roadDistance: 2, fireRisePerMonth: 4 });
    expect(building("well")).toMatchObject({ w: 1, h: 1, role: "water_source", cost: 20, roadAccess: "none", needsGroundwater: true, water: { level: 1, radius: 5 } });
    expect(building("granary")).toMatchObject({ role: "storage", cost: 80, workers: 6, roadAccess: "adjacent", roadDistance: 0, storage: { capacity: 600, accepts: ["food"] } });
    expect(building("watch_post")).toMatchObject({ role: "service_post", cost: 30, workers: 3, patrol: { intervalDays: 16, stepBudget: 34 }, patrolWalkers: 1 });
    expect(content.services[building("watch_post").service]).toMatchObject({ id: "fire_watch", durationDays: 40 });
    expect(building("food_stall")).toMatchObject({ w: 1, h: 1, role: "vendor", cost: 25, workers: 2, patrol: { stepBudget: 30 }, vendor: { sells: ["food"] } });
    expect(content.walkers.kinds[building("food_stall").patrol?.walkerKind ?? -1]).toMatchObject({ id: "vendor", behaviour: "patrol", carry: 20 });
    expect(content.walkers.kinds[building("food_stall").vendor?.buyerWalker ?? -1]).toMatchObject({ id: "buyer", behaviour: "destination" });
    const plot = building("flood_plot");
    expect(plot).toMatchObject({ w: 2, h: 2, role: "farm_plot", cost: 0, workers: 0, roadAccess: "within", roadDistance: 2, fireRisePerMonth: 0 });
    expect(plot.plot).toMatchObject({ minSide: 2, maxSide: 6, costPerTile: 2, tilesPerWorker: 4 });
    expect(content.calendar.seasons[plot.plot?.growSeason ?? -1]?.id).toBe("greening");
    expect(content.calendar.months[plot.plot?.harvestMonth ?? -1]?.id).toBe("sickle");
    expect(content.walkers.kinds[plot.plot?.carterWalker ?? -1]).toMatchObject({ id: "carter", carry: 12, offRoad: true });
    expect(plot.plot?.crops.map((c) => [content.goods[c.good]?.id, c.yieldPerTile])).toEqual([["barley", 6]]);
    expect(plot.placeOn?.map((t) => content.terrain[t]?.id)).toEqual(["floodplain"]);
    expect(building("house_lot").placeOn?.map((t) => content.terrain[t]?.id)).toEqual(["land"]);
    expect([sector("flood_plot"), sector("watch_post"), sector("granary"), sector("food_stall")]).toEqual(["water_food", "safety_health", "storage_trade", "storage_trade"]);
    expect(content.roads.map((r) => [r.id, r.cost, r.speedBonusPercent, r.maxStep])).toEqual([["road_dirt", 3, 0, 1], ["road_paved", 9, 20, 1]]);
    expect(content.walkers).toMatchObject({ ticksPerTile: 10, serviceRadius: 2, recentMemory: 12, traceCount: 3, cartSearchLimit: 80 });
  });

  it("describes the flood by strengths, a level curve on calendar days, and fertility", () => {
    const flood = content.flood;
    expect(flood.strengths.map((s) => [s.id, s.weight, s.peakLevelSteps])).toEqual([["meagre", 8, 2], ["low", 20, 3], ["fair", 40, 4], ["generous", 22, 5], ["wild", 10, 6]]);
    expect(flood.strengths.reduce((sum, s) => sum + s.weight, 0)).toBe(100);
    // Firstwater day 1, Brim day 1, Brim day 24, Mudfoot day 1, with 24 days a month.
    expect(flood.curve).toEqual([
      { dayOfYear: 0, percentOfPeak: 0 }, { dayOfYear: 24, percentOfPeak: 100 },
      { dayOfYear: 47, percentOfPeak: 100 }, { dayOfYear: 72, percentOfPeak: 0 },
    ]);
    expect(content.calendar.months[flood.forecastMonth]?.id).toBe("dust");
    expect(flood).toMatchObject({ forecastDay: 0, forecastAccuracyPercent: 70, fertilityPerFloodedDay: 5, fertilityCap: 255, fertilityCarryOverPercent: 35, lowWaterLevel: 0, groundwaterDistance: 8 });
    expect(flood.floodableTerrain.map((t) => content.terrain[t]?.id)).toEqual(["floodplain"]);
    expect(flood.groundwaterTerrain.map((t) => content.terrain[t]?.id)).toEqual(["river", "floodplain", "marsh"]);
  });

  it("holds the money, labour and fire tunables", () => {
    expect(content.economy).toMatchObject({ taxStepsPercent: [0, 50, 100, 150, 200], defaultTaxStep: 2, refundPercent: 100, fullRefundDays: 6, debtLimit: -2000, rescueGift: 1500 });
    expect(content.labour).toMatchObject({ minEfficiencyPercent: 25, wageSteps: [4, 6, 8, 10, 12], defaultWageStep: 2, wageWorkers: 10 });
    expect(content.labour.sectors.length).toBe(9);
    expect(content.risk).toMatchObject({ markerAt: 60, eventAt: 100, eventChancePercentPerMonth: 8, fireBurnDays: 5, fireSpreadPercentPerDay: 10, rebuildCostPercent: 50 });
  });

  it("compiles mission 1 with start values, allowed buildings and goals", () => {
    expect(content.missions.length).toBe(1);
    const mission = content.missions[0];
    if (mission === undefined) throw new Error("test: no mission");
    expect(mission).toMatchObject({ id: "m01_first_furrow", order: 1, startFunds: 500, councilPaysWages: true, yearLimit: null, mapHash: "1c0a2160", mapWidth: 96, mapHeight: 96 });
    expect(mission.allowedRoads.map((r) => content.roads[r]?.id)).toEqual(["road_dirt"]);
    expect(mission.allowedBuildings.map((b) => content.buildings[b]?.id).sort()).toEqual(["flood_plot", "food_stall", "granary", "house_lot", "watch_post", "well"]);
    const barley = content.goods.findIndex((g) => g.id === "barley");
    expect(mission.goals).toEqual([{ kind: "population", atLeast: 250 }, { kind: "stock", good: barley, atLeast: 60 }]);
    expect(content.housing.tiers[mission.maxHousingTier]?.id).toBe("mud_hut");
    // Never Meagre or Wild; the first flood is a Fair one.
    expect(mission.floodWeights).toEqual([0, 20, 40, 22, 0]);
    expect(content.flood.strengths[mission.firstFloodStrength ?? -1]?.id).toBe("fair");
    expect(content.calendar.months[mission.startMonth]?.id).toBe("mudfoot");
  });
});

describe("cross-references: a broken reference stops the compile", () => {
  const set1 = (change: (doc: Json) => void) => altered("buildingRules", change);
  const mission = (change: (doc: Json) => void) => altered("missions", change);
  const cases: Record<string, [RawContent, RegExp]> = {
    "rule sheet for a building that does not exist": [set1((doc) => { entry(doc, "granary")["id"] = "grainery"; }), /buildingRules\[0\]\.kinds\[3\]\.id: unknown building "grainery"/],
    "building in an unknown sector": [set1((doc) => { entry(doc, "granary")["sector"] = "hoarding"; }), /sector: unknown sector "hoarding"/],
    "building giving an unknown service": [set1((doc) => { entry(doc, "watch_post")["service"] = "fire_wach"; }), /service: unknown service "fire_wach"/],
    "building on unknown terrain": [set1((doc) => { entry(doc, "well")["placeOn"] = ["meadow"]; }), /placeOn\[0\]: unknown terrain "meadow"/],
    "building on terrain that cannot be built on": [set1((doc) => { entry(doc, "well")["placeOn"] = ["river"]; }), /terrain "river" is not buildable/],
    "patrol by an unknown walker": [set1((doc) => { (entry(doc, "food_stall")["patrol"] as Json)["walker"] = "pedlar"; }), /patrol\.walker: unknown walker "pedlar"/],
    "patrol by a walker that does not patrol": [set1((doc) => { (entry(doc, "food_stall")["patrol"] as Json)["walker"] = "carter"; }), /walker "carter" is not a patrol walker/],
    "buyer that is an unknown walker": [set1((doc) => { (entry(doc, "food_stall")["vendor"] as Json)["buyer"] = "shopper"; }), /vendor\.buyer: unknown walker "shopper"/],
    "carter that is a patrol walker": [set1((doc) => { (entry(doc, "flood_plot")["plot"] as Json)["carter"] = "warden"; }), /walker "warden" is not a destination walker/],
    "crop that is not a good": [set1((doc) => { ((entry(doc, "flood_plot")["plot"] as Json)["crops"] as Json[])[0]!["good"] = "wheat"; }), /crops\[0\]\.good: unknown good "wheat"/],
    "growing season that is not a season": [set1((doc) => { (entry(doc, "flood_plot")["plot"] as Json)["growSeason"] = "spring"; }), /growSeason: unknown season "spring"/],
    "harvest month that is not a month": [set1((doc) => { (entry(doc, "flood_plot")["plot"] as Json)["harvestMonth"] = "august"; }), /harvestMonth: unknown month "august"/],
    "walker sheet for an unknown walker": [altered("walkerRules", (doc) => { entry(doc, "warden")["id"] = "guard"; }), /walkerRules\[0\]\.kinds\[0\]\.id: unknown walker "guard"/],
    "road sheet for an unknown road": [altered("roadRules", (doc) => { entry(doc, "road_dirt")["id"] = "road_mud"; }), /roadRules\.kinds\[0\]\.id: unknown road "road_mud"/],
    "housing tier needing an unknown good": [altered("housing", (doc) => { entry(doc, "brick_cottage", "tiers")["addsGoods"] = ["hampers"]; }), /housing\.tiers\[2\]\.addsGoods\[0\]: unknown good "hampers"/],
    "housing tier needing an unknown service": [altered("housing", (doc) => { entry(doc, "painted_house", "tiers")["addsServices"] = ["schooling"]; }), /addsServices\[0\]: unknown service "schooling"/],
    "flood curve on an unknown month": [altered("flood", (doc) => { (doc["curve"] as Json[])[1]!["month"] = "brimm"; }), /flood\.curve\[1\]\.month: unknown month "brimm"/],
    "forecast in an unknown month": [altered("flood", (doc) => { (doc["forecast"] as Json)["month"] = "dusk"; }), /flood\.forecast\.month: unknown month "dusk"/],
    "floodable terrain that does not exist": [altered("flood", (doc) => { doc["floodableTerrain"] = ["floodplane"]; }), /flood\.floodableTerrain\[0\]: unknown terrain/],
    "groundwater from unknown terrain": [altered("flood", (doc) => { (doc["groundwater"] as Json)["terrain"] = ["river", "swamp"]; }), /groundwater\.terrain\[1\]: unknown terrain "swamp"/],
    "closure tier that does not exist": [altered("closure", (doc) => { doc["referenceTier"] = "mud_hat"; }), /closure\.referenceTier: unknown housing tier/],
    "mission allowing an unknown building": [mission((doc) => { (doc["allowedBuildings"] as string[])[0] = "house_plot"; }), /allowedBuildings\[0\]: unknown building "house_plot"/],
    "mission allowing an unknown road": [mission((doc) => { doc["allowedRoads"] = ["road_gravel"]; }), /allowedRoads\[0\]: unknown road "road_gravel"/],
    "mission allowing a crop that no allowed plot grows": [mission((doc) => { doc["allowedCrops"] = ["barley", "lentils"]; }), /allowedCrops\[1\]: no allowed plot grows "lentils"/],
    "mission with an unknown highest tier": [mission((doc) => { doc["maxHousingTier"] = "mud_house"; }), /maxHousingTier: unknown housing tier "mud_house"/],
    "goal for an unknown good": [mission((doc) => { (doc["goals"] as Json[])[1]!["good"] = "barly"; }), /goals\[1\]\.good: unknown good "barly"/],
    "goal for a tier above the mission's highest": [mission((doc) => { (doc["goals"] as Json[])[0] = { kind: "housing_tier", tier: "brick_cottage", residents: 50 }; }), /goals\[0\]\.tier: above the mission's highest housing tier/],
    "weight for an unknown flood strength": [mission((doc) => { (doc["floodWeights"] as Json)["torrent"] = 5; }), /floodWeights\.torrent: unknown key/],
    "weight missing for a flood strength": [mission((doc) => { delete (doc["floodWeights"] as Json)["wild"]; }), /floodWeights\.wild: expected an integer/],
    "first flood of an unknown strength": [mission((doc) => { doc["firstFloodStrength"] = "fare"; }), /firstFloodStrength: unknown flood strength "fare"/],
    "first flood of a strength the mission rules out": [mission((doc) => { doc["firstFloodStrength"] = "wild"; }), /the mission's weights rule this strength out/],
    "mission whose first view opens beyond its map": [mission((doc) => { ((doc["start"] as Json)["look"] as Json)["x"] = 96; }), /start\.look\.x/],
    "mission whose phone view is further than the furthest step": [mission((doc) => { ((doc["start"] as Json)["look"] as Json)["tall"] = { x: 30, y: 16, zoomStep: 6 }; }), /start\.look\.tall\.zoomStep/],
    "mission starting in an unknown month": [mission((doc) => { (doc["start"] as Json)["month"] = "mudfeet"; }), /start\.month: unknown month "mudfeet"/],
    "plan with a building the mission does not allow": [mission((doc) => { doc["allowedBuildings"] = ["house_lot", "well", "flood_plot", "granary", "food_stall"]; }), /referencePlan\.buildings\[2\]\.building: the mission does not allow "watch_post"/],
    "plan with a road the mission does not allow": [mission((doc) => { (((doc["referencePlan"] as Json)["roads"]) as Json[])[0]!["road"] = "road_paved"; }), /the mission does not allow this road/],
    "plan with a plot larger than the kind allows": [mission((doc) => { (((doc["referencePlan"] as Json)["plots"]) as Json[])[0]!["w"] = 7; }), /plots\[0\]\.w: expected a value from 2 to 6/],
  };

  for (const [name, [raw, message]] of Object.entries(cases)) {
    it(name, () => {
      expect(() => compileContent(raw)).toThrow(ContentError);
      expect(() => compileContent(raw)).toThrow(message);
    });
  }

  it("the unchanged copies used above still compile", () => {
    expect(compileContent(set1(() => undefined)).dataVersion).toBe(loadBaseContent().dataVersion);
    expect(compileContent(mission(() => undefined)).dataVersion).toBe(loadBaseContent().dataVersion);
  });
});

describe("schema: values a rule cannot work with are refused", () => {
  const set1 = (change: (doc: Json) => void) => altered("buildingRules", change);
  const cases: Record<string, [RawContent, RegExp]> = {
    "a misspelt key": [set1((doc) => { entry(doc, "granary")["workrs"] = 6; }), /kinds\[3\]\.workrs: unknown key/],
    "a role without its block": [set1((doc) => { delete entry(doc, "granary")["storage"]; }), /storage: a storage needs this block/],
    "a block on the wrong role": [set1((doc) => { entry(doc, "house_lot")["storage"] = { capacity: 10, accepts: ["food"] }; }), /storage: a house has no such block/],
    "workers without a sector": [set1((doc) => { delete entry(doc, "watch_post")["sector"]; }), /sector: expected an id/],
    "a second footprint for a kernel kind": [set1((doc) => { entry(doc, "well")["footprint"] = { w: 2, h: 2 }; }), /footprint: "well" already has one/],
    "two rule sheets for one kind": [set1((doc) => { (doc["kinds"] as Json[]).push({ id: "well", role: "house", roadAccess: { rule: "none" } }); }), /building "well" has two rule sheets/],
    "a distance on the adjacent rule": [set1((doc) => { entry(doc, "granary")["roadAccess"] = { rule: "adjacent", distance: 2 }; }), /only the "within" rule takes a distance/],
    "a plot whose footprint is not its smallest rectangle": [set1((doc) => { (entry(doc, "flood_plot")["plot"] as Json)["minSide"] = 3; }), /footprint of a plot kind must be its smallest rectangle/],
    "an unknown goods category": [altered("goods", (doc) => { entry(doc, "barley")["category"] = "grain"; }), /category: expected one of: food, material, block, crafted, luxury/],
    "a tier that holds fewer than the tier below": [altered("housing", (doc) => { entry(doc, "mud_hut", "tiers")["capacity"] = 5; }), /a tier must hold more/],
    "a default tax that is not a step": [altered("economy", (doc) => { doc["defaultTaxPercent"] = 75; }), /defaultTaxPercent: the default must be one of the steps/],
    "flood strengths out of order": [altered("flood", (doc) => { entry(doc, "low", "strengths")["peakLevelSteps"] = 2; }), /strengths are listed weakest first/],
    "a flood curve that runs backwards": [altered("flood", (doc) => { (doc["curve"] as Json[])[2]!["month"] = "firstwater"; }), /curve points must be in date order/],
    "a flood curve that does not return to low water": [altered("flood", (doc) => { (doc["curve"] as Json[])[3]!["percentOfPeak"] = 10; }), /must start and end at low water/],
    "an unknown goal kind": [altered("missions", (doc) => { (doc["goals"] as Json[])[0]!["kind"] = "defeat_rival"; }), /goals\[0\]\.kind: expected one of: population, stock, housing_tier, funds, promises_kept/],
    "a map hash that is not a hash": [altered("missions", (doc) => { (doc["map"] as Json)["hash"] = "todo"; }), /map\.hash: expected a hex hash, or null/],
  };

  for (const [name, [raw, message]] of Object.entries(cases)) {
    it(name, () => {
      expect(() => compileContent(raw)).toThrow(ContentError);
      expect(() => compileContent(raw)).toThrow(message);
    });
  }
});

describe("kernel tables may be reordered or extended without touching the rule documents", () => {
  // What the save tests do: every kernel table reversed, with one new kind in front.
  const reversed = (file: unknown, extra: object[]): object => {
    const f = file as { kinds: object[] };
    return { ...f, kinds: [...extra, ...[...f.kinds].reverse()] };
  };
  const other = compileContent({
    ...rawBaseContent,
    terrain: reversed(rawBaseContent.terrain, []),
    roads: reversed(rawBaseContent.roads, []),
    buildings: [reversed(rawBaseContent.buildings[0], [{ id: "shrine", nameKey: "building.shrine.name", footprint: { w: 2, h: 2 } }])],
    walkers: [reversed(rawBaseContent.walkers[0], [{ id: "healer", nameKey: "walker.healer.name" }])],
  });

  it("rule sheets follow their kinds by id", () => {
    expect(other.buildings.map((b) => b.id)).toEqual(["shrine", "granary", "house_lot", "watch_post", "well", "food_stall", "flood_plot"]);
    expect(other.buildings.find((b) => b.id === "granary")).toMatchObject({ cost: 80, workers: 6, role: "storage" });
    expect(other.roads.map((r) => [r.id, r.cost])).toEqual([["road_paved", 9], ["road_dirt", 3]]);
    const plot = other.buildings.find((b) => b.id === "flood_plot");
    expect(plot?.placeOn?.map((t) => other.terrain[t]?.id)).toEqual(["floodplain"]);
    const mission = other.missions[0];
    expect(mission?.allowedBuildings.map((b) => other.buildings[b]?.id)).toContain("food_stall");
  });

  it("a kind without a rule sheet has neutral values and the general road rule", () => {
    expect(other.buildings.find((b) => b.id === "shrine")).toMatchObject({
      role: "plain", cost: 0, workers: 0, sector: -1, roadAccess: "adjacent", roadDistance: 0, placeOn: null,
      fireRisePerMonth: 0, service: -1, water: null, storage: null, vendor: null, plot: null,
    });
    expect(other.walkers.kinds.find((w) => w.id === "healer")).toMatchObject({ behaviour: "patrol", carry: 0, offRoad: false });
  });
});
