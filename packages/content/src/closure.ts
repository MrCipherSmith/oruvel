// Economy closure arithmetic (PRD 8.10, test requirement TR-09): does the economy add up?
// Recomputed from the compiled data, so a change to any data file is checked against it.
// "Closes" means: a fully staffed producer feeds clearly more people than it employs, and a
// mission's reference plan reaches its goals with the buildings, hands and purse it has.
//
// This file holds the arithmetic only. Every number it compares comes from ContentDb: the
// game's values from the rule tables, the reference values and bounds from data/closure.json.
// Lines B to F (workshops, money, trade, monuments, instance budget) are added to
// `closureLines` as their data arrives; each new line is one more function below.
import type { BuildingKindDef, ContentDb, CropDef, MissionSpec, PlotDef } from "./schema/types";

export interface ClosureLine {
  /** The line of PRD 8.10 ("A1" to "A8", "C3"), or "TIERS" for TR-09's reachable-tier rule. */
  readonly id: string;
  /** What the line is about: "all", a plot and crop ("flood_plot:barley") or a mission id. */
  readonly subject: string;
  readonly pass: boolean;
  /** The computed figures by name. Whole numbers; a name ending in "X100" is in hundredths. */
  readonly values: Readonly<Record<string, number>>;
  /** What was computed and what it was compared with, for the test report. */
  readonly detail: string;
}

const floorDiv = (a: number, b: number): number => Math.floor(a / b);
const ceilDiv = (a: number, b: number): number => Math.ceil(a / b);
const roundDiv = (a: number, b: number): number => Math.floor((2 * a + b) / (2 * b));
/** A number of hundredths as text: 519 -> "5.19". */
const hundredths = (value: number): string => `${String(floorDiv(value, 100))}.${String(value % 100).padStart(2, "0")}`;

/** Food units that 100 residents eat in a year, from the monthly rate and the calendar. */
function eatenPer100ResidentsYear(content: ContentDb): number {
  return floorDiv(100 * content.calendar.months.length, content.housing.foodResidentsPerUnitMonth);
}

function plotYield(content: ContentDb, crop: CropDef, tiles: number): number {
  return floorDiv(tiles * crop.yieldPerTile * content.closure.typicalFertilityPercent, 100);
}

function plotHands(plot: PlotDef, tiles: number): number {
  return ceilDiv(tiles, plot.tilesPerWorker);
}

/** Months a field hand is tied to the plot: from the first growing month through the harvest month. */
function plotJobMonths(content: ContentDb, plot: PlotDef): number {
  const first = content.calendar.seasons[plot.growSeason]?.firstMonth ?? 0;
  return plot.harvestMonth - first + 1;
}

function isFood(content: ContentDb, good: number): boolean {
  return content.goods[good]?.category === "food";
}

function line(id: string, subject: string, pass: boolean, values: Record<string, number>, detail: string): ClosureLine {
  return { id, subject, pass, values, detail };
}

// ---------------------------------------------------------------------------------------
// A1 to A6: food, per producer
// ---------------------------------------------------------------------------------------

function foodLines(content: ContentDb): ClosureLine[] {
  const lines: ClosureLine[] = [];
  const months = content.calendar.months.length;
  const eaten = eatenPer100ResidentsYear(content);
  lines.push(line("A1", "all", eaten > 0, { eatenPerResidentYearX100: eaten },
    `a resident eats ${hundredths(eaten)} units a year: 1 unit per ${String(content.housing.foodResidentsPerUnitMonth)} residents per month x ${String(months)} months`));

  const closure = content.closure;
  const side = closure.referencePlotSide;
  const tiles = side * side;
  const tiers = content.housing.tiers;
  const referenceShare = tiers[closure.referenceTier]?.workforcePercent ?? 0;
  const lowestShare = tiers.reduce((low, t) => Math.min(low, t.workforcePercent), 100);

  let producers = 0;
  for (const kind of content.buildings) {
    const plot = kind.plot;
    if (plot === null) continue;
    for (const crop of plot.crops) {
      if (!isFood(content, crop.good)) continue;
      producers++;
      const subject = `${kind.id}:${String(content.goods[crop.good]?.id)}`;
      const fits = side >= plot.minSide && side <= plot.maxSide;
      const harvest = plotYield(content, crop, tiles);
      const hands = plotHands(plot, tiles);
      const jobMonths = plotJobMonths(content, plot);
      const eaters = eaten > 0 ? floorDiv(harvest * 100, eaten) : 0;
      const workersSupplied = roundDiv(eaters * referenceShare, 100);

      lines.push(line("A2", subject, fits && harvest > 0, { tiles, harvest },
        `a ${String(side)}x${String(side)} plot yields ${String(harvest)} units: ${String(tiles)} tiles x ${String(crop.yieldPerTile)} x ${String(closure.typicalFertilityPercent)}% typical fertility`
        + (fits ? "" : "; the reference side is outside the plot's allowed sides")));

      lines.push(line("A3", subject, hands >= 1 && jobMonths >= 1 && jobMonths < months, { hands, jobMonths, months },
        `it employs ${String(hands)} field hands (1 per ${String(plot.tilesPerWorker)} tiles) for ${String(jobMonths)} of ${String(months)} months, and they must be free for part of the year`));

      lines.push(line("A4", subject, workersSupplied >= hands, { eaters, workforcePercent: referenceShare, workersSupplied },
        `its ${String(eaters)} eaters supply about ${String(workersSupplied)} workers at a workforce share of ${String(referenceShare)}%, at least the ${String(hands)} hands it needs`));

      // TR-09: the plot feeds at least N times the residents needed to staff it. Residents
      // needed = hands / share, so the ratio is eaters x share / hands. Checked at the
      // reference tier and at the tier with the lowest workforce share.
      const ratio = hands > 0 ? floorDiv(eaters * referenceShare, hands) : 0;
      const ratioLowest = hands > 0 ? floorDiv(eaters * lowestShare, hands) : 0;
      const bound = closure.minEatersPerStaffingResident * 100;
      const labourShare = workersSupplied > 0 ? roundDiv(hands * 100, workersSupplied) : 100;
      lines.push(line("A5", subject, ratio >= bound && ratioLowest >= bound,
        { labourSharePercent: labourShare, eatersPerStaffingResidentX100: ratio, atLowestShareX100: ratioLowest, boundX100: bound },
        `the plot uses ${String(labourShare)}% of its eaters' labour; it feeds ${hundredths(ratio)} times the residents needed to staff it`
        + ` (${hundredths(ratioLowest)} at the lowest workforce share, ${String(lowestShare)}%); the bound is ${String(closure.minEatersPerStaffingResident)}`));

      const perWorker = hands > 0 ? floorDiv(harvest * 100, hands) : 0;
      const fedPerWorker = eaten > 0 ? floorDiv(perWorker * 100, eaten) : 0;
      lines.push(line("A6", subject, fedPerWorker >= closure.minResidentsFedPerFoodWorker * 100,
        { unitsPerWorkerYearX100: perWorker, residentsFedPerWorkerX100: fedPerWorker, boundX100: closure.minResidentsFedPerFoodWorker * 100 },
        `it gives ${hundredths(perWorker)} units per worker a year and feeds ${hundredths(fedPerWorker)} residents per worker; the bound is ${String(closure.minResidentsFedPerFoodWorker)}`
        + " (jetty, grove and hide join this line with their data)"));
    }
  }
  if (producers === 0) lines.push(line("A2", "all", false, {}, "no building in the data grows a food crop"));
  return lines;
}

// ---------------------------------------------------------------------------------------
// A7, A8, C3 and the reachable tiers: per mission, from its reference plan
// ---------------------------------------------------------------------------------------

/** The largest population a goal asks for; the plan's housing places when no goal names one. */
function goalPopulation(mission: MissionSpec, places: number): number {
  let population = 0;
  for (const goal of mission.goals) {
    if (goal.kind === "population") population = Math.max(population, goal.atLeast);
    if (goal.kind === "housing_tier") population = Math.max(population, goal.residents);
  }
  return population > 0 ? population : places;
}

function missionLines(content: ContentDb, mission: MissionSpec): ClosureLine[] {
  const plan = mission.plan;
  const tiers = content.housing.tiers;
  const eaten = eatenPer100ResidentsYear(content);
  const places = plan.houseLots * (tiers[plan.housingTier]?.capacity ?? 0);
  const population = goalPopulation(mission, places);
  const lines: ClosureLine[] = [];

  // A7: the plan's food covers the goal population, the stock goal and fits in the plan's stores.
  let produced = 0;
  let hands = 0;
  let plotCost = 0;
  for (const entry of plan.plots) {
    const plot = content.buildings[entry.building]?.plot ?? null;
    const crop = plot?.crops.find((c) => c.good === entry.crop);
    if (plot === null || crop === undefined) continue;
    const tiles = entry.w * entry.h;
    if (isFood(content, entry.crop)) produced += entry.count * plotYield(content, crop, tiles);
    hands += entry.count * plotHands(plot, tiles);
    plotCost += entry.count * tiles * plot.costPerTile;
  }
  const eatenByGoal = ceilDiv(population * eaten, 100);
  const surplus = produced - eatenByGoal;
  let stockGoal = 0;
  for (const goal of mission.goals) {
    if (goal.kind === "stock" && (goal.good < 0 || isFood(content, goal.good))) stockGoal += goal.atLeast;
  }
  let foodRoom = 0;
  let jobs = hands;
  let buildingCost = 0;
  for (const entry of plan.buildings) {
    const kind = content.buildings[entry.building] as BuildingKindDef;
    if (kind.storage !== null && kind.storage.accepts.includes("food")) foodRoom += entry.count * kind.storage.capacity;
    jobs += entry.count * kind.workers;
    buildingCost += entry.count * kind.cost;
  }
  lines.push(line("A7", mission.id,
    places >= population && produced >= eatenByGoal && surplus >= stockGoal && foodRoom >= produced,
    { population, places, produced, eaten: eatenByGoal, surplus, stockGoal, foodRoom },
    `the plan houses ${String(places)} for a goal of ${String(population)}; its plots give ${String(produced)} units a year against ${String(eatenByGoal)} eaten:`
    + ` surplus ${String(surplus)} a year for ${String(stockGoal)} in store; storage room for food ${String(foodRoom)}`));

  // A8: the plan's jobs fit the workforce of the goal population, counted at the lowest
  // workforce share among the tiers the plan's houses may be in.
  let share = 100;
  for (let t = 0; t <= plan.housingTier; t++) share = Math.min(share, tiers[t]?.workforcePercent ?? 0);
  const workforce = floorDiv(population * share, 100);
  const workforceAtPlanTier = floorDiv(population * (tiers[plan.housingTier]?.workforcePercent ?? 0), 100);
  lines.push(line("A8", mission.id, jobs <= workforce, { jobs, fieldHands: hands, workforce, workforceAtPlanTier },
    `the plan has ${String(jobs)} jobs (${String(hands)} field hands and ${String(jobs - hands)} in buildings) against a workforce of ${String(workforce)}`
    + ` to ${String(workforceAtPlanTier)} (${String(population)} residents at ${String(share)}% and at the plan tier's share)`));

  // C3: the plan's building cost fits what the Council gives without fail: the starting purse
  // and the deeds it pays for (D_council_pays_for_deeds). Days without a fire are left out:
  // they depend on luck, and a plan must not.
  let deeds = 0;
  for (const step of mission.councilSteps) if (step.kind !== "fire_free_days") deeds += step.rings;
  const given = mission.startFunds + deeds;
  const house = content.buildings.find((b, i) => b.role === "house" && mission.allowedBuildings.includes(i));
  const houseCost = plan.houseLots * (house?.cost ?? 0);
  let roadCost = 0;
  for (const entry of plan.roads) roadCost += entry.tiles * (content.roads[entry.road]?.cost ?? 0);
  const cost = houseCost + plotCost + buildingCost + roadCost;
  lines.push(line("C3", mission.id, cost <= given, { cost, startFunds: mission.startFunds, deeds, houseCost, plotCost, buildingCost, roadCost },
    `the plan costs ${String(cost)} rings (lots ${String(houseCost)}, plots ${String(plotCost)}, buildings ${String(buildingCost)}, roads ${String(roadCost)}) against ${String(mission.startFunds)} at the start and ${String(deeds)} for deeds`));

  lines.push(tierLine(content, mission));
  return lines;
}

/**
 * TR-09, last clause: the needs of every tier a mission lets houses reach (and so of every
 * tier its goals name) can be met with the buildings the mission allows.
 */
function tierLine(content: ContentDb, mission: MissionSpec): ClosureLine {
  const allowed = mission.allowedBuildings.map((i) => content.buildings[i] as BuildingKindDef);
  const waterLevel = allowed.reduce((level, b) => Math.max(level, b.water?.level ?? 0), 0);
  const sold = (good: number): boolean => {
    const category = content.goods[good]?.category;
    return category !== undefined && allowed.some((b) => b.vendor !== null && b.vendor.sells.includes(category));
  };
  // Goods the mission can obtain: its crops. Workshop outputs and imports join with their data.
  const obtainable = mission.allowedCrops.filter((good) => sold(good));
  const foodKinds = obtainable.filter((good) => isFood(content, good)).length;
  const foodStored = allowed.some((b) => b.storage !== null && b.storage.accepts.includes("food"));
  const keepers = 0; // Keepers arrive with mission 3 and their data.

  const problems: string[] = [];
  for (let t = 0; t <= mission.maxHousingTier; t++) {
    const tier = content.housing.tiers[t];
    if (tier === undefined) continue;
    if (tier.waterLevel > waterLevel) problems.push(`${tier.id} needs water level ${String(tier.waterLevel)}`);
    if (tier.foodKinds > foodKinds) problems.push(`${tier.id} needs ${String(tier.foodKinds)} food kinds`);
    if (tier.foodKinds > 0 && !foodStored) problems.push(`${tier.id} needs food but no allowed building stores it`);
    for (const good of tier.goods) {
      if (!obtainable.includes(good)) problems.push(`${tier.id} needs ${String(content.goods[good]?.id)}`);
    }
    for (const service of tier.services) {
      if (!allowed.some((b) => b.service === service)) problems.push(`${tier.id} needs ${String(content.services[service]?.id)}`);
    }
    if (tier.worship > keepers) problems.push(`${tier.id} needs worship of ${String(tier.worship)} Keepers`);
  }
  return line("TIERS", mission.id, problems.length === 0,
    { tiersChecked: mission.maxHousingTier + 1, waterLevel, foodKinds, unmet: problems.length },
    problems.length === 0
      ? `tiers 1 to ${String(mission.maxHousingTier + 1)} can be reached with the mission's buildings (water level ${String(waterLevel)}, ${String(foodKinds)} food kinds)`
      : `not reachable with the mission's buildings: ${problems.join("; ")}`);
}

/** Every closure line that the data can be checked against today. A line that fails has `pass: false`. */
export function closureLines(content: ContentDb): ClosureLine[] {
  const lines = foodLines(content);
  for (const mission of content.missions) lines.push(...missionLines(content, mission));
  return lines;
}
