// Data set 2 (roadmap M2-02): it compiles beside mission 1's set without touching it, its
// values are the ones the documents and the decision name, and broken data is refused with
// the path of the fault. The economy sums are in closure-2.test.ts.
import { describe, expect, it } from "vitest";
import { compileContent, contentTextKeys, loadBaseContent, missingTextKeys, textCatalogues } from "./index";
import type { BuildingKindDef, ContentDb, RawContent } from "./index";
import { loadMission2Content, mission2Texts, rawMission2Content } from "./mission2";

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
const obj = (doc: Json, key: string): Json => doc[key] as Json;
const item = (doc: Json, key: string, index: number): Json => (doc[key] as Json[])[index] as Json;
const byId = (doc: Json, id: string): Json => (doc["kinds"] as Json[]).find((k) => k["id"] === id) as Json;

describe("data set 2", () => {
  const base = loadBaseContent();
  const set2 = loadMission2Content();
  const kind = (id: string): BuildingKindDef => set2.buildings.find((b) => b.id === id) as BuildingKindDef;

  it("leaves the content of mission 1 as it was", () => {
    expect(base.missions.map((m) => m.id)).toEqual(["m01_first_furrow"]);
    expect(base.town).toBeNull();
    expect(base.strands).toBeNull();
    expect(base.closure.town).toBeNull();
    expect(base.buildings.every((b) => b.producer === null && b.site === null && b.desirability === null)).toBe(true);
    expect(set2.dataVersion).not.toBe(base.dataVersion);
  });

  it("begins with set 1, index for index, so a rule reads the same kinds in both", () => {
    const ids = (list: readonly { readonly id: string }[]) => list.map((x) => x.id);
    // The leaders of the two caravans of mission 1, last in data set 1, are not where they were: the drover calls on mission 2 too, and stands behind the kinds of set 2 (D_imrel_in_mission_2).
    const leaders = ["drover", "soku_carter"];
    const walkers = base.walkers.kinds.filter((kind) => !leaders.includes(kind.id));
    expect(ids(base.walkers.kinds)).toEqual([...ids(walkers), ...leaders]);
    expect(ids(set2.walkers.kinds).slice(-5)).toEqual(["naveth_carter", "ilmeshta", "dorruvan", "berrolum", "drover"]);
    for (const [ours, first] of [[set2.buildings, base.buildings], [set2.walkers.kinds, walkers], [set2.services, base.services]] as const) {
      expect(ids(ours).slice(0, first.length)).toEqual(ids(first));
      expect(ours.length).toBeGreaterThan(first.length);
    }
    expect(set2.goods).toEqual(base.goods);
    // Houses are the same but for the tax of tier 3, which town-rules.json sets for this data set alone.
    expect(set2.housing.tiers.map((tier) => tier.taxPerTenResidents)).toEqual([0, 2, 5, 6, 9, 12, 16, 22]);
    expect({ ...set2.housing, tiers: set2.housing.tiers.map((tier, i) => ({ ...tier, taxPerTenResidents: base.housing.tiers[i]?.taxPerTenResidents })) }).toEqual(base.housing);
    expect(set2.labour).toEqual(base.labour);
    expect(set2.missions.map((m) => m.id)).toEqual(["m02_clay_and_reed"]);
  });

  it("every text key of the set exists in both catalogues", () => {
    const keys = contentTextKeys(set2);
    expect(keys).toContain("knot.black_ink.name");
    expect(missingTextKeys({ ...textCatalogues.en, ...mission2Texts.en }, keys)).toEqual([]);
    expect(missingTextKeys({ ...textCatalogues.ru, ...mission2Texts.ru }, keys)).toEqual([]);
  });

  it("gives the new kinds their footprints, hands, costs and roles (PRD 8.3)", () => {
    const table = set2.buildings.slice(base.buildings.length).map((b) => [b.id, `${String(b.w)}x${String(b.h)}`, b.workers, b.cost, b.role]);
    expect(table).toEqual([
      ["carrier_station", "2x2", 5, 60, "service_post"], ["clay_pit", "2x2", 6, 40, "producer"], ["reed_camp", "2x2", 5, 35, "producer"],
      ["basket_weaver", "2x2", 5, 55, "producer"], ["kiln", "2x2", 6, 70, "producer"], ["goods_yard", "4x3", 6, 80, "storage"],
      ["trading_court", "2x2", 5, 70, "vendor"], ["mender_yard", "2x2", 3, 45, "service_post"], ["healer_hut", "1x1", 2, 35, "service_post"],
      ["steward_hall", "4x4", 10, 300, "hall"], ["reckoner_office", "2x2", 4, 70, "service_post"],
      ["garden_bed", "1x1", 0, 8, "garden"], ["palm_row", "1x1", 0, 10, "garden"],
    ]);
    expect(kind("carrier_station")).toMatchObject({ carriedWaterLevel: 2, site: { resources: [], distance: 6 } });
    expect(kind("reed_camp").site).toMatchObject({ resources: ["reeds"], distance: 1 });
    expect(kind("steward_hall").onePerTown).toBe(true);
    expect(set2.roads.find((r) => r.id === "road_paved")?.paving).toEqual({ minTier: set2.housing.tiers.findIndex((t) => t.id === "courtyard_house"), radius: 4 });
  });

  it("buffers, thresholds and the carter fit: a carter leaves with one full load", () => {
    const town = set2.town as NonNullable<ContentDb["town"]>;
    for (const b of set2.buildings) {
      if (b.producer === null) continue;
      const { carry } = set2.walkers.kinds[b.producer.carterWalker] as { carry: number };
      expect((b.producer.outputRoom * town.sendAtPercent) / 100).toBe(carry);
      if (b.producer.inputRoom > 0) expect(b.producer.inputRoom * (1 - town.askAtPercent / 100)).toBe(carry);
    }
  });

  it("every patrol sets out again a day after its round, and its service outlasts a missed one", () => {
    for (const b of set2.buildings.slice(base.buildings.length)) {
      if (b.patrol === null || b.role !== "service_post") continue;
      expect(b.patrol.intervalDays, b.id).toBe((2 * b.patrol.stepBudget) / 4 + 1);
      expect(set2.services[b.service]?.durationDays, b.id).toBeGreaterThanOrEqual(2 * b.patrol.intervalDays);
    }
  });

  it("holds the rules of a town that pays its way and the six knots", () => {
    expect(set2.town).toMatchObject({
      riseDelayByTaxStep: [1, 1, 2, -1, -1], wagesForFilledJobsOnly: true, unpaidWagesMood: -12, seasonalHandsAreIdle: false,
      sendAtPercent: 50, askAtPercent: 50, fullStoreMonths: 8, fullStoreFamilies: 1, saleReserveMonths: 15,
    });
    expect(set2.town?.lentWhenNone.map((i) => set2.buildings[i]?.id).sort()).toEqual(["food_stall", "goods_yard", "granary", "mender_yard", "reckoner_office", "steward_hall", "watch_post", "well"]);
    // A fed, employed, cared-for town at the default steps leaves room to feel a tax step.
    expect(set2.mood.base + set2.mood.employedBonus + set2.mood.fedBonus + set2.mood.healedBonus).toBe(90);
    const strands = set2.strands as NonNullable<ContentDb["strands"]>;
    expect(strands.strands.map((s, i) => [s.id, strands.knots.filter((k) => k.strand === i).map((k) => k.id)])).toEqual([
      ["hearth", ["clean_cups", "full_larders", "tended"]], ["river", ["year_in_store", "busy_hands", "black_ink"]], ["memory", []],
    ]);
  });

  it("compiles mission 2 with its purse, order, families and goals", () => {
    const m2 = set2.missions[0];
    expect(m2).toMatchObject({
      order: 2, startFunds: 800, councilPaysWages: false, yearlyAllowance: 0, debtLimit: -300, rescueGift: 0, councilGrain: 0,
      foundingFamilies: 12, maxFamiliesPerMonth: 8, familyWave: { families: 10, atResidents: 300, leadMonths: 3 }, yearLimit: null,
      wareOrder: { fromYear: 2, firstUnits: 40, stepUnits: 20, mostUnits: 120, leastUnits: 20, pricePercent: 80 },
    });
    expect(m2?.goals.map((g) => g.kind)).toEqual(["population", "housing_tier", "strand"]);
    expect(m2?.councilSteps.reduce((sum, s) => sum + s.rings, 0)).toBe(900);
    expect(m2?.allowedBuildings.map((i) => set2.buildings[i]?.id)).toEqual(expect.arrayContaining(["healer_hut", "mender_yard"]));
  });

  it("compiles the caravan from Naveth: barley, twice a year from the second Sprout, the first sack a gift, and one purse for baskets, pottery and spare barley", () => {
    const { visitors } = set2.missions[0] ?? {};
    const month = (id: string): number => set2.calendar.months.findIndex((one) => one.id === id);
    const goodAt = (id: string): number => set2.goods.findIndex((good) => good.id === id);
    const barley = goodAt("barley");
    expect(visitors).toEqual({
      fromYear: 2, fromMonth: month("sprout"), months: [month("sprout"), month("thresh")], waitDays: 24, stayDays: 36, residents: 50,
      walker: set2.walkers.kinds.findIndex((kind) => kind.id === "naveth_carter"), purseFirst: 200, purseStep: 50, purseMost: 300,
      buys: [{ good: goodAt("baskets"), price: 7 }, { good: goodAt("pottery"), price: 8 }, { good: barley, price: 3 }],
      wares: [{ kind: "good", price: 4, good: barley, residents: 0, mood: 0, days: 0, load: 60, gift: 20 }],
    });
    // The yearly order stays the better customer (D_naveth_buys_wares), and barley costs more than it brings (D_fair_caravan_prices).
    for (const { good, price } of visitors?.buys ?? []) if (good === barley) expect(price).toBeLessThan(visitors?.wares[0]?.price ?? 0); else expect(price * 100).toBeLessThan((set2.goods[good]?.basePrice ?? 0) * (set2.missions[0]?.wareOrder?.pricePercent ?? 0));
    // Dearer than the drover pays for it. Soku Bend pays as much in Naveth, but no town deals with both.
    expect(base.missions[0]?.visitors?.buys.find((row) => row.good === barley)?.price).toBeLessThan(4);
  });
});

describe("data set 2: broken data is refused with the path of the fault", () => {
  const kinds = (change: (doc: Json) => void) => altered("buildingRules", change);
  const town = (change: (doc: Json) => void) => altered("town", change);
  const strands = (change: (doc: Json) => void) => altered("strands", change);
  const mission = (change: (doc: Json) => void) => altered("missions", change);
  const risk = (change: (doc: Json) => void) => altered("townRisk", change);
  const producer = (doc: Json, id: string): Json => obj(byId(doc, id), "producer");
  const recipe = (doc: Json, id: string): Json => item(producer(doc, id), "recipes", 0);

  const cases: Record<string, [RawContent, RegExp]> = {
    // producers
    "a producer without its block": [kinds((d) => { delete byId(d, "kiln")["producer"]; }), /kiln|producer/],
    "a producer block on another role": [kinds((d) => { byId(d, "healer_hut")["producer"] = producer(d, "kiln"); }), /producer/],
    "a producer without hands": [kinds((d) => { delete byId(d, "kiln")["workers"]; delete byId(d, "kiln")["sector"]; }), /workers: a producer needs workers/],
    "an unknown good in a recipe": [kinds((d) => { obj(recipe(d, "kiln"), "output")["good"] = "glass"; }), /output\.good/],
    "a recipe that makes what it takes": [kinds((d) => { obj(recipe(d, "kiln"), "output")["good"] = "clay"; }), /cannot make what it takes/],
    "a cycle of no days": [kinds((d) => { recipe(d, "kiln")["cycleDays"] = 0; }), /cycleDays/],
    "a cycle bigger than its room": [kinds((d) => { obj(recipe(d, "kiln"), "output")["units"] = 25; }), /more than the output room holds/],
    "inputs without room": [kinds((d) => { producer(d, "kiln")["inputRoom"] = 0; }), /inputRoom/],
    "room for inputs nobody takes": [kinds((d) => { producer(d, "clay_pit")["inputRoom"] = 24; }), /inputRoom/],
    "a carter that carries nothing": [kinds((d) => { producer(d, "kiln")["carter"] = "healer"; }), /cannot cart goods/],
    "no store for what is made": [kinds((d) => { obj(byId(d, "goods_yard"), "storage")["accepts"] = ["crafted"]; }), /no building of the set stores "(clay|reeds)"/],
    "a site that gives another good": [kinds((d) => { obj(byId(d, "clay_pit"), "site")["resources"] = ["reeds"]; }), /clay_pit\.site/],
    "an unknown resource": [kinds((d) => { obj(byId(d, "clay_pit"), "site")["resources"] = ["mud"]; }), /site\.resources/],
    "a site rule that asks for nothing": [kinds((d) => { obj(byId(d, "clay_pit"), "site")["resources"] = []; }), /must name a resource or a terrain/],
    "a store with a carter and no count": [kinds((d) => { delete obj(byId(d, "goods_yard"), "storage")["carters"]; }), /carters/],
    // stamps and gardens
    "a stamp of nothing": [kinds((d) => { obj(byId(d, "kiln"), "desirability")["amount"] = 0; }), /leave the block out/],
    "a stamp beyond the layer's reach": [kinds((d) => { obj(byId(d, "kiln"), "desirability")["reach"] = 33; }), /reach/],
    "a garden that spoils its street": [kinds((d) => { obj(byId(d, "garden_bed"), "desirability")["amount"] = -8; }), /a garden/],
    "a workshop that carries water": [kinds((d) => { byId(d, "kiln")["carriedWaterLevel"] = 2; }), /carriedWaterLevel/],
    // services and town rules
    "a service told twice": [altered("moreServices", (d) => { item(d, "kinds", 0)["id"] = "healing"; }), /healing/],
    "a service file without its note": [altered("moreServices", (d) => { delete d["_note"]; }), /_note/],
    "a tax hall that is a kiln": [town((d) => { obj(d, "tax")["hall"] = "kiln"; }), /not a hall/],
    "a tax service nobody carries": [town((d) => { obj(d, "tax")["service"] = "learning"; }), /no building sends out a walker/],
    "one tax step without a delay": [town((d) => { obj(d, "tax")["riseDelayMonths"] = [1, 1, 2, null]; }), /one entry per tax step/],
    "a higher tax that speeds houses up": [town((d) => { obj(d, "tax")["riseDelayMonths"] = [1, 3, 2, null, null]; }), /sooner/],
    "another delay at the default tax": [town((d) => { obj(d, "tax")["riseDelayMonths"] = [1, 1, 3, null, null]; }), /housing table's own delay/],
    "unpaid wages milder than the lowest wage": [town((d) => { obj(d, "wages")["unpaidMood"] = -11; }), /lowest wage step/],
    "a loan that leaves out the reckoner": [town((d) => { d["lentWhenNone"] = ["well", "steward_hall"]; }), /must name the tax hall and a building that sends out the reckoner/],
    "a loan that leaves out the hall": [town((d) => { d["lentWhenNone"] = ["reckoner_office"]; }), /must name the tax hall/],
    "a loan for a field": [town((d) => { d["lentWhenNone"] = ["flood_plot", "steward_hall", "reckoner_office"]; }), /drawn plot/],
    "a mood beyond its scale": [town((d) => { obj(d, "mood")["healedBonus"] = 16; }), /more than 100/],
    "a mood below its scale": [town((d) => { obj(d, "mood")["dryPenalty"] = -46; }), /less than 0/],
    "a tax for a tier nobody knows": [town((d) => { item(obj(d, "tax"), "perTenResidents", 0)["tier"] = "palace"; }), /perTenResidents\[0\]\.tier/],
    "a tier that pays less than the one below": [town((d) => { item(obj(d, "tax"), "perTenResidents", 0)["rings"] = 1; }), /would pay less/],
    "a threshold over the whole room": [town((d) => { obj(d, "production")["sendAtPercent"] = 101; }), /sendAtPercent/],
    "paving for a tier that is not there": [town((d) => { item(d, "roads", 0)["paveMinTier"] = "palace"; }), /paveMinTier/],
    // strands and knots
    "an unknown knot condition": [strands((d) => { obj(item(item(d, "strands", 0), "knots", 0), "condition")["kind"] = "luck"; }), /condition\.kind/],
    "a larder knot that asks for nobody": [strands((d) => { delete obj(item(item(d, "strands", 0), "knots", 1), "condition")["percent"]; }), /percent/],
    "a share of 101%": [strands((d) => { obj(item(item(d, "strands", 0), "knots", 0), "condition")["percent"] = 101; }), /percent/],
    "a knot that loosens faster than it ties": [strands((d) => { d["looseMonths"] = 1; }), /looseMonths/],
    "one knot on two strands": [strands((d) => { item(d, "strands", 2)["knots"] = [item(item(d, "strands", 0), "knots", 0)]; }), /clean_cups/],
    // the mission
    "a knot whose building is not allowed": [mission((d) => { for (const list of [d, obj(d, "treasury")]) for (const key of ["allowedBuildings", "debtOnlyFor"]) if (list[key] !== undefined) list[key] = (list[key] as string[]).filter((id) => id !== "healer_hut"); }),
      /knots\[2\]: this knot can never be tied here/],
    "a strand goal beyond the mission's knots": [mission((d) => { d["knots"] = ["clean_cups", "busy_hands"]; }), /fewer knots/],
    "an unknown strand": [mission((d) => { item(d, "goals", 2)["strand"] = "sky"; }), /strand/],
    "wages to pay and no hall": [mission((d) => { d["allowedBuildings"] = (d["allowedBuildings"] as string[]).filter((id) => id !== "steward_hall"); obj(d, "treasury")["debtOnlyFor"] = ["well"]; }), /hall that gathers its tax/],
    "a step for houses the mission does not have": [mission((d) => { item(obj(d, "treasury"), "steps", 3)["tier"] = "painted_house"; }), /highest housing tier/],
    "an order for goods nobody makes": [mission((d) => { obj(d, "wareOrder")["goods"] = ["linen"]; }), /no allowed building makes "linen"/],
    "an order that starts under its least": [mission((d) => { obj(d, "wareOrder")["firstUnits"] = 10; }), /firstUnits/],
    "a gift bigger than the load": [mission((d) => { item(obj(d, "visitors"), "wares", 0)["gift"] = 61; }), /wares\[0\]\.gift/],
    "a caravan with a good nobody eats": [mission((d) => { item(obj(d, "visitors"), "wares", 0)["good"] = "clay"; }), /expected something to eat/],
    "a purse of a caravan that buys nothing": [mission((d) => { obj(d, "visitors")["buys"] = []; }), /no use for a purse/],
    "a caravan that buys and brings no purse": [mission((d) => { delete obj(d, "visitors")["purse"]; }), /visitors\.purse/],
    "a caravan that sells bread for less than it pays": [mission((d) => { Object.assign(obj(d, "visitors"), { buys: [{ good: "barley", price: 4 }], purse: { first: 1, step: 1, most: 1 } }); }), /must ask more/],
    "a caravan that neither buys nor sells": [mission((d) => { const visitors = obj(d, "visitors"); Object.assign(visitors, { wares: [], buys: [] }); delete visitors["purse"]; }), /neither buys nor sells/],
    "a caravan led by somebody who keeps to a round": [mission((d) => { obj(d, "visitors")["walker"] = "warden"; }), /visitors\.walker/],
    "families who come untold": [mission((d) => { obj(d, "familyWave")["leadMonths"] = 0; }), /leadMonths/],
    "a plan with better houses than the mission allows": [mission((d) => { obj(obj(obj(d, "referencePlan"), "housing"), "better")["tier"] = "painted_house"; }), /better\.tier/],
    // wear, health and discontent
    "wear that nobody can set back": [risk((d) => { obj(d, "wear")["service"] = "watch_fire"; }), /townRisk\.wear\.service/],
    "a road that wears": [risk((d) => { item(obj(d, "wear"), "faster", 0)["building"] = "road_dirt"; }), /faster\[0\]/],
    "a kind that wears faster twice": [risk((d) => { const list = obj(d, "wear")["faster"] as unknown[]; list.push(list[0]); }), /townRisk\.wear\.faster/],
    "parts of the health that do not make a hundred": [risk((d) => { obj(obj(d, "health"), "parts")["room"] = 30; }), /sum to 100/],
    "a sickness that outlasts the healer's care": [risk((d) => { obj(d, "health")["sickDays"] = 90; }), /must last longer than a sickness/],
    "sickness without a word before it": [risk((d) => { obj(d, "health")["noticeMonths"] = 0; }), /noticeMonths/],
    "families leaving a town others still come to": [risk((d) => { obj(d, "discontent")["belowMood"] = 90; }), /belowMood/],
    "a rule nobody knows": [risk((d) => { d["thieves"] = {}; }), /thieves/],
    // closure bounds
    "a first house that waits for a building nobody knows": [altered("closureTown", (d) => { d["firstTaxedHouse"] = ["bakery"]; }), /firstTaxedHouse/],
  };

  for (const [name, [raw, message]] of Object.entries(cases)) {
    it(name, () => {
      expect(() => compileContent(raw)).toThrow(message);
    });
  }

  it("without the town rules mission 2 does not compile: nothing would pay its wages", () => {
    const without = { ...rawMission2Content };
    delete without.town;
    delete without.townRisk;
    expect(() => compileContent(without)).toThrow(/no town rules/);
  });

  it("the unchanged copies used above still compile", () => {
    for (const key of ["buildingRules", "town", "strands", "missions", "moreServices", "closureTown", "townRisk"] as const) {
      expect(compileContent(altered(key, () => undefined)).dataVersion).toBe(loadMission2Content().dataVersion);
    }
  });
});
