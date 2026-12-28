// Economy closure arithmetic (PRD 8.10, test requirement TR-09): does the economy add up?
// Recomputed from the compiled data, so a change to any data file is checked against it.
// "Closes" means: a fully staffed producer feeds clearly more people than it employs, and a
// mission's reference plan reaches its goals with the buildings, hands and purse it has.
//
// This file holds the arithmetic only. Every number it compares comes from ContentDb: the
// game's values from the rule tables, the reference values and bounds from data/closure.json.
// v2 (M2-03) adds the workshops (B1 to B3, B5) and, for each mission whose reference plan has
// them, its household goods (B6), the share of better houses its goal names (SHARE) and its
// money (C1, C3, C4, HANDS). A mission's money is reported and never fails: a town that pays
// its own way builds out of years of tax, and only the settler can say whether that is in
// time. Lines D to F (trade, monuments, instance budget) are added as their data arrives;
// each new line is one more function below.
import type { ProducerDef, RecipeDef } from "./schema/town";
import type { BuildingKindDef, ContentDb, CropDef, MissionSpec, PlotDef } from "./schema/types";

export interface ClosureLine {
  /** The line of PRD 8.10 ("A1" to "A8", "B1" to "B3", "C1", "C3"), or one of this file's own: see the head. */
  readonly id: string;
  /** What the line is about: "all", a plot and crop ("flood_plot:barley") or a mission id. */
  readonly subject: string;
  readonly pass: boolean;
  /** Set on a line that is told and not judged: `pass` is always true there. */
  readonly reported?: true;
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

function told(id: string, subject: string, values: Record<string, number>, detail: string): ClosureLine {
  return { id, subject, pass: true, reported: true, values, detail };
}

/** Units a recipe turns out in a year at full staff, in the months its workshop works (`producer.months`; all of them where it names none). */
function madePerYear(content: ContentDb, recipe: RecipeDef, { months }: ProducerDef): number {
  const working = months === null || months === undefined || months.length === 0 ? content.calendar.months.length : months.length;
  return floorDiv(content.calendar.daysPerMonth * working * recipe.output.units, recipe.cycleDays);
}

const mainRecipe = (producer: ProducerDef): RecipeDef => producer.recipes[0] as RecipeDef;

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
  // Steady sources: food that is made all year and not cut once (jetty, drying floor, grove).
  for (const kind of content.buildings) {
    const { producer } = kind;
    const recipe = producer?.recipes.find((r) => isFood(content, r.output.good));
    if (producer === null || recipe === undefined) continue;
    producers++;
    const perWorker = floorDiv(madePerYear(content, recipe, producer) * 100, Math.max(1, kind.workers));
    const fed = eaten > 0 ? floorDiv(perWorker * 100, eaten) : 0;
    const bound = closure.minResidentsFedPerFoodWorker;
    lines.push(line("A6", `${kind.id}:${String(content.goods[recipe.output.good]?.id)}`, fed >= bound * 100,
      { unitsPerWorkerYearX100: perWorker, residentsFedPerWorkerX100: fed, boundX100: bound * 100 },
      `a steady source: it gives ${hundredths(perWorker)} units per worker a year and feeds ${hundredths(fed)} residents per worker; the bound is ${String(bound)}`));
  }
  if (producers === 0) lines.push(line("A2", "all", false, {}, "no building in the data grows a food crop"));
  return lines;
}

// ---------------------------------------------------------------------------------------
// B: household goods and workshops
// ---------------------------------------------------------------------------------------

/** Units of one required good that 100 residents use in a year. */
function usedPer100ResidentsYear(content: ContentDb): number {
  return floorDiv(100 * content.calendar.months.length, content.housing.goodResidentsPerUnitMonth);
}

function workshopLines(content: ContentDb): ClosureLine[] {
  const bounds = content.closure.town;
  if (bounds === null) return [];
  const lines: ClosureLine[] = [];
  const used = usedPer100ResidentsYear(content);
  lines.push(line("B1", "all", used > 0, { usedPerResidentYearX100: used },
    `a resident uses ${hundredths(used)} units of each household good a year: 1 unit per ${String(content.housing.goodResidentsPerUnitMonth)} residents per month`));
  const needed = content.housing.tiers[content.housing.tiers.length - 1]?.goods ?? [];
  let workshops = 0;
  for (const kind of content.buildings) {
    if (kind.producer === null) continue;
    for (const recipe of kind.producer.recipes) {
      const good = String(content.goods[recipe.output.good]?.id);
      const subject = `${kind.id}:${good}`;
      const made = madePerYear(content, recipe, kind.producer);
      const perUnit = `${String(recipe.output.units)} units every ${String(recipe.cycleDays)} days`;
      if (needed.includes(recipe.output.good)) {
        workshops++;
        const supplied = used > 0 ? floorDiv(made * 100, used) : 0;
        lines.push(line("B2", subject, made > 0, { made }, `it makes ${String(made)} units a year at full staff: ${perUnit}`));
        lines.push(line("B3", subject, supplied >= bounds.minResidentsPerWorkshop, { residentsSupplied: supplied, bound: bounds.minResidentsPerWorkshop, workers: kind.workers },
          `one workshop of ${String(kind.workers)} hands supplies ${String(supplied)} residents; the bound is ${String(bounds.minResidentsPerWorkshop)}`));
      }
      // B5: what it takes is made fast enough: one source keeps at least one workshop going.
      for (const input of recipe.inputs) {
        const taken = floorDiv(made * input.units, recipe.output.units);
        let best = 0;
        for (const source of content.buildings) {
          const maker = source.producer;
          if (maker !== null) for (const r of maker.recipes) if (r.output.good === input.good) best = Math.max(best, madePerYear(content, r, maker));
          // A field of the largest size is a source as well: what a press takes grows.
          const { plot } = source;
          const crop = plot?.crops.find((c) => c.good === input.good);
          if (plot !== null && crop !== undefined) best = Math.max(best, plotYield(content, crop, plot.maxSide * plot.maxSide));
        }
        const inputId = String(content.goods[input.good]?.id);
        lines.push(line("B5", `${kind.id}:${inputId}`, best >= taken, { taken, onePerSource: best },
          `it takes ${String(taken)} ${inputId} a year; one source gives ${String(best)}`));
      }
    }
  }
  if (workshops === 0) lines.push(line("B2", "all", false, {}, "no building in the data makes a household good"));
  return lines;
}

// ---------------------------------------------------------------------------------------
// A7, A8, C3 and the reachable tiers: per mission, from its reference plan
// ---------------------------------------------------------------------------------------

/** The plan's houses by tier: the lots that stay at its tier, then the better ones. */
function planHouses(content: ContentDb, mission: MissionSpec): { tier: number; lots: number; places: number }[] {
  const { plan } = mission;
  const group = (tier: number, lots: number) => ({ tier, lots, places: lots * (content.housing.tiers[tier]?.capacity ?? 0) });
  const plain = group(plan.housingTier, plan.houseLots - plan.betterLots);
  return plan.betterLots > 0 ? [plain, group(plan.betterTier, plan.betterLots)] : [plain];
}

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
  const houses = planHouses(content, mission);
  const places = houses.reduce((sum, group) => sum + group.places, 0);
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
  let handMonths = 0;
  for (const entry of plan.plots) {
    const plot = content.buildings[entry.building]?.plot ?? null;
    if (plot !== null) handMonths += entry.count * plotHands(plot, entry.w * entry.h) * plotJobMonths(content, plot);
  }
  const eatenByGoal = ceilDiv(population * eaten, 100);
  let stockGoal = 0;
  for (const goal of mission.goals) {
    if (goal.kind === "stock" && (goal.good < 0 || isFood(content, goal.good))) stockGoal += goal.atLeast;
  }
  let foodRoom = 0;
  let jobs = hands;
  let buildingCost = 0;
  for (const entry of plan.buildings) {
    const kind = content.buildings[entry.building] as BuildingKindDef;
    // What is caught or gathered feeds the town beside the plots.
    const recipe = kind.producer === null ? null : mainRecipe(kind.producer);
    if (kind.producer !== null && recipe !== null && isFood(content, recipe.output.good)) produced += entry.count * madePerYear(content, recipe, kind.producer);
    if (kind.storage !== null && kind.storage.accepts.includes("food")) foodRoom += entry.count * kind.storage.capacity;
    jobs += entry.count * kind.workers;
    buildingCost += entry.count * kind.cost;
  }
  const surplus = produced - eatenByGoal;
  lines.push(line("A7", mission.id,
    places >= population && produced >= eatenByGoal && surplus >= stockGoal && foodRoom >= produced,
    { population, places, produced, eaten: eatenByGoal, surplus, stockGoal, foodRoom },
    `the plan houses ${String(places)} for a goal of ${String(population)}; its plots and boats give ${String(produced)} units a year against ${String(eatenByGoal)} eaten:`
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
  const bill = { cost, startFunds: mission.startFunds, deeds, houseCost, plotCost, buildingCost, roadCost };
  const billText = `the plan costs ${String(cost)} rings (lots ${String(houseCost)}, plots ${String(plotCost)}, buildings ${String(buildingCost)}, roads ${String(roadCost)}) against ${String(mission.startFunds)} at the start and ${String(deeds)} for deeds`;
  if (mission.councilPaysWages) lines.push(line("C3", mission.id, cost <= given, bill, billText));
  else {
    lines.push(...shareLines(content, mission));
    lines.push(...goodsLines(content, mission));
    lines.push(...moneyLines(content, mission, jobs, handMonths, hands));
    lines.push(told("C3", mission.id, bill, `${billText}; the other ${String(Math.max(0, cost - given))} must come from tax and orders`));
  }

  lines.push(tierLine(content, mission));
  return lines;
}

/** SHARE: the plan holds as many people in the better houses as the goal asks. */
function shareLines(content: ContentDb, mission: MissionSpec): ClosureLine[] {
  const lines: ClosureLine[] = [];
  for (const goal of mission.goals) {
    if (goal.kind !== "housing_tier") continue;
    const places = planHouses(content, mission).reduce((sum, group) => sum + (group.tier >= goal.tier ? group.places : 0), 0);
    lines.push(line("SHARE", mission.id, places >= goal.residents, { places, residents: goal.residents },
      `the plan has ${String(places)} places in tier ${String(goal.tier + 1)} or better for a goal of ${String(goal.residents)}`));
  }
  return lines;
}

/** B6: the plan's workshops, fed by the plan's own sources, make what its houses use of each household good. */
function goodsLines(content: ContentDb, mission: MissionSpec): ClosureLine[] {
  const used = usedPer100ResidentsYear(content);
  const producers = mission.plan.buildings.flatMap((entry) => {
    const producer = content.buildings[entry.building]?.producer ?? null;
    return producer === null ? [] : [{ recipe: mainRecipe(producer), made: entry.count * madePerYear(content, mainRecipe(producer), producer) }];
  });
  // What the ground gives, and what the workshops together would take of it.
  const given = (good: number): number => {
    let sum = 0;
    for (const p of producers) if (p.recipe.output.good === good && p.recipe.inputs.length === 0) sum += p.made;
    for (const entry of mission.plan.plots) {
      const crop = entry.crop === good ? content.buildings[entry.building]?.plot?.crops.find((c) => c.good === good) : undefined;
      if (crop !== undefined) sum += entry.count * plotYield(content, crop, entry.w * entry.h);
    }
    return sum;
  };
  const asked = (good: number): number => {
    let sum = 0;
    for (const p of producers) for (const input of p.recipe.inputs) if (input.good === good) sum += floorDiv(p.made * input.units, p.recipe.output.units);
    return sum;
  };
  const houses = planHouses(content, mission);
  const wanted = houses.flatMap((group) => content.housing.tiers[group.tier]?.goods ?? []).filter((good, i, all) => all.indexOf(good) === i);
  return wanted.map((good) => {
    const residents = houses.reduce((sum, group) => sum + (content.housing.tiers[group.tier]?.goods.includes(good) === true ? group.places : 0), 0);
    const need = ceilDiv(residents * used, 100);
    let made = 0;
    for (const p of producers) {
      if (p.recipe.output.good !== good) continue;
      let percent = 100;
      for (const input of p.recipe.inputs) percent = Math.min(percent, floorDiv(100 * given(input.good), Math.max(1, asked(input.good))));
      made += floorDiv(p.made * percent, 100);
    }
    const id = String(content.goods[good]?.id);
    return line("B6", `${mission.id}:${id}`, made >= need, { residents, need, made, over: made - need },
      `${String(residents)} residents use ${String(need)} ${id} a year; the plan makes ${String(made)}, ${String(made - need)} over for orders`);
  });
}

/** C1, C4 and HANDS: what the finished town earns and pays. Told, not judged. */
function moneyLines(content: ContentDb, mission: MissionSpec, jobs: number, handMonths: number, hands: number): ClosureLine[] {
  const { economy, labour, housing } = content;
  const months = content.calendar.months.length;
  const lines: ClosureLine[] = [];
  const taxPercent = economy.taxStepsPercent[economy.defaultTaxStep] ?? 0;
  const wage = labour.wageSteps[labour.defaultWageStep] ?? 0;
  let tax = 0;
  let workforce = 0;
  for (const group of planHouses(content, mission)) {
    const tier = housing.tiers[group.tier];
    tax += floorDiv(group.places * (tier?.taxPerTenResidents ?? 0) * months * taxPercent, 1000);
    workforce += floorDiv(group.places * (tier?.workforcePercent ?? 0), 100);
  }
  const wagesFor = (workerMonths: number): number => floorDiv(workerMonths * wage, labour.wageWorkers);
  const filled = Math.min(jobs, workforce);
  const wages = wagesFor(Math.max(0, filled - hands) * months + handMonths);
  const wagesOfAll = wagesFor(workforce * months);
  const order = mission.wareOrder;
  const orderText = order === null ? "" : `; a yearly order of ${String(order.firstUnits)} to ${String(order.mostUnits)} units adds to it`;
  lines.push(told("C1", mission.id, { tax, wages, wagesOfWholeWorkforce: wagesOfAll, over: tax - wages },
    `the finished town gathers ${String(tax)} rings a year and pays ${String(wages)} for its filled jobs (${String(wagesOfAll)} if every worker were paid): ${String(tax - wages)} over${orderText}`));

  const first = content.closure.town?.firstTaxedHouse ?? [];
  const chain = first.reduce((sum, index) => sum + (content.buildings[index]?.cost ?? 0), 0);
  const floor = -(mission.debtLimit ?? economy.debtLimit);
  lines.push(told("C4", mission.id, { chain, floor },
    `the ${String(first.length)} buildings a first house of tier 3 waits for cost ${String(chain)} rings; an empty purse may go ${String(floor)} below zero for them`));

  const idle = workforce > 0 ? floorDiv(100 * Math.max(0, workforce - jobs), workforce) : 0;
  lines.push(told("HANDS", mission.id, { jobs, workforce, idlePercent: idle, warnPercent: labour.unemploymentWarnPercent },
    `in the growing season ${String(jobs)} jobs for ${String(workforce)} workers leave ${String(idle)}% without one; the notice comes above ${String(labour.unemploymentWarnPercent)}%`));
  return lines;
}

/**
 * TR-09, last clause: the needs of every tier a mission lets houses reach (and so of every
 * tier its goals name) can be met with the buildings the mission allows.
 */
function tierLine(content: ContentDb, mission: MissionSpec): ClosureLine {
  const allowed = mission.allowedBuildings.map((i) => content.buildings[i] as BuildingKindDef);
  const waterLevel = allowed.reduce((level, b) => Math.max(level, b.water?.level ?? 0, b.carriedWaterLevel), 0);
  const sold = (good: number): boolean => {
    const category = content.goods[good]?.category;
    return category !== undefined && allowed.some((b) => b.vendor !== null && b.vendor.sells.includes(category));
  };
  // Goods the mission can obtain: its crops, and what its producers make of goods it can
  // obtain. Imports join with their data.
  const had = [...mission.allowedCrops];
  for (let before = -1; before !== had.length;) {
    before = had.length;
    for (const b of allowed) {
      for (const recipe of b.producer?.recipes ?? []) {
        if (!had.includes(recipe.output.good) && recipe.inputs.every((input) => had.includes(input.good))) had.push(recipe.output.good);
      }
    }
  }
  const obtainable = had.filter((good) => sold(good));
  const pleasant = allowed.some((b) => (b.desirability?.amount ?? 0) > 0);
  const foodKinds = obtainable.filter((good) => isFood(content, good)).length;
  const foodStored = allowed.some((b) => b.storage !== null && b.storage.accepts.includes("food"));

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
    if ((tier.minDesirability ?? 0) > 0 && !pleasant) problems.push(`${tier.id} needs a building that makes its surroundings better`);
    // A house never needs more Keepers than have arrived; compile/missions.ts has seen to it that each has a shrine.
    if (tier.worship > 0 && mission.keepers.length === 0) problems.push(`${tier.id} needs worship of ${String(tier.worship)} Keepers`);
  }
  return line("TIERS", mission.id, problems.length === 0,
    { tiersChecked: mission.maxHousingTier + 1, waterLevel, foodKinds, unmet: problems.length },
    problems.length === 0
      ? `tiers 1 to ${String(mission.maxHousingTier + 1)} can be reached with the mission's buildings (water level ${String(waterLevel)}, ${String(foodKinds)} food kinds)`
      : `not reachable with the mission's buildings: ${problems.join("; ")}`);
}

/** Every closure line that the data can be checked against today. A line that fails has `pass: false`. */
export function closureLines(content: ContentDb): ClosureLine[] {
  const lines = [...foodLines(content), ...workshopLines(content)];
  for (const mission of content.missions) lines.push(...missionLines(content, mission));
  return lines;
}
