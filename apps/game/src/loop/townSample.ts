// What the town's sheet shows (mission 2; D_m2_panels): its purse, its hands, its crown, the
// order of Naveth and the families that are announced, read from the simulation view. Pure
// reading and arithmetic; nothing is kept between two calls. In a town without town rules
// (mission 1) the answer is null and the interface draws nothing of it.
//
// WHAT A LEVER WILL DO is worked out here for every step from what the view says of the step in
// force: the tax of the houses on the cord, the hands at work and the parts of the mood, with
// the rules' own numbers from the content. A test holds each step to what the core says once
// that step is set.
//
// FIELDS THE VIEW DOES NOT HAVE YET are read as optional and named in `OrderWish` and
// `KnotWish`; docs/planning/m2-build-plan.md lists them for the rules of line 3.

import type { ContentDb, KnotCondition, MissionSpec, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type KnotAnswer, type SimView, type WareOrderAnswer } from "@rc/sim-core";
import type {
  CrownSample, HandsSample, KnotSample, KnotState, OrderSample, OrderShare, ReasonLine, ShowMeTarget, StrandSample, TownSample, TreasurySample, WaveSample,
} from "@rc/ui";

import type { GoodPicture } from "./cityReadings";

/** Wanted of `WareOrderAnswer`: the units taken on; null while Naveth waits for the answer. Without the field the whole order counts as taken. */
export interface OrderWish {
  readonly taken?: number | null;
}
/** Wanted of `KnotAnswer` for "no larder empty for so many months": the months in a row that already passed. */
export interface KnotWish {
  readonly monthsHeld?: number;
}

const MOOD_MAX = 100;
const clampMood = (sum: number): number => Math.min(MOOD_MAX, Math.max(0, sum));
/** Thousandths of a ring in a ring. */
const PARTS = 1000;

const select = (id: number): ShowMeTarget => ({ select: { kind: "building", id } });

/** Half of an order, rounded up to a whole unit. */
export const halfOf = (units: number): number => Math.ceil(units / 2);

export interface TownReaderOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly mission: MissionSpec | null;
  readonly picture: GoodPicture;
}

export function createTownReader({ view, content, mission, picture }: TownReaderOptions): () => TownSample | null {
  const { town, calendar, economy, labour, housing } = content;
  if (town === null) return () => null;
  const { buildings } = view;
  const kindAt = (slot: number): ContentDb["buildings"][number] | undefined => content.buildings[buildings.kind[slot] ?? -1];
  const stands = (slot: number): boolean => buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE;
  /** The first building that passes, by slot, or -1. */
  const find = (test: (slot: number) => boolean): number => {
    for (let slot = 0; slot < buildings.slots; slot++) if (stands(slot) && test(slot)) return slot;
    return -1;
  };
  const place = (slot: number): { showMe: ShowMeTarget } | Record<string, never> => (slot < 0 ? {} : { showMe: select(buildings.idAt(slot)) });
  const lived = (slot: number): boolean => kindAt(slot)?.role === "house" && (buildings.residents[slot] ?? 0) > 0;
  const nameOf = (index: number): TextKey => content.buildings[index]?.nameKey ?? "";
  const today = (): number => Math.floor(view.tick / calendar.ticksPerDay);

  // ---- The purse ----
  const treasury = (city: ReturnType<SimView["city"]>): TreasurySample | null => {
    const now = view.treasury();
    if (now === null) return null;
    const { ifMonthEnded: month, cord } = now;
    const full = now.byTier.reduce((sum, row) => sum + row.taxThousandths, 0);
    const works = now.hall === "working";
    const uncut = city.mood - city.moodCut;
    const taxMood = (step: number): number => {
      const over = step - economy.defaultTaxStep;
      return over > 0 ? over * economy.moodPerTaxStepAbove : -over * economy.moodPerTaxStepBelow;
    };
    const hands = town.wagesForFilledJobsOnly ? city.employed : city.workforce;
    const able = Math.max(0, city.funds + month.tax - city.debtLimit);
    const faults: ReasonLine[] = [];
    const houses = cord.housesOn + cord.housesOff;
    if (now.hall === "none") faults.push({ key: "council.fault.noHall", params: { building: { key: nameOf(town.taxHall) } } });
    if (now.hall === "idle") faults.push({ key: "council.fault.idleHall", params: { building: { key: nameOf(town.taxHall) } }, ...place(find((slot) => buildings.kind[slot] === town.taxHall)) });
    if (now.wagesUnpaid) faults.push({ key: "council.fault.unpaid", params: { rings: { key: "ui.status.rings", count: now.lastMonth?.wagesUnpaid ?? 0 }, mood: town.unpaidWagesMood } });
    if (month.wagesUnpaid > 0) faults.push({ key: "council.fault.short", params: { rings: { key: "ui.status.rings", count: month.wagesUnpaid } } });
    if (works && cord.housesOff > 0) {
      faults.push({
        key: "council.fault.offCord", params: { houses: { key: "guide.span.houses", count: cord.housesOff }, all: houses },
        ...place(find((slot) => lived(slot) && buildings.serviceTicksLeft(slot, town.taxService) === 0)),
      });
    }
    const ledger = view.ledger();
    return {
      tax: month.tax, wages: month.wagesPaid, unpaid: month.wagesUnpaid, lastUnpaid: now.wagesUnpaid ? (now.lastMonth?.wagesUnpaid ?? 0) : 0,
      paysWages: now.paysWages, daysToMonthEnd: calendar.daysPerMonth - view.date().dayIndex,
      taxStep: now.taxStep,
      taxSteps: economy.taxStepsPercent.map((percent, step) => {
        const delay = town.riseDelayByTaxStep[step] ?? 0;
        // The tax of the step in force is what the core says; the others are the same houses at another percentage.
        const rings = !works ? 0 : step === now.taxStep ? month.tax : now.taxPercent === 0 ? taxAt(percent) : Math.floor((full * percent) / (now.taxPercent * PARTS));
        return { percent, rings, mood: clampMood(uncut - city.moodTax + taxMood(step)), riseMonths: delay < 0 ? null : delay };
      }),
      wageStep: now.wageStep,
      wageSteps: labour.wageSteps.map((rings, step) => {
        const cost = Math.floor((hands * rings) / labour.wageWorkers);
        return { rings, cost, mood: clampMood(uncut - city.moodWage - city.moodUnpaid + (step - labour.defaultWageStep) * labour.moodPerWageStep), short: cost > able };
      }),
      perHands: labour.wageWorkers,
      faults,
      year: ledger.lines.filter((line) => line.thisYear !== 0).map((line) => ({ key: line.line, amount: line.thisYear })),
      yearTotal: ledger.thisYearTotal,
      byTier: now.byTier.map((row) => ({ tierKey: housing.tiers[row.tier]?.nameKey ?? "", houses: row.houses, rings: Math.floor(row.taxThousandths / PARTS) })),
      housesOnCord: cord.housesOn, houses,
    };
  };
  /** At a tax of nothing the view's rows are all zero: the houses on the cord are then asked for one by one. */
  const taxAt = (percent: number): number => {
    let parts = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (!stands(slot) || !lived(slot) || buildings.serviceTicksLeft(slot, town.taxService) === 0) continue;
      parts += (buildings.residents[slot] ?? 0) * (housing.tiers[buildings.tier[slot] ?? -1]?.taxPerTenResidents ?? 0) * percent;
    }
    return Math.floor(parts / PARTS);
  };

  // ---- The hands ----
  const hands = (): HandsSample => {
    const now = view.labour();
    const lacks = new Map<number, number>();
    for (let slot = 0; slot < buildings.slots; slot++) {
      const sector = kindAt(slot)?.sector ?? -1;
      if (sector < 0 || lacks.has(sector) || !stands(slot)) continue;
      if (buildings.switchedOff(slot) === "building" || (buildings.hasRoadAccess(slot) && buildings.workers(slot) < buildings.workersNeeded(slot))) lacks.set(sector, slot);
    }
    return {
      open: now.open, workforce: now.workforce, employed: now.employed, seasonal: now.seasonal, idle: now.unemployed, vacant: now.openJobs,
      manyIdle: now.manyUnemployed, manyVacant: now.manyOpenJobs,
      sectors: now.sectors.map((row) => ({
        id: labour.sectors[row.sector]?.id ?? "", nameKey: labour.sectors[row.sector]?.nameKey ?? "", on: row.on, have: row.employed, need: row.jobs, needOff: row.jobsOff, buildings: row.buildings,
        ...(row.on ? place(lacks.get(row.sector) ?? -1) : {}),
      })),
    };
  };

  // ---- The crown ----
  /** Residents in houses that pass, as a share of all, rounded down as the rules round. */
  const shareOf = (passes: (slot: number) => boolean): { percent: number; first: number } => {
    let all = 0;
    let good = 0;
    let first = -1;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (!stands(slot) || !lived(slot)) continue;
      const people = buildings.residents[slot] ?? 0;
      all += people;
      if (passes(slot)) good += people;
      else if (first < 0) first = slot;
    }
    return { percent: all === 0 ? 0 : Math.floor((good * 100) / all), first };
  };
  /** Months for which the food in the stores feeds the town, in whole months. */
  const foodMonths = (people: number): number => {
    let units = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (!stands(slot) || kindAt(slot)?.storage == null) continue;
      content.goods.forEach((good, index) => {
        if (good.category === "food") units += buildings.stock(slot, index);
      });
    }
    return people === 0 ? 0 : Math.floor((units * housing.foodResidentsPerUnitMonth) / people);
  };
  const months = (count: number): { key: TextKey; count: number } => ({ key: "guide.span.months", count });
  const percentLine = (percent: number): ReasonLine => ({ key: "ui.inspector.percent", params: { percent } });
  /** The kind of building that brings what a knot asks for: named, and shown when it stands idle. */
  const bringer = (brings: (kind: ContentDb["buildings"][number]) => boolean, first: number, failing: TextKey): ReasonLine => {
    const index = content.buildings.findIndex((kind, at) => brings(kind) && (mission === null || mission.allowedBuildings.includes(at)));
    const building = { key: nameOf(index) };
    if (find((slot) => buildings.kind[slot] === index) < 0) return { key: "council.help.build", params: { building } };
    const idle = find((slot) => buildings.kind[slot] === index && buildings.efficiency(slot) === 0);
    if (idle >= 0) return { key: "council.help.idle", params: { building }, ...place(idle) };
    return first < 0 ? { key: "council.help.keep" } : { key: failing, params: { building }, ...place(first) };
  };
  type Standing = Pick<KnotSample, "ask" | "now" | "help" | "figure">;
  const standing = (condition: KnotCondition, city: ReturnType<SimView["city"]>, held: number | undefined): Standing => {
    const keep: ReasonLine = { key: "council.help.keep" };
    switch (condition.kind) {
      case "water_share": {
        const { percent, first } = shareOf((slot) => (view.house(slot)?.waterLevel ?? 0) >= condition.waterLevel);
        return {
          ask: { key: "council.ask.water", params: { percent: condition.percent } }, now: { key: "council.now.percent", params: { value: percent } }, figure: percentLine(percent),
          help: percent >= condition.percent ? keep : bringer((kind) => (kind.carriedWaterLevel ?? 0) >= condition.waterLevel, first, "council.help.water"),
        };
      }
      case "service_share": {
        const { percent, first } = shareOf((slot) => buildings.serviceTicksLeft(slot, condition.service) > 0);
        return {
          ask: { key: "council.ask.service", params: { percent: condition.percent, service: { key: content.services[condition.service]?.nameKey ?? "" } } },
          now: { key: "council.now.percent", params: { value: percent } }, figure: percentLine(percent),
          help: percent >= condition.percent ? keep : bringer((kind) => kind.service === condition.service, first, "council.help.service"),
        };
      }
      case "no_empty_larder": {
        let hungry = 0;
        let first = -1;
        for (let slot = 0; slot < buildings.slots; slot++) {
          if (!stands(slot) || !lived(slot) || view.house(slot)?.larder.some((row) => content.goods[row.good]?.category === "food") === true) continue;
          hungry += 1;
          if (first < 0) first = slot;
        }
        return {
          ask: { key: "council.ask.larder", params: { months: months(condition.months) } },
          now: hungry > 0 ? { key: "council.now.larder.empty", params: { houses: { key: "guide.span.houses", count: hungry } } }
            : held === undefined ? { key: "council.now.larder.full" } : { key: "council.now.larder.held", params: { months: months(held) } },
          ...(hungry > 0 ? { figure: { key: "council.figure.houses", params: { count: hungry } } } : held === undefined ? {} : { figure: { key: "council.figure.months", params: { value: held, target: condition.months } } }),
          help: hungry > 0 ? { key: "council.help.larder", ...place(first) } : keep,
        };
      }
      case "food_in_store": {
        const now = foodMonths(city.population);
        const store = find((slot) => kindAt(slot)?.storage?.accepts.includes("food") === true);
        return {
          ask: { key: "council.ask.store", params: { months: months(condition.months) } }, now: { key: "council.now.store", params: { months: months(now) } },
          figure: { key: "council.figure.months", params: { value: Math.min(now, 99), target: condition.months } },
          help: now >= condition.months ? keep : { key: "council.help.store", ...place(store) },
        };
      }
      case "labour_in_balance": {
        const over = city.unemployedPercent > labour.unemploymentWarnPercent;
        const under = city.shortagePercent > labour.shortageWarnPercent;
        return {
          ask: { key: "council.ask.hands", params: { idle: labour.unemploymentWarnPercent, vacant: labour.shortageWarnPercent } },
          now: { key: "council.now.hands", params: { idle: city.unemployedPercent, vacant: city.shortagePercent } },
          figure: percentLine(over || !under ? city.unemployedPercent : city.shortagePercent),
          help: over ? { key: "council.help.idleHands", showMe: { page: "hands" } } : under ? { key: "council.help.vacant", showMe: { page: "hands" } } : keep,
        };
      }
      case "years_in_gain": {
        const total = view.ledger().thisYearTotal;
        return {
          ask: { key: "council.ask.gain", params: { count: condition.years } }, now: { key: total >= 0 ? "council.now.gain" : "council.now.loss", params: { rings: { key: "ui.status.rings", count: Math.abs(total) } } },
          help: { key: total > 0 ? "council.help.gain" : "council.help.loss", showMe: { page: "treasury" } },
        };
      }
    }
  };
  const stateOf = (knot: KnotAnswer): KnotState => (knot.tied ? (knot.holds ? "tied" : "slipping") : knot.holds ? "tying" : "loose");
  const crown = (city: ReturnType<SimView["city"]>): CrownSample | null => {
    const defs = content.strands;
    const answers = view.mission.strands();
    if (defs === null || answers.length === 0) return null;
    const strands = answers.map((answer): StrandSample => {
      const def = defs.strands[answer.strand];
      const goal = mission?.goals.find((other) => other.kind === "strand" && other.strand === answer.strand);
      return {
        id: def?.id ?? "", nameKey: def?.nameKey ?? "", tied: answer.tied, goal: goal?.kind === "strand" ? goal.atLeast : null,
        knots: answer.knots.flatMap((knot): KnotSample[] => {
          const knotDef = defs.knots[knot.knot];
          if (knotDef === undefined) return [];
          return [{
            id: knotDef.id, nameKey: knotDef.nameKey, state: stateOf(knot),
            months: knot.tied ? knot.monthsTowardsLoose : knot.monthsTowardsTied, monthsNeeded: knot.tied ? defs.looseMonths : defs.tieMonths,
            ...standing(knotDef.condition, city, (knot as KnotAnswer & KnotWish).monthsHeld),
          }];
        }),
      };
    });
    // The one to look at first: what is coming loose, then what the goal still wants, then the rest;
    // among them what already holds and only needs its months comes after what the player can do.
    const wanted = strands.flatMap((strand) => {
      const short = strand.goal !== null && strand.tied < strand.goal;
      return strand.knots.filter((knot) => knot.state !== "tied")
        .map((knot) => ({ id: knot.id, rank: (knot.state === "slipping" ? 0 : short ? 2 : 4) + (knot.state === "tying" ? 1 : 0) }));
    });
    const next = wanted.reduce<{ id: string; rank: number } | null>((best, knot) => (best === null || knot.rank < best.rank ? knot : best), null);
    return { strands, next: next?.id ?? null };
  };

  // ---- The order ----
  const SHARES: readonly OrderShare[] = ["all", "half", "none"];
  const order = (): OrderSample | null => {
    const now = view.mission.order() as (WareOrderAnswer & OrderWish) | null;
    const def = mission?.wareOrder ?? null;
    if (now === null || def === null) return null;
    const taken = now.taken === undefined ? now.asked : now.taken;
    const yards: number[] = [];
    for (let slot = 0; slot < buildings.slots; slot++) {
      const accepts = stands(slot) ? kindAt(slot)?.storage?.accepts : undefined;
      if (accepts !== undefined && def.goods.some((good) => accepts.includes(content.goods[good]?.category ?? "food"))) yards.push(slot);
    }
    const wares = def.goods.map((good) => ({
      good: content.goods[good]?.id ?? "", nameKey: content.goods[good]?.nameKey ?? "", picture: picture(content.goods[good]?.id ?? ""),
      rings: ((content.goods[good]?.basePrice ?? 0) * def.pricePercent) / 100, ready: yards.reduce((sum, slot) => sum + buildings.stock(slot, good), 0),
    }));
    const cheapest = Math.min(...wares.map((ware) => ware.rings));
    const lastMonth = Math.floor(now.lastDay / calendar.daysPerMonth) % calendar.months.length;
    let left = Math.max(0, (taken ?? 0) - now.sent);
    let rings = 0;
    let sendUnits = 0;
    for (const ware of wares) {
      const units = Math.min(left, ware.ready);
      left -= units;
      sendUnits += units;
      rings += units * ware.rings;
    }
    const names = { first: { key: wares[0]?.nameKey ?? "" }, second: { key: wares[1]?.nameKey ?? wares[0]?.nameKey ?? "" } };
    const blocked: ReasonLine | null = taken === null || now.sent >= taken || sendUnits > 0 ? null
      : yards.length === 0 ? { key: "council.order.noYard", params: { building: { key: content.buildings.find((kind) => kind.storage?.accepts.includes(content.goods[def.goods[0] ?? -1]?.category ?? "food"))?.nameKey ?? "" } } }
        : { key: "council.order.empty", params: names, ...place(yards[0] ?? -1) };
    return {
      asked: now.asked, taken, sent: now.sent, monthKey: calendar.months[lastMonth]?.nameKey ?? "", daysLeft: Math.max(0, now.lastDay - today() + 1), wares,
      offers: SHARES.map((share) => {
        const units = share === "all" ? now.asked : share === "half" ? halfOf(now.asked) : 0;
        return { share, units, rings: Math.floor(units * cheapest) };
      }),
      sendUnits, sendRings: Math.floor(rings), blocked,
    };
  };

  const wave = (city: ReturnType<SimView["city"]>): WaveSample | null => {
    const now = view.mission.wave();
    return now === null ? null : { families: now.families, days: Math.max(0, now.day - today()), places: Math.floor(city.vacancy / Math.max(1, housing.migrationFamilySize)) };
  };

  return () => {
    const city = view.city();
    return { treasury: treasury(city), hands: hands(), crown: crown(city), order: order(), wave: wave(city) };
  };
}
