// Data set 2 (roadmap M2-02): what makes a village a town. The blocks a building record may
// carry (producer, site rule, stamp), the town rules (data/town-rules.json), the strands and
// knots of the reed crown (data/strands.json) and the bounds of closure lines B and C. A data
// set without these documents skips the functions that read them.
import { MOST_CORDS } from "../schema/keepers";
import type {
  BuildingKindDef, CalendarDef, EconomyDef, GoodDef, HousingDef, LabourDef, MoodDef, RoadKindDef, ServiceDef, TerrainKindDef,
  WalkerKindDef,
} from "../schema/types";
import type {
  ClosureTownDef, FamilyWaveDef, GoodAmountDef, GroveDef, LeavesDef, KnotCondition, KnotDef, ProducerDef, RecipeDef, SiteDef, StampDef, StrandDef,
  StrandsDef, TownDef, TownRiskDef, WareOrderDef,
} from "../schema/town";
import { compileGathers } from "./works";
import {
  ContentError, asArray, asBool, asEnum, asId, asInt, asObject, asTextKey, refIndex, refIndices, rejectUnknownKeys, requireNote,
  requireUniqueIds,
} from "../schema/validate";

// Typing-slip guards, not gameplay rules.
const MAX_AMOUNT = 1000000;
const MAX_TILES = 1000;
const MAX_MONTHS = 1000;
const MAX_STORE = 65535; // an inventory counts each good in 16 bits
const MAX_CARTERS = 8;
const MAX_GROVE_AGE = 20;
/** The desirability layer adds stamps up to this reach (sim-core systems/desirability). */
const MAX_REACH = 32;
/** The core keeps one bit per knot in a 32-bit number, with room for the sign. */
const MAX_KNOTS = 30;

const percent = (value: unknown, path: string): number => asInt(value, path, 0, 100);

// ---------------------------------------------------------------------------------------
// Blocks of a building record
// ---------------------------------------------------------------------------------------

export function compileStamp(raw: unknown, path: string): StampDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["amount", "reach"]);
  const amount = asInt(doc["amount"], `${path}.amount`, -1000, 1000);
  if (amount === 0) throw new ContentError(`${path}.amount`, "a stamp of 0 changes nothing: leave the block out");
  return { amount, reach: asInt(doc["reach"], `${path}.reach`, 0, MAX_REACH) };
}

function compileAmount(raw: unknown, path: string, goods: readonly GoodDef[]): GoodAmountDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["good", "units"]);
  return { good: refIndex(goods, doc["good"], `${path}.good`, "good"), units: asInt(doc["units"], `${path}.units`, 1, MAX_STORE) };
}

export function compileProducer(
  raw: unknown, path: string, goods: readonly GoodDef[], calendar: CalendarDef, terrain: readonly TerrainKindDef[], carterOf: (value: unknown, path: string) => number,
): ProducerDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["recipes", "inputRoom", "outputRoom", "carter", "carters", "months", "gathers", "grove", "leaves"]);
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  const recipes = asArray(doc["recipes"], `${path}.recipes`, 1).map((entry, i): RecipeDef => {
    const at = `${path}.recipes[${String(i)}]`;
    const recipe = asObject(entry, at);
    rejectUnknownKeys(recipe, at, ["cycleDays", "inputs", "output"]);
    const inputs = asArray(recipe["inputs"], `${at}.inputs`, 0).map((item, j) => compileAmount(item, `${at}.inputs[${String(j)}]`, goods));
    const output = compileAmount(recipe["output"], `${at}.output`, goods);
    requireUniqueIds(inputs.map((input) => String(input.good)), `${at}.inputs`);
    if (inputs.some((input) => input.good === output.good)) throw new ContentError(`${at}.output`, "a recipe cannot make what it takes");
    return { cycleDays: asInt(recipe["cycleDays"], `${at}.cycleDays`, 1, daysPerYear), inputs, output };
  });
  const takes = recipes.some((recipe) => recipe.inputs.length > 0);
  const inputRoom = asInt(doc["inputRoom"], `${path}.inputRoom`, 0, MAX_STORE);
  if (takes !== inputRoom > 0) throw new ContentError(`${path}.inputRoom`, takes ? "a recipe with inputs needs room for them" : "a producer without inputs needs no room for them");
  const outputRoom = asInt(doc["outputRoom"], `${path}.outputRoom`, 1, MAX_STORE);
  recipes.forEach((recipe, i) => {
    const at = `${path}.recipes[${String(i)}]`;
    if (recipe.inputs.some((input) => input.units > inputRoom)) throw new ContentError(`${at}.inputs`, "one cycle takes more than the input room holds");
    if (recipe.output.units > outputRoom) throw new ContentError(`${at}.output`, "one cycle makes more than the output room holds");
  });
  const months = doc["months"] === undefined ? [] : refIndices(calendar.months, doc["months"], `${path}.months`, "month", 1).sort((a, b) => a - b);
  const gathers = doc["gathers"] === undefined ? null : compileGathers(doc["gathers"], `${path}.gathers`, terrain);
  if (gathers !== null && (months.length === 0 || takes)) throw new ContentError(`${path}.gathers`, "who gathers what the flood left has a working season and takes nothing else");
  const grove = doc["grove"] === undefined ? null : compileGrove(doc["grove"], `${path}.grove`, recipes, calendar);
  if (grove !== null && (months.length > 0 || gathers !== null)) throw new ContentError(`${path}.grove`, "a grove is tended all year and gathers nothing from the flood");
  return {
    recipes, inputRoom, outputRoom, carterWalker: carterOf(doc["carter"], `${path}.carter`), carters: asInt(doc["carters"], `${path}.carters`, 1, MAX_CARTERS),
    months, gathers, grove, ...(doc["leaves"] === undefined ? {} : { leaves: compileLeaves(doc["leaves"], `${path}.leaves`, recipes, goods) }),
  };
}

function compileLeaves(raw: unknown, path: string, recipes: readonly RecipeDef[], goods: readonly GoodDef[]): LeavesDef {
  const leaves = compileAmount(raw, path, goods);
  if (goods[leaves.good]?.category !== "food" || !recipes.some((recipe) => recipe.inputs.some(({ good }) => good === leaves.good))) throw new ContentError(`${path}.good`, "only a food the workshop takes can be left to the stalls");
  return leaves;
}

function compileGrove(raw: unknown, path: string, recipes: readonly RecipeDef[], calendar: CalendarDef): GroveDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["growsInMonth", "fullYearMonths", "bearsFromAge", "picksInMonth", "youngWorkers"]);
  const months = calendar.months.length;
  const [recipe] = recipes;
  if (recipe === undefined || recipes.length !== 1 || recipe.inputs.length > 0 || recipe.cycleDays !== calendar.daysPerMonth * months) {
    throw new ContentError(path, "a grove has one recipe, without inputs, and its cycle is the whole year");
  }
  return {
    growsInMonth: refIndex(calendar.months, doc["growsInMonth"], `${path}.growsInMonth`, "month"),
    fullYearMonths: asInt(doc["fullYearMonths"], `${path}.fullYearMonths`, 1, months),
    bearsFromAge: asInt(doc["bearsFromAge"], `${path}.bearsFromAge`, 1, MAX_GROVE_AGE),
    picksInMonth: refIndex(calendar.months, doc["picksInMonth"], `${path}.picksInMonth`, "month"),
    youngWorkers: asInt(doc["youngWorkers"], `${path}.youngWorkers`, 1, MAX_AMOUNT),
  };
}

export function compileSite(raw: unknown, path: string, terrain: readonly TerrainKindDef[], goods: readonly GoodDef[]): SiteDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["resources", "terrain", "distance"]);
  // A map names its resources by the good they give, so a slip shows here and not on the map.
  const resources = refIndices(goods, doc["resources"], `${path}.resources`, "good", 0).map((g) => (goods[g] as GoodDef).id);
  const kinds = refIndices(terrain, doc["terrain"], `${path}.terrain`, "terrain", 0);
  if (resources.length + kinds.length === 0) throw new ContentError(path, "a site rule must name a resource or a terrain");
  return { resources, terrain: kinds, distance: asInt(doc["distance"], `${path}.distance`, 0, MAX_TILES) };
}

/** Checks that only show when every kind is known: nothing is made or needed that no store of the set can hold. */
export function checkChains(kinds: readonly BuildingKindDef[], goods: readonly GoodDef[]): void {
  for (const kind of kinds) {
    for (const recipe of kind.producer?.recipes ?? []) {
      for (const amount of [...recipe.inputs, recipe.output]) {
        const good = goods[amount.good] as GoodDef;
        if (!kinds.some((k) => k.storage !== null && k.storage.accepts.includes(good.category))) {
          throw new ContentError(`buildings.${kind.id}.producer`, `no building of the set stores "${good.id}"`);
        }
      }
      if (kind.site !== null && recipe.inputs.length === 0 && kind.site.resources.length > 0
        && !kind.site.resources.includes((goods[recipe.output.good] as GoodDef).id)) {
        throw new ContentError(`buildings.${kind.id}.site`, "the site rule does not name the good this building takes from the ground");
      }
    }
  }
}

// ---------------------------------------------------------------------------------------
// Town rules
// ---------------------------------------------------------------------------------------

/** The tables the town rules refer to. */
export interface TownRefs {
  readonly buildings: readonly BuildingKindDef[];
  readonly services: readonly ServiceDef[];
  readonly housing: HousingDef;
  readonly economy: EconomyDef;
  readonly labour: LabourDef;
}

const TOWN_KEYS = ["_note", "roads", "tax", "wages", "seasonalHandsAreIdle", "healService", "lentWhenNone", "mood", "production", "fullStore", "saleReserveMonths"];

/** The road kinds with the paving rules of the town rules added. */
export function paveRoads(roads: readonly RoadKindDef[], raw: unknown, housing: HousingDef): RoadKindDef[] {
  const doc = asObject(raw, "town");
  const paved = [...roads];
  const seen: string[] = [];
  asArray(doc["roads"], "town.roads", 0).forEach((entry, i) => {
    const path = `town.roads[${String(i)}]`;
    const sheet = asObject(entry, path);
    rejectUnknownKeys(sheet, path, ["id", "paveMinTier", "paveRadius", "desirability"]);
    const index = refIndex(roads, sheet["id"], `${path}.id`, "road");
    const kind = roads[index] as RoadKindDef;
    seen.push(kind.id);
    paved[index] = {
      ...kind,
      paving: { minTier: refIndex(housing.tiers, sheet["paveMinTier"], `${path}.paveMinTier`, "housing tier"), radius: asInt(sheet["paveRadius"], `${path}.paveRadius`, 1, MAX_TILES) },
      desirability: compileStamp(sheet["desirability"], `${path}.desirability`),
    };
  });
  requireUniqueIds(seen, "town.roads");
  return paved;
}

/** The mood weights of a town that pays its way: they take the place of economy.json's. */
export function compileTownMood(raw: unknown): MoodDef {
  const doc = asObject(asObject(raw, "town")["mood"], "town.mood");
  rejectUnknownKeys(doc, "town.mood", ["base", "employedBonus", "idlePenalty", "fedBonus", "hungryPenalty", "dryPenalty", "healedBonus"]);
  const bonus = (key: string): number => asInt(doc[key], `town.mood.${key}`, 0, 100);
  const penalty = (key: string): number => asInt(doc[key], `town.mood.${key}`, -100, 0);
  const mood: MoodDef = {
    base: percent(doc["base"], "town.mood.base"),
    employedBonus: bonus("employedBonus"), idlePenalty: penalty("idlePenalty"),
    fedBonus: bonus("fedBonus"), hungryPenalty: penalty("hungryPenalty"),
    dryPenalty: penalty("dryPenalty"), healedBonus: bonus("healedBonus"),
  };
  if (mood.base + mood.employedBonus + mood.fedBonus + mood.healedBonus > 100) throw new ContentError("town.mood", "the base and the bonuses sum to more than 100");
  if (mood.base + mood.idlePenalty + mood.hungryPenalty + mood.dryPenalty < 0) throw new ContentError("town.mood", "the base and the penalties sum to less than 0");
  return mood;
}

/**
 * The housing table of a town that pays its way: the tax of some tiers is its own
 * (`tax.perTenResidents`), everything else is the shared table's. A higher tier never pays less.
 */
export function townHousing(housing: HousingDef, raw: unknown): HousingDef {
  const own = asObject(asObject(raw, "town")["tax"], "town.tax")["perTenResidents"];
  if (own === undefined) return housing;
  const rings = new Map<number, number>();
  asArray(own, "town.tax.perTenResidents", 1).forEach((entry, i) => {
    const path = `town.tax.perTenResidents[${String(i)}]`;
    const row = asObject(entry, path);
    rejectUnknownKeys(row, path, ["tier", "rings"]);
    const tier = refIndex(housing.tiers, row["tier"], `${path}.tier`, "housing tier");
    if (rings.has(tier)) throw new ContentError(`${path}.tier`, "named twice");
    rings.set(tier, asInt(row["rings"], `${path}.rings`, 0, MAX_AMOUNT));
  });
  const tiers = housing.tiers.map((tier, i) => ({ ...tier, taxPerTenResidents: rings.get(i) ?? tier.taxPerTenResidents }));
  tiers.forEach((tier, i) => {
    if (i > 0 && tier.taxPerTenResidents < (tiers[i - 1]?.taxPerTenResidents ?? 0)) throw new ContentError("town.tax.perTenResidents", `tier "${tier.id}" would pay less than the tier below it`);
  });
  return { ...housing, tiers };
}

export function compileTown(raw: unknown, refs: TownRefs): TownDef {
  const doc = asObject(raw, "town");
  requireNote(doc, "town");
  rejectUnknownKeys(doc, "town", TOWN_KEYS);
  const { economy, labour, buildings, services } = refs;

  const tax = asObject(doc["tax"], "town.tax");
  rejectUnknownKeys(tax, "town.tax", ["hall", "service", "riseDelayMonths", "perTenResidents"]);
  const taxHall = refIndex(buildings, tax["hall"], "town.tax.hall", "building");
  if (buildings[taxHall]?.role !== "hall") throw new ContentError("town.tax.hall", "not a hall");
  const taxService = refIndex(services, tax["service"], "town.tax.service", "service");
  if (!buildings.some((b) => b.service === taxService)) throw new ContentError("town.tax.service", "no building sends out a walker for this service");
  const riseDelayByTaxStep = asArray(tax["riseDelayMonths"], "town.tax.riseDelayMonths", 1).map((entry, i) =>
    (entry === null ? -1 : asInt(entry, `town.tax.riseDelayMonths[${String(i)}]`, 1, MAX_MONTHS)));
  if (riseDelayByTaxStep.length !== economy.taxStepsPercent.length) throw new ContentError("town.tax.riseDelayMonths", "expected one entry per tax step");
  if (riseDelayByTaxStep[economy.defaultTaxStep] !== refs.housing.riseDelayMonths) {
    throw new ContentError("town.tax.riseDelayMonths", "the default tax step must keep the housing table's own delay");
  }
  for (let i = 1; i < riseDelayByTaxStep.length; i++) {
    const before = riseDelayByTaxStep[i - 1] as number;
    const here = riseDelayByTaxStep[i] as number;
    if (here !== -1 && (before === -1 || here < before)) throw new ContentError(`town.tax.riseDelayMonths[${String(i)}]`, "a higher tax must not let houses rise sooner");
  }

  const wages = asObject(doc["wages"], "town.wages");
  rejectUnknownKeys(wages, "town.wages", ["filledJobsOnly", "unpaidMood"]);
  const unpaidWagesMood = asInt(wages["unpaidMood"], "town.wages.unpaidMood", -100, 0);
  // Otherwise a town would be better off not paying than paying the lowest wage.
  if (unpaidWagesMood > -labour.defaultWageStep * labour.moodPerWageStep) {
    throw new ContentError("town.wages.unpaidMood", "unpaid wages must not weigh less than the lowest wage step");
  }

  const healService = refIndex(services, doc["healService"], "town.healService", "service");
  if (!buildings.some((b) => b.service === healService)) throw new ContentError("town.healService", "no building sends out a walker for this service");

  const lentWhenNone = refIndices(buildings, doc["lentWhenNone"], "town.lentWhenNone", "building", 1);
  if (lentWhenNone.some((kind) => buildings[kind]?.plot !== null)) throw new ContentError("town.lentWhenNone", "a drawn plot has no single price to lend");
  // A town at its limit that cannot build what gathers the tax would have no way back.
  if (!lentWhenNone.includes(taxHall) || !lentWhenNone.some((kind) => buildings[kind]?.service === taxService)) {
    throw new ContentError("town.lentWhenNone", "must name the tax hall and a building that sends out the reckoner");
  }

  const production = asObject(doc["production"], "town.production");
  rejectUnknownKeys(production, "town.production", ["sendAtPercent", "askAtPercent"]);
  const fullStore = asObject(doc["fullStore"], "town.fullStore");
  rejectUnknownKeys(fullStore, "town.fullStore", ["months", "families"]);
  return {
    taxHall,
    taxService,
    riseDelayByTaxStep,
    wagesForFilledJobsOnly: asBool(wages["filledJobsOnly"], "town.wages.filledJobsOnly"),
    unpaidWagesMood,
    lentWhenNone,
    seasonalHandsAreIdle: asBool(doc["seasonalHandsAreIdle"], "town.seasonalHandsAreIdle"),
    healService,
    sendAtPercent: asInt(production["sendAtPercent"], "town.production.sendAtPercent", 1, 100),
    askAtPercent: percent(production["askAtPercent"], "town.production.askAtPercent"),
    fullStoreMonths: asInt(fullStore["months"], "town.fullStore.months", 1, MAX_MONTHS),
    fullStoreFamilies: asInt(fullStore["families"], "town.fullStore.families", 0, MAX_AMOUNT),
    saleReserveMonths: asInt(doc["saleReserveMonths"], "town.saleReserveMonths", 0, MAX_MONTHS),
  };
}

// ---------------------------------------------------------------------------------------
// Wear, health and discontent
// ---------------------------------------------------------------------------------------

/** True for a kind that a walker who passes on the road always reaches: what may stand elsewhere must not wear. */
function isPassed(kind: BuildingKindDef, serviceRadius: number): boolean {
  return kind.roadAccess === "adjacent" || (kind.roadAccess === "within" && kind.roadDistance <= serviceRadius);
}

/**
 * Drawn plots, gardens and groves have no walls and never wear, nor does a kind that needs no road (a well): no mender could be sent to it. Nor does a
 * monument: it is built to outlast the town, and a site that fell in would take years of work with it.
 */
function wearsAtAll(kind: BuildingKindDef, serviceRadius: number): boolean {
  return kind.plot === null && kind.role !== "garden" && kind.role !== "monument"
    && (kind.producer?.grove ?? null) === null && isPassed(kind, serviceRadius);
}

export function compileTownRisk(raw: unknown, refs: TownRefs, town: TownDef | null, calendar: CalendarDef, serviceRadius: number): TownRiskDef {
  const doc = asObject(raw, "townRisk");
  requireNote(doc, "townRisk");
  rejectUnknownKeys(doc, "townRisk", ["_note", "wear", "health", "discontent"]);
  if (town === null) throw new ContentError("townRisk", "a set with these rules needs the town rules");
  const { buildings, services } = refs;
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;

  const wear = asObject(doc["wear"], "townRisk.wear");
  rejectUnknownKeys(wear, "townRisk.wear", ["service", "risePerMonth", "faster", "collapseChancePercentPerMonth"]);
  const service = refIndex(services, wear["service"], "townRisk.wear.service", "service");
  if (!buildings.some((b) => b.service === service)) throw new ContentError("townRisk.wear.service", "no building sends out a walker for this service");
  const usual = asInt(wear["risePerMonth"], "townRisk.wear.risePerMonth", 1, 100);
  const risePerMonth = buildings.map((kind) => (wearsAtAll(kind, serviceRadius) ? usual : 0));
  const seen: string[] = [];
  asArray(wear["faster"], "townRisk.wear.faster", 0).forEach((entry, i) => {
    const path = `townRisk.wear.faster[${String(i)}]`;
    const row = asObject(entry, path);
    rejectUnknownKeys(row, path, ["building", "perMonth"]);
    const kind = refIndex(buildings, row["building"], `${path}.building`, "building");
    if (risePerMonth[kind] === 0) throw new ContentError(`${path}.building`, "this kind never wears: a plot, a garden, a grove, or a building no mender is sure to pass");
    seen.push((buildings[kind] as BuildingKindDef).id);
    risePerMonth[kind] = asInt(row["perMonth"], `${path}.perMonth`, 1, 100);
  });
  requireUniqueIds(seen, "townRisk.wear.faster");

  const health = asObject(doc["health"], "townRisk.health");
  rejectUnknownKeys(health, "townRisk.health", [
    "parts", "goodWaterLevel", "goodFoodKinds", "roomPercent", "sickBelow", "noticeMonths", "sickChancePercentPerMonth", "sickDays",
    "visitSavesDays", "leavePercent", "maxSickPercent", "spreadPerThousandPerDay",
  ]);
  const parts = asObject(health["parts"], "townRisk.health.parts");
  rejectUnknownKeys(parts, "townRisk.health.parts", ["healer", "water", "food", "room"]);
  const points = (key: string): number => percent(parts[key], `townRisk.health.parts.${key}`);
  const number = (key: string, low: number, high: number): number => asInt(health[key], `townRisk.health.${key}`, low, high);
  const [healerPoints, waterPoints, foodPoints, roomPoints] = [points("healer"), points("water"), points("food"), points("room")];
  if (healerPoints + waterPoints + foodPoints + roomPoints !== 100) throw new ContentError("townRisk.health.parts", "the parts must sum to 100");
  const sickDays = number("sickDays", 1, Math.min(daysPerYear, 255));
  // Whether a healer came is read from the care the house still has when the sickness ends.
  if ((services[town.healService] as ServiceDef).durationDays <= sickDays) throw new ContentError("townRisk.health.sickDays", "a healer's care must last longer than a sickness");

  const discontent = asObject(doc["discontent"], "townRisk.discontent");
  rejectUnknownKeys(discontent, "townRisk.discontent", ["belowMood", "noticeMonths", "leavePercentAtZero"]);
  return {
    wear: { service, risePerMonth, collapseChancePercent: percent(wear["collapseChancePercentPerMonth"], "townRisk.wear.collapseChancePercentPerMonth") },
    health: {
      healerPoints, waterPoints, foodPoints, roomPoints,
      goodWaterLevel: number("goodWaterLevel", 1, 9),
      goodFoodKinds: number("goodFoodKinds", 1, 9),
      roomPercent: number("roomPercent", 1, 100),
      sickBelow: number("sickBelow", 0, 100),
      noticeMonths: number("noticeMonths", 1, MAX_MONTHS),
      sickChancePercent: number("sickChancePercentPerMonth", 0, 100),
      sickDays,
      visitSavesDays: number("visitSavesDays", 1, sickDays),
      leavePercent: number("leavePercent", 0, 100),
      maxSickPercent: number("maxSickPercent", 0, 100),
      spreadPerThousand: number("spreadPerThousandPerDay", 0, 1000),
    },
    discontent: {
      // Below the mood at which the last family still comes: a town does not lose and take in people at once.
      belowMood: asInt(discontent["belowMood"], "townRisk.discontent.belowMood", 1, refs.housing.migrationMinMood),
      noticeMonths: asInt(discontent["noticeMonths"], "townRisk.discontent.noticeMonths", 1, MAX_MONTHS),
      leavePercentAtZero: percent(discontent["leavePercentAtZero"], "townRisk.discontent.leavePercentAtZero"),
    },
  };
}

// ---------------------------------------------------------------------------------------
// Strands and knots
// ---------------------------------------------------------------------------------------

const KNOT_CONDITIONS = ["water_share", "service_share", "no_empty_larder", "food_in_store", "labour_in_balance", "years_in_gain", "keepers_heard", "feasts_held", "monument_stage", "monument_complete", "routes_traded"] as const;

function compileCondition(raw: unknown, path: string, services: readonly ServiceDef[]): KnotCondition {
  const doc = asObject(raw, path);
  const kind = asEnum(doc["kind"], `${path}.kind`, KNOT_CONDITIONS);
  const only = (...keys: string[]): void => rejectUnknownKeys(doc, path, ["kind", ...keys]);
  const share = (): number => asInt(doc["percent"], `${path}.percent`, 1, 100);
  const months = (): number => asInt(doc["months"], `${path}.months`, 1, MAX_MONTHS);
  switch (kind) {
    case "water_share":
      only("waterLevel", "percent");
      return { kind, waterLevel: asInt(doc["waterLevel"], `${path}.waterLevel`, 1, 9), percent: share() };
    case "service_share":
      only("service", "percent");
      return { kind, service: refIndex(services, doc["service"], `${path}.service`, "service"), percent: share() };
    case "no_empty_larder":
      only("months", "percent");
      return { kind, months: months(), percent: share() };
    case "food_in_store":
      only("months");
      return { kind, months: months() };
    case "labour_in_balance":
      only();
      return { kind };
    case "years_in_gain":
      only("years");
      return { kind, years: asInt(doc["years"], `${path}.years`, 1, 100) };
    case "keepers_heard":
      only("cords");
      return { kind, cords: asInt(doc["cords"], `${path}.cords`, 1, MOST_CORDS) };
    case "feasts_held":
      only("feasts", "months");
      // The state remembers the last two of every Keeper.
      return { kind, feasts: asInt(doc["feasts"], `${path}.feasts`, 1, 2), months: months() };
    case "monument_stage":
      only("years");
      return { kind, years: asInt(doc["years"], `${path}.years`, 1, 100) };
    case "monument_complete":
      only();
      return { kind };
    case "routes_traded":
      only("routes", "months");
      return { kind, routes: asInt(doc["routes"], `${path}.routes`, 1, 20), months: months() };
  }
}

export function compileStrands(raw: unknown, services: readonly ServiceDef[]): StrandsDef {
  const doc = asObject(raw, "strands");
  requireNote(doc, "strands");
  rejectUnknownKeys(doc, "strands", ["_note", "tieMonths", "looseMonths", "strands"]);
  const strands: StrandDef[] = [];
  const knots: KnotDef[] = [];
  asArray(doc["strands"], "strands.strands", 1).forEach((entry, s) => {
    const path = `strands.strands[${String(s)}]`;
    const strand = asObject(entry, path);
    rejectUnknownKeys(strand, path, ["id", "nameKey", "knots"]);
    strands.push({ id: asId(strand["id"], `${path}.id`), nameKey: asTextKey(strand["nameKey"], `${path}.nameKey`) });
    asArray(strand["knots"], `${path}.knots`, 0).forEach((item, k) => {
      const at = `${path}.knots[${String(k)}]`;
      const knot = asObject(item, at);
      rejectUnknownKeys(knot, at, ["id", "nameKey", "condition"]);
      knots.push({
        id: asId(knot["id"], `${at}.id`), nameKey: asTextKey(knot["nameKey"], `${at}.nameKey`), strand: s,
        condition: compileCondition(knot["condition"], `${at}.condition`, services),
      });
    });
  });
  requireUniqueIds(strands.map((s) => s.id), "strands.strands");
  requireUniqueIds(knots.map((k) => k.id), "strands.knots");
  if (knots.length > MAX_KNOTS) throw new ContentError("strands", "too many knots");
  const tieMonths = asInt(doc["tieMonths"], "strands.tieMonths", 1, MAX_MONTHS);
  // A knot that came loose faster than it is tied would flicker in a town on the line.
  return { tieMonths, looseMonths: asInt(doc["looseMonths"], "strands.looseMonths", tieMonths, MAX_MONTHS), strands, knots };
}

// ---------------------------------------------------------------------------------------
// Mission blocks
// ---------------------------------------------------------------------------------------

export function compileWareOrder(raw: unknown, path: string, goods: readonly GoodDef[], calendar: CalendarDef): WareOrderDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["goods", "fromYear", "untilMonth", "firstUnits", "stepUnits", "mostUnits", "leastUnits", "pricePercent"]);
  const units = (key: string, low: number, high: number): number => asInt(doc[key], `${path}.${key}`, low, high);
  const leastUnits = units("leastUnits", 1, MAX_STORE);
  const mostUnits = units("mostUnits", leastUnits, MAX_STORE);
  return {
    goods: refIndices(goods, doc["goods"], `${path}.goods`, "good", 1),
    fromYear: units("fromYear", 1, 1000),
    untilMonth: refIndex(calendar.months, doc["untilMonth"], `${path}.untilMonth`, "month"),
    firstUnits: units("firstUnits", leastUnits, mostUnits),
    stepUnits: units("stepUnits", 0, MAX_STORE),
    mostUnits,
    leastUnits,
    pricePercent: units("pricePercent", 1, 1000),
  };
}

export function compileFamilyWave(raw: unknown, path: string): FamilyWaveDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["families", "atResidents", "leadMonths"]);
  return {
    families: asInt(doc["families"], `${path}.families`, 1, MAX_AMOUNT),
    atResidents: asInt(doc["atResidents"], `${path}.atResidents`, 1, MAX_AMOUNT),
    // One at least: it is always told before it happens.
    leadMonths: asInt(doc["leadMonths"], `${path}.leadMonths`, 1, MAX_MONTHS),
  };
}

// ---------------------------------------------------------------------------------------
// Closure bounds
// ---------------------------------------------------------------------------------------

export function compileClosureTown(raw: unknown, buildings: readonly BuildingKindDef[]): ClosureTownDef {
  const doc = asObject(raw, "closureTown");
  requireNote(doc, "closureTown");
  rejectUnknownKeys(doc, "closureTown", ["_note", "minResidentsPerWorkshop", "firstTaxedHouse"]);
  return {
    minResidentsPerWorkshop: asInt(doc["minResidentsPerWorkshop"], "closureTown.minResidentsPerWorkshop", 1, MAX_AMOUNT),
    firstTaxedHouse: refIndices(buildings, doc["firstTaxedHouse"], "closureTown.firstTaxedHouse", "building", 1),
  };
}

/** The walker that carts goods for a building: it walks to a goal and carries something. */
export function carterIn(walkers: readonly WalkerKindDef[], value: unknown, path: string): number {
  const index = refIndex(walkers, value, path, "walker");
  const kind = walkers[index] as WalkerKindDef;
  if (kind.behaviour !== "destination" || kind.carry < 1) throw new ContentError(path, `walker "${kind.id}" cannot cart goods: expected a destination walker that carries`);
  return index;
}
