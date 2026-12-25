// Rule tables that are not kinds of things on the map: goods, services, housing tiers,
// flood, money and labour, risk, and the closure test's reference values.
import { GOOD_CATEGORIES } from "../schema/types";
import type {
  CalendarDef, ClosureDef, EconomyDef, FloodCurvePoint, FloodDef, FloodStrengthDef, GoodDef, HousingDef,
  HousingTierDef, LabourDef, MoodDef, RiskDef, WalkerKindDef, SectorDef, ServiceDef, TerrainKindDef, TownWantDef, TroubleDef,
} from "../schema/types";
import {
  ContentError, asArray, asEnum, asId, asInt, asObject, asTextKey, refIndex, refIndices, rejectUnknownKeys,
  requireNote, requireUniqueIds,
} from "../schema/validate";
import type { RawObject } from "../schema/validate";

// Structural limits and typing-slip guards, not gameplay rules.
const MAX_GOOD_KINDS = 256; // inventories index goods in 8 bits
const MAX_AMOUNT = 1000000;
const MAX_MONTHS = 1000;

function percent(value: unknown, path: string): number {
  return asInt(value, path, 0, 100);
}

/** Day of the year (0-based) of "day N of month M", with the month given by id. */
function dayOfYear(calendar: CalendarDef, doc: RawObject, path: string): { month: number; day: number; ofYear: number } {
  const month = refIndex(calendar.months, doc["month"], `${path}.month`, "month");
  const day = asInt(doc["day"], `${path}.day`, 1, calendar.daysPerMonth) - 1;
  return { month, day, ofYear: month * calendar.daysPerMonth + day };
}

export function compileGoods(files: readonly unknown[]): GoodDef[] {
  const kinds: GoodDef[] = [];
  for (let f = 0; f < files.length; f++) {
    const filePath = `goods[${String(f)}]`;
    const doc = asObject(files[f], filePath);
    requireNote(doc, filePath);
    rejectUnknownKeys(doc, filePath, ["_note", "kinds"]);
    const rawKinds = asArray(doc["kinds"], `${filePath}.kinds`, 0);
    for (let i = 0; i < rawKinds.length; i++) {
      const path = `${filePath}.kinds[${String(i)}]`;
      const kind = asObject(rawKinds[i], path);
      rejectUnknownKeys(kind, path, ["id", "nameKey", "category", "basePrice"]);
      kinds.push({
        id: asId(kind["id"], `${path}.id`),
        nameKey: asTextKey(kind["nameKey"], `${path}.nameKey`),
        category: asEnum(kind["category"], `${path}.category`, GOOD_CATEGORIES),
        basePrice: asInt(kind["basePrice"], `${path}.basePrice`, 1, MAX_AMOUNT),
      });
    }
  }
  if (kinds.length === 0) throw new ContentError("goods", "no goods");
  if (kinds.length > MAX_GOOD_KINDS) throw new ContentError("goods", "too many kinds");
  requireUniqueIds(kinds.map((k) => k.id), "goods.kinds");
  return kinds;
}

/** The services of the base table and, after them, those a later data set adds (one file per set). */
export function compileServices(raw: unknown, calendar: CalendarDef, more: readonly unknown[] = []): ServiceDef[] {
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  const kinds = [raw, ...more].flatMap((file, f) => {
    const filePath = f === 0 ? "services" : `moreServices[${String(f - 1)}]`;
    const doc = asObject(file, filePath);
    requireNote(doc, filePath);
    rejectUnknownKeys(doc, filePath, ["_note", "kinds"]);
    return asArray(doc["kinds"], `${filePath}.kinds`, 1).map((entry, i): ServiceDef => {
      const path = `${filePath}.kinds[${String(i)}]`;
      const kind = asObject(entry, path);
      rejectUnknownKeys(kind, path, ["id", "nameKey", "durationDays"]);
      return {
        id: asId(kind["id"], `${path}.id`),
        nameKey: asTextKey(kind["nameKey"], `${path}.nameKey`),
        durationDays: asInt(kind["durationDays"], `${path}.durationDays`, 1, daysPerYear),
      };
    });
  });
  requireUniqueIds(kinds.map((k) => k.id), "services.kinds");
  return kinds;
}

export function compileEconomy(raw: unknown, goods: readonly GoodDef[]): { economy: EconomyDef; labour: LabourDef; mood: MoodDef } {
  const doc = asObject(raw, "economy");
  requireNote(doc, "economy");
  rejectUnknownKeys(doc, "economy", [
    "_note", "taxStepsPercent", "defaultTaxPercent", "moodPerTaxStepAbove", "moodPerTaxStepBelow", "refundPercent",
    "fullRefundDays", "debtLimit", "rescueGift", "councilGrainGood", "labour", "mood",
  ]);
  const steps = (value: unknown, path: string, max: number): number[] => {
    const list = asArray(value, path, 1).map((entry, i) => asInt(entry, `${path}[${String(i)}]`, 0, max));
    for (let i = 1; i < list.length; i++) {
      if ((list[i] as number) <= (list[i - 1] as number)) throw new ContentError(path, "steps must rise");
    }
    return list;
  };
  /** The index of the step whose value is the default named in the file. */
  const stepOf = (list: readonly number[], value: unknown, path: string): number => {
    const index = list.indexOf(asInt(value, path, 0, MAX_AMOUNT));
    if (index < 0) throw new ContentError(path, "the default must be one of the steps");
    return index;
  };
  const taxStepsPercent = steps(doc["taxStepsPercent"], "economy.taxStepsPercent", 1000);
  const economy: EconomyDef = {
    taxStepsPercent,
    defaultTaxStep: stepOf(taxStepsPercent, doc["defaultTaxPercent"], "economy.defaultTaxPercent"),
    moodPerTaxStepAbove: asInt(doc["moodPerTaxStepAbove"], "economy.moodPerTaxStepAbove", -100, 0),
    moodPerTaxStepBelow: asInt(doc["moodPerTaxStepBelow"], "economy.moodPerTaxStepBelow", 0, 100),
    refundPercent: percent(doc["refundPercent"], "economy.refundPercent"),
    // A road tile counts its refund days in one byte of the grid.
    fullRefundDays: asInt(doc["fullRefundDays"], "economy.fullRefundDays", 0, 255),
    debtLimit: asInt(doc["debtLimit"], "economy.debtLimit", -MAX_AMOUNT, 0),
    rescueGift: asInt(doc["rescueGift"], "economy.rescueGift", 0, MAX_AMOUNT),
    councilGrainGood: refIndex(goods, doc["councilGrainGood"], "economy.councilGrainGood", "good"),
  };
  // The grain goes to a store that feeds the stalls, so it has to be something people eat.
  if (goods[economy.councilGrainGood]?.category !== "food") throw new ContentError("economy.councilGrainGood", "the Council's grain must be a food");

  const lab = asObject(doc["labour"], "economy.labour");
  rejectUnknownKeys(lab, "economy.labour", [
    "minEfficiencyPercent", "unemploymentWarnPercent", "shortageWarnPercent", "wageSteps", "defaultWage",
    "wageWorkers", "moodPerWageStep", "sectors",
  ]);
  const sectors = asArray(lab["sectors"], "economy.labour.sectors", 1).map((entry, i): SectorDef => {
    const path = `economy.labour.sectors[${String(i)}]`;
    const sector = asObject(entry, path);
    rejectUnknownKeys(sector, path, ["id", "nameKey"]);
    return { id: asId(sector["id"], `${path}.id`), nameKey: asTextKey(sector["nameKey"], `${path}.nameKey`) };
  });
  requireUniqueIds(sectors.map((s) => s.id), "economy.labour.sectors");
  const wageSteps = steps(lab["wageSteps"], "economy.labour.wageSteps", MAX_AMOUNT);
  const labour: LabourDef = {
    minEfficiencyPercent: percent(lab["minEfficiencyPercent"], "economy.labour.minEfficiencyPercent"),
    unemploymentWarnPercent: percent(lab["unemploymentWarnPercent"], "economy.labour.unemploymentWarnPercent"),
    shortageWarnPercent: percent(lab["shortageWarnPercent"], "economy.labour.shortageWarnPercent"),
    wageSteps,
    defaultWageStep: stepOf(wageSteps, lab["defaultWage"], "economy.labour.defaultWage"),
    wageWorkers: asInt(lab["wageWorkers"], "economy.labour.wageWorkers", 1, MAX_AMOUNT),
    moodPerWageStep: asInt(lab["moodPerWageStep"], "economy.labour.moodPerWageStep", 0, 100),
    sectors,
  };
  const rawMood = asObject(doc["mood"], "economy.mood");
  rejectUnknownKeys(rawMood, "economy.mood", ["base", "employedBonus", "idlePenalty", "fedBonus", "hungryPenalty", "dryPenalty"]);
  const mood: MoodDef = {
    base: percent(rawMood["base"], "economy.mood.base"),
    employedBonus: asInt(rawMood["employedBonus"], "economy.mood.employedBonus", 0, 100),
    idlePenalty: asInt(rawMood["idlePenalty"], "economy.mood.idlePenalty", -100, 0),
    fedBonus: asInt(rawMood["fedBonus"], "economy.mood.fedBonus", 0, 100),
    hungryPenalty: asInt(rawMood["hungryPenalty"], "economy.mood.hungryPenalty", -100, 0),
    dryPenalty: asInt(rawMood["dryPenalty"], "economy.mood.dryPenalty", -100, 0),
    healedBonus: 0, // no healer in a set whose mood comes from this file; see data/town-rules.json
  };
  // The parts are shown as signed numbers that sum to the mood (FR-HOUS-10), so the sum must stay on the scale.
  if (mood.base + mood.employedBonus + mood.fedBonus > 100) throw new ContentError("economy.mood", "the base and the two bonuses sum to more than 100");
  if (mood.base + mood.idlePenalty + mood.hungryPenalty + mood.dryPenalty < 0) throw new ContentError("economy.mood", "the base and the three penalties sum to less than 0");
  return { economy, labour, mood };
}

export function compileHousing(raw: unknown, goods: readonly GoodDef[], services: readonly ServiceDef[], walkers: readonly WalkerKindDef[]): HousingDef {
  const doc = asObject(raw, "housing");
  requireNote(doc, "housing");
  rejectUnknownKeys(doc, "housing", [
    "_note", "riseDelayMonths", "fallGraceMonths", "abandonMonths", "consumption", "larderMaxMonths", "migration", "tiers",
  ]);
  const consumption = asObject(doc["consumption"], "housing.consumption");
  rejectUnknownKeys(consumption, "housing.consumption", ["foodResidentsPerUnitMonth", "goodResidentsPerUnitMonth"]);
  const migration = asObject(doc["migration"], "housing.migration");
  rejectUnknownKeys(migration, "housing.migration", ["minMood", "maxFamiliesPerMonth", "familySize", "arriveWalker", "leaveWalker"]);
  const familyWalker = (value: unknown, path: string): number => {
    const index = refIndex(walkers, value, path, "walker");
    if (walkers[index]?.behaviour !== "destination" || walkers[index]?.offRoad !== true) {
      throw new ContentError(path, "a family walks to a goal and may cross open ground: expected a destination walker with offRoad");
    }
    return index;
  };

  const tiers: HousingTierDef[] = [];
  const rawTiers = asArray(doc["tiers"], "housing.tiers", 1);
  for (let i = 0; i < rawTiers.length; i++) {
    const path = `housing.tiers[${String(i)}]`;
    const tier = asObject(rawTiers[i], path);
    rejectUnknownKeys(tier, path, [
      "id", "nameKey", "capacity", "minDesirability", "waterLevel", "foodKinds", "addsGoods", "addsServices",
      "worship", "taxPerTenResidents", "workforcePercent",
    ]);
    const below = tiers[i - 1];
    const addsGoods = refIndices(goods, tier["addsGoods"], `${path}.addsGoods`, "good", 0);
    const addsServices = refIndices(services, tier["addsServices"], `${path}.addsServices`, "service", 0);
    const compiled: HousingTierDef = {
      id: asId(tier["id"], `${path}.id`),
      nameKey: asTextKey(tier["nameKey"], `${path}.nameKey`),
      capacity: asInt(tier["capacity"], `${path}.capacity`, 1, 10000),
      minDesirability: tier["minDesirability"] === null ? null : asInt(tier["minDesirability"], `${path}.minDesirability`, -1000, 1000),
      waterLevel: asInt(tier["waterLevel"], `${path}.waterLevel`, 0, 9),
      foodKinds: asInt(tier["foodKinds"], `${path}.foodKinds`, 0, goods.length),
      addsGoods,
      addsServices,
      goods: [...(below?.goods ?? []), ...addsGoods],
      services: [...(below?.services ?? []), ...addsServices],
      worship: asInt(tier["worship"], `${path}.worship`, 0, 100),
      taxPerTenResidents: asInt(tier["taxPerTenResidents"], `${path}.taxPerTenResidents`, 0, MAX_AMOUNT),
      workforcePercent: percent(tier["workforcePercent"], `${path}.workforcePercent`),
    };
    // "Requirements accumulate" (PRD 8.4): a higher tier never asks for less, or holds fewer.
    if (below !== undefined) {
      const falls = compiled.capacity <= below.capacity || compiled.waterLevel < below.waterLevel
        || compiled.foodKinds < below.foodKinds || compiled.worship < below.worship
        || (below.minDesirability !== null && (compiled.minDesirability === null || compiled.minDesirability < below.minDesirability));
      if (falls) throw new ContentError(path, "a tier must hold more and need at least as much as the tier below it");
    }
    requireUniqueIds(compiled.goods.map(String), `${path}.addsGoods`);
    requireUniqueIds(compiled.services.map(String), `${path}.addsServices`);
    tiers.push(compiled);
  }
  requireUniqueIds(tiers.map((t) => t.id), "housing.tiers");

  return {
    riseDelayMonths: asInt(doc["riseDelayMonths"], "housing.riseDelayMonths", 1, MAX_MONTHS),
    fallGraceMonths: asInt(doc["fallGraceMonths"], "housing.fallGraceMonths", 1, MAX_MONTHS),
    abandonMonths: asInt(doc["abandonMonths"], "housing.abandonMonths", 1, MAX_MONTHS),
    foodResidentsPerUnitMonth: asInt(consumption["foodResidentsPerUnitMonth"], "housing.consumption.foodResidentsPerUnitMonth", 1, MAX_AMOUNT),
    goodResidentsPerUnitMonth: asInt(consumption["goodResidentsPerUnitMonth"], "housing.consumption.goodResidentsPerUnitMonth", 1, MAX_AMOUNT),
    larderMaxMonths: asInt(doc["larderMaxMonths"], "housing.larderMaxMonths", 1, MAX_MONTHS),
    migrationMinMood: percent(migration["minMood"], "housing.migration.minMood"),
    migrationMaxFamiliesPerMonth: asInt(migration["maxFamiliesPerMonth"], "housing.migration.maxFamiliesPerMonth", 1, MAX_AMOUNT),
    migrationFamilySize: asInt(migration["familySize"], "housing.migration.familySize", 1, 1000),
    migrationArriveWalker: familyWalker(migration["arriveWalker"], "housing.migration.arriveWalker"),
    migrationLeaveWalker: familyWalker(migration["leaveWalker"], "housing.migration.leaveWalker"),
    tiers,
  };
}

export function compileFlood(raw: unknown, calendar: CalendarDef, terrain: readonly TerrainKindDef[]): FloodDef {
  const doc = asObject(raw, "flood");
  requireNote(doc, "flood");
  rejectUnknownKeys(doc, "flood", [
    "_note", "strengths", "curve", "lowWaterLevel", "floodableTerrain", "forecast", "fertility",
    "waterlogRepairCostPercent", "groundwater",
  ]);

  const strengths = asArray(doc["strengths"], "flood.strengths", 1).map((entry, i): FloodStrengthDef => {
    const path = `flood.strengths[${String(i)}]`;
    const strength = asObject(entry, path);
    rejectUnknownKeys(strength, path, ["id", "nameKey", "weight", "peakLevelSteps"]);
    return {
      id: asId(strength["id"], `${path}.id`),
      nameKey: asTextKey(strength["nameKey"], `${path}.nameKey`),
      weight: asInt(strength["weight"], `${path}.weight`, 0, MAX_AMOUNT),
      peakLevelSteps: asInt(strength["peakLevelSteps"], `${path}.peakLevelSteps`, 0, 255),
    };
  });
  requireUniqueIds(strengths.map((s) => s.id), "flood.strengths");
  for (let i = 1; i < strengths.length; i++) {
    if ((strengths[i] as FloodStrengthDef).peakLevelSteps <= (strengths[i - 1] as FloodStrengthDef).peakLevelSteps) {
      throw new ContentError(`flood.strengths[${String(i)}].peakLevelSteps`, "strengths are listed weakest first");
    }
  }
  if (strengths.every((s) => s.weight === 0)) throw new ContentError("flood.strengths", "every weight is 0");

  // Tile heights are one byte: the highest peak must still be a height.
  const lowWaterLevel = asInt(doc["lowWaterLevel"], "flood.lowWaterLevel", 0, 255);
  const highest = strengths[strengths.length - 1] as FloodStrengthDef;
  if (lowWaterLevel + highest.peakLevelSteps > 255) throw new ContentError("flood.lowWaterLevel", "the highest peak is above the height range");

  const curve = asArray(doc["curve"], "flood.curve", 2).map((entry, i): FloodCurvePoint => {
    const path = `flood.curve[${String(i)}]`;
    const point = asObject(entry, path);
    rejectUnknownKeys(point, path, ["month", "day", "percentOfPeak"]);
    return { dayOfYear: dayOfYear(calendar, point, path).ofYear, percentOfPeak: percent(point["percentOfPeak"], `${path}.percentOfPeak`) };
  });
  for (let i = 1; i < curve.length; i++) {
    if ((curve[i] as FloodCurvePoint).dayOfYear <= (curve[i - 1] as FloodCurvePoint).dayOfYear) {
      throw new ContentError(`flood.curve[${String(i)}]`, "curve points must be in date order");
    }
  }
  if (curve[0]?.percentOfPeak !== 0 || curve[curve.length - 1]?.percentOfPeak !== 0) {
    throw new ContentError("flood.curve", "the curve must start and end at low water (0)");
  }
  if (!curve.some((p) => p.percentOfPeak === 100)) throw new ContentError("flood.curve", "the curve never reaches the peak (100)");

  const forecast = asObject(doc["forecast"], "flood.forecast");
  rejectUnknownKeys(forecast, "flood.forecast", ["month", "day", "accuracyPercent"]);
  const forecastDate = dayOfYear(calendar, forecast, "flood.forecast");
  const fertility = asObject(doc["fertility"], "flood.fertility");
  rejectUnknownKeys(fertility, "flood.fertility", ["perFloodedDay", "cap", "carryOverPercent"]);
  const groundwater = asObject(doc["groundwater"], "flood.groundwater");
  rejectUnknownKeys(groundwater, "flood.groundwater", ["distance", "terrain"]);

  return {
    strengths,
    curve,
    forecastMonth: forecastDate.month,
    forecastDay: forecastDate.day,
    forecastAccuracyPercent: percent(forecast["accuracyPercent"], "flood.forecast.accuracyPercent"),
    fertilityPerFloodedDay: asInt(fertility["perFloodedDay"], "flood.fertility.perFloodedDay", 0, 255),
    fertilityCap: asInt(fertility["cap"], "flood.fertility.cap", 1, 255), // the fertility layer is 8 bits
    fertilityCarryOverPercent: percent(fertility["carryOverPercent"], "flood.fertility.carryOverPercent"),
    waterlogRepairCostPercent: percent(doc["waterlogRepairCostPercent"], "flood.waterlogRepairCostPercent"),
    lowWaterLevel,
    floodableTerrain: refIndices(terrain, doc["floodableTerrain"], "flood.floodableTerrain", "terrain", 1),
    groundwaterDistance: asInt(groundwater["distance"], "flood.groundwater.distance", 0, 1000),
    groundwaterTerrain: refIndices(terrain, groundwater["terrain"], "flood.groundwater.terrain", "terrain", 1),
  };
}

export function compileRisk(raw: unknown, calendar: CalendarDef, services: readonly ServiceDef[]): RiskDef {
  const doc = asObject(raw, "risk");
  requireNote(doc, "risk");
  rejectUnknownKeys(doc, "risk", ["_note", "markerAt", "eventAt", "eventChancePercentPerMonth", "rebuildCostPercent", "fire"]);
  const fire = asObject(doc["fire"], "risk.fire");
  rejectUnknownKeys(fire, "risk.fire", ["burnDays", "spreadPercentPerDay", "spreadAboveRisk", "wardenService"]);
  const eventAt = asInt(doc["eventAt"], "risk.eventAt", 1, 100);
  return {
    markerAt: asInt(doc["markerAt"], "risk.markerAt", 1, eventAt),
    eventAt,
    eventChancePercentPerMonth: percent(doc["eventChancePercentPerMonth"], "risk.eventChancePercentPerMonth"),
    fireBurnDays: asInt(fire["burnDays"], "risk.fire.burnDays", 1, calendar.daysPerMonth * calendar.months.length),
    fireSpreadPercentPerDay: percent(fire["spreadPercentPerDay"], "risk.fire.spreadPercentPerDay"),
    fireSpreadAboveRisk: asInt(fire["spreadAboveRisk"], "risk.fire.spreadAboveRisk", 0, eventAt),
    rebuildCostPercent: percent(doc["rebuildCostPercent"], "risk.rebuildCostPercent"),
    fireService: refIndex(services, fire["wardenService"], "risk.fire.wardenService", "service"),
  };
}

export function compileClosure(raw: unknown, housing: HousingDef): ClosureDef {
  const doc = asObject(raw, "closure");
  requireNote(doc, "closure");
  rejectUnknownKeys(doc, "closure", [
    "_note", "referencePlotSide", "typicalFertilityPercent", "referenceTier", "minEatersPerStaffingResident",
    "minResidentsFedPerFoodWorker",
  ]);
  return {
    referencePlotSide: asInt(doc["referencePlotSide"], "closure.referencePlotSide", 1, 64),
    typicalFertilityPercent: percent(doc["typicalFertilityPercent"], "closure.typicalFertilityPercent"),
    referenceTier: refIndex(housing.tiers, doc["referenceTier"], "closure.referenceTier", "housing tier"),
    minEatersPerStaffingResident: asInt(doc["minEatersPerStaffingResident"], "closure.minEatersPerStaffingResident", 1, 1000),
    minResidentsFedPerFoodWorker: asInt(doc["minResidentsFedPerFoodWorker"], "closure.minResidentsFedPerFoodWorker", 1, 1000),
    town: null,
  };
}

export function compileTrouble(raw: unknown): TroubleDef {
  const doc = asObject(raw, "trouble");
  requireNote(doc, "trouble");
  rejectUnknownKeys(doc, "trouble", ["_note", "lost", "famine", "thirst"]);
  const lost = asObject(doc["lost"], "trouble.lost");
  rejectUnknownKeys(lost, "trouble.lost", ["stoodAt", "fewResidents", "fewMonths"]);
  const want = (name: "famine" | "thirst"): TownWantDef => {
    const path = `trouble.${name}`;
    const entry = asObject(doc[name], path);
    rejectUnknownKeys(entry, path, ["townSharePercent", "months", "leaveChancePercent"]);
    return {
      townSharePercent: percent(entry["townSharePercent"], `${path}.townSharePercent`),
      months: asInt(entry["months"], `${path}.months`, 1, MAX_MONTHS),
      leaveChancePercent: percent(entry["leaveChancePercent"], `${path}.leaveChancePercent`),
    };
  };
  const fewResidents = asInt(lost["fewResidents"], "trouble.lost.fewResidents", 1, MAX_AMOUNT);
  return {
    // A town that has just begun to count must not be under the line already.
    stoodAt: asInt(lost["stoodAt"], "trouble.lost.stoodAt", fewResidents + 1, MAX_AMOUNT),
    fewResidents,
    // Two at least: the last month is always told before it ends.
    fewMonths: asInt(lost["fewMonths"], "trouble.lost.fewMonths", 2, MAX_MONTHS),
    famine: want("famine"),
    thirst: want("thirst"),
  };
}
