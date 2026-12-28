// Mission files: start values, what the player may build, goals and the reference plan.
// Every id a mission names is resolved here, so a mission cannot refer to a thing that
// does not exist or that it does not allow.
import type {
  BuildingKindDef, CalendarDef, CouncilQuestionDef, CouncilQuestionsDef, CouncilStepDef, FloodDef, GoalDef, GoodDef, HousingDef, MissionSpec, PlanBuildingDef, PlanPlotDef,
  PlanRoadDef, ReferencePlanDef, RoadKindDef, StartLook, WalkersDef,
} from "../schema/types";
import type { FamiliesDef } from "../schema/families";
import type { LowYearDef, ThinPairDef, WorksDef } from "../schema/works";
import type { KeepersDef } from "../schema/keepers";
import type { KnotCondition, StrandsDef, TownDef } from "../schema/town";
import {
  ContentError, asArray, asBool, asEnum, asId, asInt, asObject, asTextKey, refIndex, refIndices, rejectUnknownKeys,
  requireNote, requireUniqueIds,
} from "../schema/validate";
import { compileFamilyWave, compileWareOrder } from "./town";
import { compileGuests } from "./guests";
import { compileMissionFamilies } from "./families";
import { compileLowYear, compileThinPair } from "./works";
import { compileArrived } from "./keepers";
import { compileTrade } from "./trade";
import { compileRequests } from "./valley";
import { compileLaterVisitors, compileMoreVisitors, compileVisitors } from "./visitors";

// Typing-slip guards, not gameplay rules.
const MAX_AMOUNT = 1000000;
const MAX_MAP_SIDE = 4096;
// The core keeps one bit per step in a 32-bit number.
const MAX_STEPS = 30;
// A store counts each good in 16 bits.
const MAX_COUNCIL_GRAIN = 65535;
const MAP_HASH_PATTERN = /^[0-9a-f]{8,64}$/;

/** The tables a mission file may refer to. */
export interface MissionRefs {
  readonly calendar: CalendarDef;
  readonly roads: readonly RoadKindDef[];
  readonly buildings: readonly BuildingKindDef[];
  readonly goods: readonly GoodDef[];
  readonly walkers: WalkersDef;
  readonly housing: HousingDef;
  readonly flood: FloodDef;
  readonly town: TownDef | null;
  readonly strands: StrandsDef | null;
  readonly keepers: KeepersDef | null;
  readonly families: FamiliesDef | null;
  readonly works: WorksDef | null;
}

const GOAL_KINDS = ["population", "stock", "housing_tier", "funds", "promises_kept", "strand", "knot", "monument"] as const;

function compileGoal(raw: unknown, path: string, refs: MissionRefs): GoalDef {
  const doc = asObject(raw, path);
  const kind = asEnum(doc["kind"], `${path}.kind`, GOAL_KINDS);
  const atLeast = (): number => asInt(doc["atLeast"], `${path}.atLeast`, 1, MAX_AMOUNT);
  switch (kind) {
    case "population":
    case "funds":
    case "promises_kept":
      rejectUnknownKeys(doc, path, ["kind", "atLeast"]);
      return { kind, atLeast: atLeast() };
    case "stock":
      rejectUnknownKeys(doc, path, ["kind", "good", "atLeast"]);
      // "all_food" stands for every food good together (PRD FR-MISS-03).
      return { kind, good: doc["good"] === "all_food" ? -1 : refIndex(refs.goods, doc["good"], `${path}.good`, "good"), atLeast: atLeast() };
    case "housing_tier":
      rejectUnknownKeys(doc, path, ["kind", "tier", "residents"]);
      return {
        kind,
        tier: refIndex(refs.housing.tiers, doc["tier"], `${path}.tier`, "housing tier"),
        residents: asInt(doc["residents"], `${path}.residents`, 1, MAX_AMOUNT),
      };
    case "strand":
      rejectUnknownKeys(doc, path, ["kind", "strand", "atLeast"]);
      return { kind, strand: refIndex(refs.strands?.strands ?? [], doc["strand"], `${path}.strand`, "strand"), atLeast: atLeast() };
    case "knot":
      rejectUnknownKeys(doc, path, ["kind", "knot"]);
      return { kind, knot: refIndex(refs.strands?.knots ?? [], doc["knot"], `${path}.knot`, "knot") };
    case "monument": {
      rejectUnknownKeys(doc, path, ["kind", "building"]);
      const building = refIndex(refs.buildings, doc["building"], `${path}.building`, "building");
      if ((refs.buildings[building]?.monument ?? null) === null) throw new ContentError(`${path}.building`, "not a monument");
      return { kind, building };
    }
  }
}

/** What a knot asks must be something the mission's buildings can give (PRD FR-MISS-06, content test). */
function knotFault(condition: KnotCondition, allowed: readonly BuildingKindDef[], paysItself: boolean, keepers: number, routes: number): string | null {
  switch (condition.kind) {
    case "water_share":
      return allowed.some((b) => Math.max(b.water?.level ?? 0, b.carriedWaterLevel) >= condition.waterLevel) ? null : `no allowed building gives water level ${String(condition.waterLevel)}`;
    case "service_share":
      return allowed.some((b) => b.service === condition.service) ? null : "no allowed building gives its service";
    case "no_empty_larder":
    case "food_in_store":
      return allowed.some((b) => b.storage !== null && b.storage.accepts.includes("food")) ? null : "no allowed building stores food";
    case "years_in_gain":
      return paysItself ? null : "the Council pays this town's wages";
    case "keepers_heard":
    case "feasts_held":
      return keepers > 0 ? null : "no Keeper has arrived";
    case "monument_stage":
    case "monument_complete":
      return allowed.some((b) => (b.monument ?? null) !== null) ? null : "no allowed building is a monument";
    case "routes_traded":
      return routes >= condition.routes ? null : "the mission has too few trade routes";
    case "labour_in_balance":
      return null;
  }
}

const STEP_KINDS = ["population", "watered", "stock", "fire_free_days", "housing_tier"] as const;

/** One step the Council pays for. A stock step must ask for more than the Council's own grain, or the gift would earn the payment. */
function compileStep(raw: unknown, path: string, refs: MissionRefs, grain: number): CouncilStepDef {
  const doc = asObject(raw, path);
  const kind = asEnum(doc["kind"], `${path}.kind`, STEP_KINDS);
  const atLeast = (): number => asInt(doc["atLeast"], `${path}.atLeast`, 1, MAX_AMOUNT);
  const rings = asInt(doc["rings"], `${path}.rings`, 1, MAX_AMOUNT);
  switch (kind) {
    case "population":
    case "watered":
      rejectUnknownKeys(doc, path, ["kind", "atLeast", "rings"]);
      return { kind, atLeast: atLeast(), rings };
    case "stock": {
      rejectUnknownKeys(doc, path, ["kind", "good", "atLeast", "rings"]);
      const amount = atLeast();
      if (amount <= grain) throw new ContentError(`${path}.atLeast`, "must be more than the Council's grain");
      return { kind, good: doc["good"] === "all_food" ? -1 : refIndex(refs.goods, doc["good"], `${path}.good`, "good"), atLeast: amount, rings };
    }
    case "fire_free_days":
      rejectUnknownKeys(doc, path, ["kind", "days", "residents", "rings"]);
      return {
        kind, days: asInt(doc["days"], `${path}.days`, 1, MAX_AMOUNT),
        residents: asInt(doc["residents"], `${path}.residents`, 1, MAX_AMOUNT), rings,
      };
    case "housing_tier":
      rejectUnknownKeys(doc, path, ["kind", "tier", "atLeast", "rings"]);
      return { kind, tier: refIndex(refs.housing.tiers, doc["tier"], `${path}.tier`, "housing tier"), atLeast: atLeast(), rings };
  }
}

const QUESTION_KINDS = ["stock", "fed", "watered", "growth", "calm"] as const;

function compileQuestion(raw: unknown, path: string, refs: MissionRefs, answerDays: number): CouncilQuestionDef {
  const doc = asObject(raw, path);
  const kind = asEnum(doc["kind"], `${path}.kind`, QUESTION_KINDS);
  const own: Readonly<Record<typeof kind, readonly string[]>> = {
    stock: ["good", "target", "fedPercent", "plotTiles"], fed: ["percent", "foodPercent"], watered: ["dryResidents"], growth: ["target"], calm: ["fireWithinDays"],
  };
  rejectUnknownKeys(doc, path, ["kind", "until", "rings", "residents", "when", ...own[kind]]);
  const amount = (key: string, low = 1, high = MAX_AMOUNT): number => asInt(doc[key], `${path}.${key}`, low, high);
  const month = refIndex(refs.calendar.months, doc["until"], `${path}.until`, "month");
  // Put on the first day of a year, it must leave more days than the steward has to answer.
  if ((month + 1) * refs.calendar.daysPerMonth <= answerDays) throw new ContentError(`${path}.until`, "over before the last day to answer");
  const base = { kind, month, rings: amount("rings"), residents: amount("residents"), when: asEnum(doc["when"], `${path}.when`, ["always", "playing", "governing"] as const) };
  const target = (): { percent: number; plus: number; step: number; most: number } => {
    const at = `${path}.target`;
    const rule = asObject(doc["target"], at);
    rejectUnknownKeys(rule, at, ["percent", "plus", "step", "most"]);
    return {
      percent: asInt(rule["percent"], `${at}.percent`, 0, 1000), plus: asInt(rule["plus"], `${at}.plus`, 0, MAX_AMOUNT),
      step: asInt(rule["step"], `${at}.step`, 1, MAX_AMOUNT), most: asInt(rule["most"], `${at}.most`, 1, MAX_AMOUNT),
    };
  };
  switch (kind) {
    case "stock":
      return {
        ...base, good: doc["good"] === "all_food" ? -1 : refIndex(refs.goods, doc["good"], `${path}.good`, "good"), ...target(),
        fedPercent: amount("fedPercent", 1, 100), low: amount("plotTiles"),
      };
    case "fed": {
      const [low, high] = asArray(doc["foodPercent"], `${path}.foodPercent`, 2).map((entry, i) => asInt(entry, `${path}.foodPercent[${String(i)}]`, 1, MAX_AMOUNT));
      if (low === undefined || high === undefined || low > high) throw new ContentError(`${path}.foodPercent`, "must be two numbers, the smaller first");
      return { ...base, percent: amount("percent", 1, 100), low, high };
    }
    case "watered":
      return { ...base, low: amount("dryResidents") };
    case "growth": {
      const rule = target();
      // More than the families that can come in the time is out of reach for every town.
      if (rule.plus > refs.housing.migrationMaxFamiliesPerMonth * refs.housing.migrationFamilySize * (month + 1)) throw new ContentError(`${path}.target.plus`, "more people than can arrive in the time");
      return { ...base, ...rule };
    }
    case "calm":
      return { ...base, high: amount("fireWithinDays") };
  }
}

function compileQuestions(raw: unknown, path: string, refs: MissionRefs, startYear: number): CouncilQuestionsDef | null {
  if (raw === null) return null;
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["fromYear", "askDays", "answerDays", "rows"]);
  const answerDays = asInt(doc["answerDays"], `${path}.answerDays`, 1, MAX_AMOUNT);
  const rows = asArray(doc["rows"], `${path}.rows`, 1);
  if (rows.length > MAX_STEPS) throw new ContentError(`${path}.rows`, `more than ${String(MAX_STEPS)} questions`);
  return {
    // The year a town is founded in has none: a newcomer is learning.
    fromYear: asInt(doc["fromYear"], `${path}.fromYear`, startYear + 1, 100000),
    askDays: asInt(doc["askDays"], `${path}.askDays`, 1, MAX_AMOUNT), answerDays,
    rows: rows.map((entry, i) => compileQuestion(entry, `${path}.rows[${String(i)}]`, refs, answerDays)),
  };
}

function compilePlan(
  raw: unknown, path: string, refs: MissionRefs,
  allowed: { roads: readonly number[]; buildings: readonly number[]; crops: readonly number[]; maxTier: number },
): ReferencePlanDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["housing", "plots", "buildings", "roads"]);
  const count = (value: unknown, at: string): number => asInt(value, at, 1, MAX_AMOUNT);
  const allowedBuilding = (value: unknown, at: string): number => {
    const index = refIndex(refs.buildings, value, at, "building");
    if (!allowed.buildings.includes(index)) throw new ContentError(at, `the mission does not allow "${String(refs.buildings[index]?.id)}"`);
    return index;
  };

  const housing = asObject(doc["housing"], `${path}.housing`);
  rejectUnknownKeys(housing, `${path}.housing`, ["lots", "tier", "better"]);
  const housingTier = refIndex(refs.housing.tiers, housing["tier"], `${path}.housing.tier`, "housing tier");
  if (housingTier > allowed.maxTier) throw new ContentError(`${path}.housing.tier`, "above the mission's highest housing tier");
  const houseLots = count(housing["lots"], `${path}.housing.lots`);
  let betterLots = 0;
  let betterTier = -1;
  if (housing["better"] !== undefined) {
    // Some of the lots, one step or more above the rest.
    const better = asObject(housing["better"], `${path}.housing.better`);
    rejectUnknownKeys(better, `${path}.housing.better`, ["lots", "tier"]);
    betterLots = asInt(better["lots"], `${path}.housing.better.lots`, 1, houseLots);
    betterTier = refIndex(refs.housing.tiers, better["tier"], `${path}.housing.better.tier`, "housing tier");
    if (betterTier <= housingTier || betterTier > allowed.maxTier) throw new ContentError(`${path}.housing.better.tier`, "must lie above the plan's tier and not above the mission's highest");
  }
  if (!refs.buildings.some((b, i) => b.role === "house" && allowed.buildings.includes(i))) {
    throw new ContentError(`${path}.housing`, "the mission allows no house kind");
  }

  const plots = asArray(doc["plots"], `${path}.plots`, 0).map((entry, i): PlanPlotDef => {
    const at = `${path}.plots[${String(i)}]`;
    const plot = asObject(entry, at);
    rejectUnknownKeys(plot, at, ["building", "count", "w", "h", "crop"]);
    const building = allowedBuilding(plot["building"], `${at}.building`);
    const rules = refs.buildings[building]?.plot ?? null;
    if (rules === null) throw new ContentError(`${at}.building`, "not a plot kind");
    const crop = refIndex(refs.goods, plot["crop"], `${at}.crop`, "good");
    if (!allowed.crops.includes(crop) || !rules.crops.some((c) => c.good === crop)) {
      throw new ContentError(`${at}.crop`, "not a crop this plot may grow in this mission");
    }
    return {
      building,
      count: count(plot["count"], `${at}.count`),
      w: asInt(plot["w"], `${at}.w`, rules.minSide, rules.maxSide),
      h: asInt(plot["h"], `${at}.h`, rules.minSide, rules.maxSide),
      crop,
    };
  });

  const buildings = asArray(doc["buildings"], `${path}.buildings`, 0).map((entry, i): PlanBuildingDef => {
    const at = `${path}.buildings[${String(i)}]`;
    const item = asObject(entry, at);
    rejectUnknownKeys(item, at, ["building", "count"]);
    const building = allowedBuilding(item["building"], `${at}.building`);
    const kind = refs.buildings[building] as BuildingKindDef;
    if (kind.plot !== null || kind.role === "house") throw new ContentError(`${at}.building`, "plots and house lots have their own plan entries");
    return { building, count: count(item["count"], `${at}.count`) };
  });
  requireUniqueIds(buildings.map((b) => String(b.building)), `${path}.buildings`);

  const roads = asArray(doc["roads"], `${path}.roads`, 0).map((entry, i): PlanRoadDef => {
    const at = `${path}.roads[${String(i)}]`;
    const item = asObject(entry, at);
    rejectUnknownKeys(item, at, ["road", "tiles"]);
    const road = refIndex(refs.roads, item["road"], `${at}.road`, "road");
    if (!allowed.roads.includes(road)) throw new ContentError(`${at}.road`, "the mission does not allow this road");
    return { road, tiles: count(item["tiles"], `${at}.tiles`) };
  });

  return { houseLots, housingTier, betterLots, betterTier, plots, buildings, roads };
}

/**
 * The grain the Council sends to the first granary. It is a start, not a goal met: it has to
 * stay under every stock goal of the mission, so that the gift alone never meets one.
 */
function councilGrain(value: unknown, path: string, goals: readonly GoalDef[]): number {
  const amount = asInt(value, path, 0, MAX_COUNCIL_GRAIN);
  for (const goal of goals) {
    if (goal.kind === "stock" && amount >= goal.atLeast) throw new ContentError(path, "the Council's grain must stay under every stock goal of the mission");
  }
  return amount;
}

function lowYearOf(raw: unknown, path: string, refs: MissionRefs): LowYearDef {
  if (refs.works === null) throw new ContentError(path, "the set has no data/works.json");
  return compileLowYear(raw, path, refs);
}

function thinPairOf(doc: Readonly<Record<string, unknown>>, path: string, refs: MissionRefs, partners: readonly string[]): ThinPairDef {
  if (refs.works === null) throw new ContentError(`${path}.thinPair`, "the set has no data/works.json");
  if (doc["lowYear"] !== undefined) throw new ContentError(`${path}.thinPair`, "a mission scripts one low flood or a pair, not both");
  return compileThinPair(doc["thinPair"], `${path}.thinPair`, refs, partners);
}

function compileMission(raw: unknown, path: string, refs: MissionRefs): MissionSpec {
  const doc = asObject(raw, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, [
    "_note", "id", "order", "townKey", "titleKey", "briefingKey", "map", "start", "allowedRoads", "allowedBuildings",
    "allowedCrops", "maxHousingTier", "floodWeights", "firstFloodStrength", "goals", "yearLimit", "referencePlan", "treasury", "questions",
    "foundingFamilies", "maxFamiliesPerMonth", "knots", "wareOrder", "familyWave", "visitors", "moreVisitors", "laterVisitors", "guests", "keepers", "families", "lowYear", "thinPair", "hallFrom", "requests", "trade",
  ]);

  const map = asObject(doc["map"], `${path}.map`);
  rejectUnknownKeys(map, `${path}.map`, ["id", "hash", "width", "height"]);
  const mapHash = map["hash"];
  if (mapHash !== null && (typeof mapHash !== "string" || !MAP_HASH_PATTERN.test(mapHash))) {
    throw new ContentError(`${path}.map.hash`, "expected a hex hash, or null while the map is not frozen");
  }

  const start = asObject(doc["start"], `${path}.start`);
  rejectUnknownKeys(start, `${path}.start`, ["year", "month", "day", "funds", "councilPaysWages", "look"]);

  const treasury = asObject(doc["treasury"], `${path}.treasury`);
  rejectUnknownKeys(treasury, `${path}.treasury`, ["yearlyAllowance", "lowFundsBelow", "debtLimit", "debtOnlyFor", "rescueGift", "councilGrain", "steps", "valleySharePercent"]);

  const allowedRoads = refIndices(refs.roads, doc["allowedRoads"], `${path}.allowedRoads`, "road", 1);
  const allowedBuildings = refIndices(refs.buildings, doc["allowedBuildings"], `${path}.allowedBuildings`, "building", 1);
  const allowedCrops = refIndices(refs.goods, doc["allowedCrops"], `${path}.allowedCrops`, "good", 0);
  for (let i = 0; i < allowedCrops.length; i++) {
    const crop = allowedCrops[i] as number;
    const grown = allowedBuildings.some((b) => refs.buildings[b]?.plot?.crops.some((c) => c.good === crop) === true);
    if (!grown) throw new ContentError(`${path}.allowedCrops[${String(i)}]`, `no allowed plot grows "${String(refs.goods[crop]?.id)}"`);
  }
  const maxHousingTier = refIndex(refs.housing.tiers, doc["maxHousingTier"], `${path}.maxHousingTier`, "housing tier");

  // Flood weights: one entry per strength, by id, so a new strength cannot be forgotten.
  const rawWeights = asObject(doc["floodWeights"], `${path}.floodWeights`);
  rejectUnknownKeys(rawWeights, `${path}.floodWeights`, refs.flood.strengths.map((s) => s.id));
  const floodWeights = refs.flood.strengths.map((s) => asInt(rawWeights[s.id], `${path}.floodWeights.${s.id}`, 0, MAX_AMOUNT));
  if (floodWeights.every((w) => w === 0)) throw new ContentError(`${path}.floodWeights`, "every weight is 0");

  // The first flood may be named (null: drawn like every other year's); it must be a strength
  // the mission's own weights allow.
  let firstFlood: { firstFloodStrength: number } | null = null;
  if (doc["firstFloodStrength"] !== null) {
    const index = refIndex(refs.flood.strengths, doc["firstFloodStrength"], `${path}.firstFloodStrength`, "flood strength");
    if (floodWeights[index] === 0) throw new ContentError(`${path}.firstFloodStrength`, "the mission's weights rule this strength out");
    firstFlood = { firstFloodStrength: index };
  }

  const goals = asArray(doc["goals"], `${path}.goals`, 1).map((entry, i) => compileGoal(entry, `${path}.goals[${String(i)}]`, refs));
  for (let i = 0; i < goals.length; i++) {
    const goal = goals[i] as GoalDef;
    if (goal.kind === "housing_tier" && goal.tier > maxHousingTier) {
      throw new ContentError(`${path}.goals[${String(i)}].tier`, "above the mission's highest housing tier");
    }
  }

  goals.forEach((goal, i) => {
    if (goal.kind === "monument" && !allowedBuildings.includes(goal.building)) throw new ContentError(`${path}.goals[${String(i)}].building`, "the mission does not allow it");
  });

  const grain = councilGrain(treasury["councilGrain"], `${path}.treasury.councilGrain`, goals);
  const debtOnlyFor = treasury["debtOnlyFor"] === null ? null : refIndices(refs.buildings, treasury["debtOnlyFor"], `${path}.treasury.debtOnlyFor`, "building", 1);
  for (const index of debtOnlyFor ?? []) {
    if (!allowedBuildings.includes(index)) throw new ContentError(`${path}.treasury.debtOnlyFor`, `the mission does not allow "${String(refs.buildings[index]?.id)}"`);
  }
  const steps = asArray(treasury["steps"], `${path}.treasury.steps`, 0);
  const councilPaysWages = asBool(start["councilPaysWages"], `${path}.start.councilPaysWages`);
  // A town that pays its own hands needs the rules for it, and a way to earn.
  if (!councilPaysWages && refs.town === null) throw new ContentError(`${path}.start.councilPaysWages`, "this data set has no town rules: nothing would pay the wages");
  if (!councilPaysWages && !allowedBuildings.includes(refs.town?.taxHall ?? -1)) throw new ContentError(`${path}.allowedBuildings`, "a town that pays its wages must be allowed the hall that gathers its tax");

  const knots = doc["knots"] === undefined ? [] : refIndices(refs.strands?.knots ?? [], doc["knots"], `${path}.knots`, "knot", 1);
  const allowedKinds = allowedBuildings.map((index) => refs.buildings[index] as BuildingKindDef);
  const startYear = asInt(start["year"], `${path}.start.year`, 1, 100000);
  const { arrived: keepers, coming: keepersComing, toll: silentToll } = compileArrived(doc["keepers"], `${path}.keepers`, refs.keepers, allowedKinds, refs.calendar, startYear);
  // The most a Keeper can add to what partners pay (`prices`): with it, too, nothing may be bought here and sold there at a gain.
  const dearer = Math.max(0, ...[...keepers, ...keepersComing.map((row) => row.keeper)].flatMap((keeper) => (refs.keepers?.keepers[keeper]?.boons ?? []).filter((boon) => boon.what === "prices").map((boon) => boon.amount)));
  const trade = doc["trade"] === undefined ? null : compileTrade(doc["trade"], `${path}.trade`, refs, allowedKinds, startYear, dearer);
  knots.forEach((index, i) => {
    const fault = knotFault((refs.strands as StrandsDef).knots[index]?.condition as KnotCondition, allowedKinds, !councilPaysWages, keepers.length, trade?.routes.length ?? 0);
    if (fault !== null) throw new ContentError(`${path}.knots[${String(i)}]`, `this knot can never be tied here: ${fault}`);
  });
  const requests = doc["requests"] === undefined ? null : compileRequests(doc["requests"], `${path}.requests`, refs.goods, refs.calendar, asInt(start["year"], `${path}.start.year`, 1, 100000));
  if (trade === null && requests !== null && requests.rows.some((row) => row.turnRouteDays > 0)) throw new ContentError(`${path}.requests.rows`, "a turn that waits for a route, in a mission without routes");
  goals.forEach((goal, i) => {
    const at = `${path}.goals[${String(i)}]`;
    if (goal.kind === "strand" && knots.filter((index) => refs.strands?.knots[index]?.strand === goal.strand).length < goal.atLeast) {
      throw new ContentError(at, "the mission has fewer knots on this strand than the goal asks for");
    }
    if (goal.kind === "promises_kept" && requests === null) throw new ContentError(at, "nobody asks for anything in this mission");
    if (goal.kind === "knot" && !knots.includes(goal.knot)) throw new ContentError(at, "the mission does not have this knot");
  });

  let wareOrder: MissionSpec["wareOrder"] = null;
  if (doc["wareOrder"] !== undefined) {
    wareOrder = compileWareOrder(doc["wareOrder"], `${path}.wareOrder`, refs.goods, refs.calendar);
    for (const good of wareOrder.goods) {
      const made = allowedKinds.some((b) => b.producer?.recipes.some((recipe) => recipe.output.good === good) === true);
      if (!made) throw new ContentError(`${path}.wareOrder.goods`, `no allowed building makes "${String(refs.goods[good]?.id)}"`);
    }
  }
  if (steps.length > MAX_STEPS) throw new ContentError(`${path}.treasury.steps`, `more than ${String(MAX_STEPS)} steps`);
  const councilSteps = steps.map((entry, i) => compileStep(entry, `${path}.treasury.steps[${String(i)}]`, refs, grain));
  councilSteps.forEach((step, i) => {
    if (step.kind === "housing_tier" && step.tier > maxHousingTier) throw new ContentError(`${path}.treasury.steps[${String(i)}].tier`, "above the mission's highest housing tier");
  });

  const visitors = doc["visitors"] === undefined || doc["visitors"] === null ? null : compileVisitors(doc["visitors"], `${path}.visitors`, refs, allowedKinds);
  const moreVisitors = doc["moreVisitors"] === undefined ? [] : compileMoreVisitors(doc["moreVisitors"], `${path}.moreVisitors`, refs, allowedKinds, visitors);

  let hallFrom: MissionSpec["hallFrom"];
  if (doc["hallFrom"] !== undefined) {
    const from = asObject(doc["hallFrom"], `${path}.hallFrom`);
    rejectUnknownKeys(from, `${path}.hallFrom`, ["residents", "deed"]);
    const good = refIndex(refs.goods, from["deed"], `${path}.hallFrom.deed`, "good");
    if (!councilSteps.some((step) => step.kind === "stock" && step.good === good)) throw new ContentError(`${path}.hallFrom.deed`, "the Council pays for no deed with this good");
    if (!allowedKinds.some((kind) => kind.role === "hall")) throw new ContentError(`${path}.hallFrom`, "the mission allows no hall");
    hallFrom = { residents: asInt(from["residents"], `${path}.hallFrom.residents`, 1, MAX_AMOUNT), good };
  }

  return {
    id: asId(doc["id"], `${path}.id`),
    order: asInt(doc["order"], `${path}.order`, 1, 1000),
    townKey: asTextKey(doc["townKey"], `${path}.townKey`),
    titleKey: asTextKey(doc["titleKey"], `${path}.titleKey`),
    briefingKey: asTextKey(doc["briefingKey"], `${path}.briefingKey`),
    mapId: asId(map["id"], `${path}.map.id`),
    mapHash,
    mapWidth: asInt(map["width"], `${path}.map.width`, 1, MAX_MAP_SIDE),
    mapHeight: asInt(map["height"], `${path}.map.height`, 1, MAX_MAP_SIDE),
    startYear: asInt(start["year"], `${path}.start.year`, 1, 100000),
    startMonth: refIndex(refs.calendar.months, start["month"], `${path}.start.month`, "month"),
    startDay: asInt(start["day"], `${path}.start.day`, 1, refs.calendar.daysPerMonth) - 1,
    startLook: start["look"] === undefined ? null : startLookOf(start["look"], `${path}.start.look`, map, `${path}.map`),
    startFunds: asInt(start["funds"], `${path}.start.funds`, 0, MAX_AMOUNT),
    councilPaysWages,
    yearlyAllowance: asInt(treasury["yearlyAllowance"], `${path}.treasury.yearlyAllowance`, 0, MAX_AMOUNT),
    lowFunds: asInt(treasury["lowFundsBelow"], `${path}.treasury.lowFundsBelow`, 0, MAX_AMOUNT),
    debtLimit: treasury["debtLimit"] === null ? null : asInt(treasury["debtLimit"], `${path}.treasury.debtLimit`, -MAX_AMOUNT, 0),
    debtOnlyFor,
    rescueGift: treasury["rescueGift"] === null ? null : asInt(treasury["rescueGift"], `${path}.treasury.rescueGift`, 0, MAX_AMOUNT),
    councilSteps,
    councilQuestions: compileQuestions(doc["questions"], `${path}.questions`, refs, asInt(start["year"], `${path}.start.year`, 1, 100000)),
    councilGrain: grain,
    allowedRoads,
    allowedBuildings,
    allowedCrops,
    maxHousingTier,
    floodWeights,
    ...firstFlood,
    goals,
    yearLimit: doc["yearLimit"] === null ? null : asInt(doc["yearLimit"], `${path}.yearLimit`, 1, 100000),
    plan: compilePlan(doc["referencePlan"], `${path}.referencePlan`, refs, {
      roads: allowedRoads, buildings: allowedBuildings, crops: allowedCrops, maxTier: maxHousingTier,
    }),
    foundingFamilies: doc["foundingFamilies"] === undefined ? 0 : asInt(doc["foundingFamilies"], `${path}.foundingFamilies`, 0, MAX_AMOUNT),
    maxFamiliesPerMonth: doc["maxFamiliesPerMonth"] === undefined ? null : asInt(doc["maxFamiliesPerMonth"], `${path}.maxFamiliesPerMonth`, 1, MAX_AMOUNT),
    knots,
    wareOrder,
    valleySharePercent: treasury["valleySharePercent"] === undefined ? 0 : asInt(treasury["valleySharePercent"], `${path}.treasury.valleySharePercent`, 0, 100),
    requests,
    trade,
    visitors,
    moreVisitors,
    laterVisitors: doc["laterVisitors"] === undefined ? [] : compileLaterVisitors(doc["laterVisitors"], `${path}.laterVisitors`, refs, allowedKinds, visitors),
    guests: doc["guests"] === undefined ? null : compileGuests(doc["guests"], `${path}.guests`, refs, allowedKinds, visitors, moreVisitors),
    keepers, keepersComing,
    families: doc["families"] === undefined ? null : compileMissionFamilies(doc["families"], `${path}.families`, refs.families),
    lowYear: doc["lowYear"] === undefined ? null : lowYearOf(doc["lowYear"], `${path}.lowYear`, refs),
    ...(silentToll === 0 ? {} : { silentToll }),
    ...(doc["thinPair"] === undefined ? {} : { thinPair: thinPairOf(doc, path, refs, trade?.routes.map((route) => route.partner) ?? []) }),
    ...(hallFrom === undefined ? {} : { hallFrom }),
    familyWave: doc["familyWave"] === undefined ? null : compileFamilyWave(doc["familyWave"], `${path}.familyWave`),
  };
}

/** The furthest zoom step of the view: ZOOM_STEPS_PIXELS_PER_UNIT of the renderer has six. */
const FURTHEST_ZOOM_STEP = 5;

/** What the first view opens on. It must lie on the mission's map. */
function startLookOf(raw: unknown, path: string, map: Readonly<Record<string, unknown>>, mapPath: string): NonNullable<MissionSpec["startLook"]> {
  const look = asObject(raw, path);
  rejectUnknownKeys(look, path, ["x", "y", "zoomStep", "tall", "low"]);
  const place = (from: Readonly<Record<string, unknown>>, at: string): StartLook => ({
    x: asInt(from["x"], `${at}.x`, 0, asInt(map["width"], `${mapPath}.width`, 1, MAX_MAP_SIDE) - 1),
    y: asInt(from["y"], `${at}.y`, 0, asInt(map["height"], `${mapPath}.height`, 1, MAX_MAP_SIDE) - 1),
    zoomStep: from["zoomStep"] === undefined ? null : asInt(from["zoomStep"], `${at}.zoomStep`, 0, FURTHEST_ZOOM_STEP),
  });
  const inWindow = (name: "tall" | "low"): StartLook | null => {
    if (look[name] === undefined) return null;
    const own = asObject(look[name], `${path}.${name}`);
    rejectUnknownKeys(own, `${path}.${name}`, ["x", "y", "zoomStep"]);
    return place(own, `${path}.${name}`);
  };
  return { ...place(look, path), tall: inWindow("tall"), low: inWindow("low") };
}

/** Compiles every mission file and sorts the missions into campaign order. */
export function compileMissions(files: readonly unknown[], refs: MissionRefs): MissionSpec[] {
  const missions = files.map((file, i) => compileMission(file, `missions[${String(i)}]`, refs));
  requireUniqueIds(missions.map((m) => m.id), "missions");
  requireUniqueIds(missions.map((m) => `order ${String(m.order)}`), "missions");
  return missions.sort((a, b) => a.order - b.order);
}
