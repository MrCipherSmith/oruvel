// What the town's sheet shows (mission 2; D_m2_panels): its purse, its hands, its health and
// safety (D_m2_risks), its crown, the order of Naveth and the families that are announced, read from the simulation view
// (the stores and the overview of the town: townStores.ts, townOverview.ts). Pure
// reading and arithmetic; nothing is kept between two calls. In a town without town rules
// (mission 1) the answer is null and the interface draws nothing of it.
//
// WHAT A LEVER WILL DO is worked out here for every step from what the view says of the step in
// force: the tax of the houses on the cord, the hands at work and the parts of the mood, with
// the rules' own numbers from the content. A test holds each step to what the core says once
// that step is set.
//
// Every other figure is the rules' own answer: how a knot stands and what holds it loose, what an
// answer to Naveth takes on, what a sending brings, how many of the announced families find a place.

import { loadTownSheet, type ContentDb, type KnotCondition, type MissionSpec, type TextKey } from "@rc/content";
import { RUIN_RUBBLE, type CareYear, type KnotAnswer, type SimView } from "@rc/sim-core";
import type {
  CareSample, CrownSample, HandsSample, KnotSample, KnotState, OrderSample, OrderShare, ReasonLine, ShowMeTarget, StrandSample, TownSample, TreasurySample, WaveSample,
} from "@rc/ui";

import { careCause, HEALTH_PARTS, healthHelp, moodHelp, partPoints, type CareLine } from "../refbook/careFacts";
import { nearestRings } from "../guide/earnings";
import { hallWithoutHands, reckonerMissing } from "../guide/idleHall";
import type { GoodPicture } from "./cityReadings";
import { createKeepersReader } from "./townKeepers";
import { createOverviewReader } from "./townOverview";
import { createStoresReader, livedHomes } from "./townStores";
import { createValleyReader, type ValleyPlaces } from "./townValley";

const MOOD_MAX = 100;
const clampMood = (sum: number): number => Math.min(MOOD_MAX, Math.max(0, sum));
/** Thousandths of a ring in a ring. */
const PARTS = 1000;

const select = (id: number): ShowMeTarget => ({ select: { kind: "building", id } });

export interface TownReaderOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly mission: MissionSpec | null;
  readonly picture: GoodPicture;
  readonly valley?: ValleyPlaces;
}

export function createTownReader({ view, content, mission, picture, valley: places }: TownReaderOptions): () => TownSample | null {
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

  const tuning = loadTownSheet();
  /** Trade, requests and the share (D_trade_pages): a file of its own. */
  const valley = createValleyReader({ view, content, mission, picture, tuning: tuning.trade, places: places ?? null });

  // ---- The purse ----
  const treasury = (city: ReturnType<SimView["city"]>): TreasurySample | null => {
    const now = view.treasury();
    if (now === null) return null;
    const { ifMonthEnded: month, cord } = now;
    const full = now.byTier.reduce((sum, row) => sum + row.taxThousandths, 0);
    const works = now.hall === "working";
    /** The mood without its parts for tax and wages, before the ends of the scale cut it. */
    const others = city.mood - city.moodCut - city.moodTax - city.moodWage - city.moodUnpaid;
    const taxMood = (step: number): number => {
      const over = step - economy.defaultTaxStep;
      return over > 0 ? over * economy.moodPerTaxStepAbove : -over * economy.moodPerTaxStepBelow;
    };
    const hands = town.wagesForFilledJobsOnly ? city.employed : city.workforce;
    const wageCost = (step: number): number => Math.floor((hands * (labour.wageSteps[step] ?? 0)) / labour.wageWorkers);
    /** What the purse can pay in wages when the month has brought so much tax. */
    const able = (tax: number): number => Math.max(0, city.funds + tax - city.debtLimit);
    // Both tables say what holds after the pay day, as the page's figures do ("as if the month ended today"): wages the
    // purse cannot pay count as unpaid, whatever was promised (breaker D-4 of mission 2).
    const wageMood = (step: number, tax: number): number =>
      !now.paysWages ? 0 : wageCost(step) > able(tax) ? town.unpaidWagesMood : (step - labour.defaultWageStep) * labour.moodPerWageStep;
    const faults: ReasonLine[] = [];
    const houses = cord.housesOn + cord.housesOff;
    if (now.hall === "none") faults.push({ key: "council.fault.noHall", params: { building: { key: nameOf(town.taxHall) } } });
    const uncounted = reckonerMissing(view, content);
    const unmanned = hallWithoutHands(view, content);
    if (uncounted !== null) faults.push({ key: "council.fault.noReckoner", params: { building: { key: uncounted.building } } });
    else if (unmanned !== null) faults.push({ key: "council.fault.hallNoHands", params: { building: { key: unmanned.building } }, showMe: { page: "hands" } });
    else if (now.hall === "idle") faults.push({ key: "council.fault.idleHall", params: { building: { key: nameOf(town.taxHall) } }, ...place(find((slot) => buildings.kind[slot] === town.taxHall)) });
    // Under the limit stands a purse for which the Council lent once more (`lentWhenNone`): a loan that the tax pays back, no fault.
    const lent = city.debtLimit - city.funds;
    const loan: ReasonLine | null = lent > 0 ? { key: "council.loan", params: { rings: { key: "ui.status.rings", count: lent } } } : null;
    if (now.wagesUnpaid && loan === null) faults.push({ key: "council.fault.unpaid", params: { rings: { key: "ui.status.rings", count: now.lastMonth?.wagesUnpaid ?? 0 }, mood: town.unpaidWagesMood } });
    if (month.wagesUnpaid > 0 && loan === null) faults.push({ key: "council.fault.short", params: { rings: { key: "ui.status.rings", count: month.wagesUnpaid } } });
    if (works && uncounted === null && cord.housesOff > 0) {
      faults.push({
        key: "council.fault.offCord", params: { houses: { key: "guide.span.houses", count: cord.housesOff }, all: houses },
        ...place(find((slot) => lived(slot) && buildings.serviceTicksLeft(slot, town.taxService) === 0)),
      });
    }
    const ledger = view.ledger();
    // Where the nearest rings lie: said while the month loses some, or the purse is in debt.
    const near = month.tax < month.wagesDue || city.funds < 0 ? nearestRings(view, content) : null;
    const way: ReasonLine | null = near === null || near.id === "reckoner" ? null
      : { key: near.key, params: near.params, ...(near.page !== undefined && near.page !== "treasury" ? { showMe: { page: near.page } } : place(near.slot)) };
    return {
      tax: month.tax, wages: month.wagesPaid, unpaid: month.wagesUnpaid, lastUnpaid: now.wagesUnpaid ? (now.lastMonth?.wagesUnpaid ?? 0) : 0,
      paysWages: now.paysWages, daysToMonthEnd: calendar.daysPerMonth - view.date().dayIndex,
      taxStep: now.taxStep,
      taxSteps: economy.taxStepsPercent.map((percent, step) => {
        const delay = town.riseDelayByTaxStep[step] ?? 0;
        // The tax of the step in force is what the core says; the others are the same houses at another percentage.
        const rings = !works ? 0 : step === now.taxStep ? month.tax : now.taxPercent === 0 ? taxAt(percent) : Math.floor((full * percent) / (now.taxPercent * PARTS));
        return { percent, rings, mood: clampMood(others + taxMood(step) + wageMood(now.wageStep, rings)), riseMonths: delay < 0 ? null : delay };
      }),
      wageStep: now.wageStep,
      wageSteps: labour.wageSteps.map((rings, step) => {
        const cost = wageCost(step);
        return { rings, cost, mood: clampMood(others + city.moodTax + wageMood(step, month.tax)), short: cost > able(month.tax) };
      }),
      perHands: labour.wageWorkers,
      faults, loan, way, share: valley.share(),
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
    // The town's own share of workers, not a rule of thumb: how many more people the open places want.
    const { population, vacancy } = view.city();
    const helps: ReasonLine[] = [];
    if (now.manyOpenJobs && now.workforce > 0) {
      const short = now.sectors.filter((row) => row.on && row.employed < row.jobs).sort((a, b) => b.jobs - b.employed - (a.jobs - a.employed)).map((row) => ({ key: labour.sectors[row.sector]?.nameKey ?? "" }));
      const { hold } = view.arrivals();
      helps.push(
        { key: "council.hands.why", params: { nth: Math.round(population / now.workforce), people: population, hands: now.workforce, jobs: now.workforce + now.openJobs, more: Math.ceil((now.openJobs * population) / now.workforce) } },
        ...(short.length === 0 ? [] : [{ key: short.length === 1 ? "council.hands.short.only" : "council.hands.short", params: { first: short[0] ?? "", second: short[1] ?? "" } }]),
        { key: hold === "lowMood" || hold === "food" || hold === "water" ? "council.hands.why.hard" : vacancy > 0 ? "council.hands.why.coming" : "council.hands.why.homes", params: { places: vacancy } },
      );
    }
    return {
      open: now.open, helps, workforce: now.workforce, employed: now.employed, seasonal: now.seasonal, idle: now.unemployed, vacant: now.openJobs,
      manyIdle: now.manyUnemployed, manyVacant: now.manyOpenJobs,
      sectors: now.sectors.map((row) => ({
        id: labour.sectors[row.sector]?.id ?? "", nameKey: labour.sectors[row.sector]?.nameKey ?? "", on: row.on, have: row.employed, need: row.jobs, needOff: row.jobsOff, buildings: row.buildings,
        ...(row.on ? place(lacks.get(row.sector) ?? -1) : {}),
      })),
    };
  };

  // ---- The crown ----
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
  const standing = (condition: KnotCondition, { value, bound, hold, house }: KnotAnswer): Standing => {
    const keep: ReasonLine = { key: "council.help.keep" };
    const first = house < 0 ? -1 : buildings.slotOf(house);
    const helpWith = (line: () => ReasonLine): ReasonLine => (hold === null ? keep : hold === "nobody" ? { key: "council.help.nobody" } : line());
    switch (condition.kind) {
      case "water_share":
        return {
          ask: { key: "council.ask.water", params: { percent: bound } }, now: { key: "council.now.percent", params: { value } }, figure: percentLine(value),
          help: helpWith(() => bringer((kind) => (kind.carriedWaterLevel ?? 0) >= condition.waterLevel, first, "council.help.water")),
        };
      case "service_share":
        return {
          ask: { key: "council.ask.service", params: { percent: bound, service: { key: content.services[condition.service]?.nameKey ?? "" } } },
          now: { key: "council.now.percent", params: { value } }, figure: percentLine(value),
          help: helpWith(() => bringer((kind) => kind.service === condition.service, first, "council.help.service")),
        };
      case "no_empty_larder":
        // The months count from the ledger of the months; a house that is empty now is where the next one is lost.
        return {
          ask: { key: "council.ask.larder", params: { months: months(bound), percent: condition.percent } }, now: { key: "council.now.larder.held", params: { months: months(value) } },
          figure: { key: "council.figure.months", params: { value, target: bound } },
          help: first < 0 ? (hold === "nobody" ? { key: "council.help.nobody" } : keep) : { key: "council.help.larder", ...place(first) },
        };
      case "food_in_store":
        return {
          ask: { key: "council.ask.store", params: { months: months(bound) } }, now: { key: "council.now.store", params: { months: months(value) } },
          figure: { key: "council.figure.months", params: { value: Math.min(value, 99), target: bound } },
          help: helpWith(() => ({ key: "council.help.store", ...place(find((slot) => kindAt(slot)?.storage?.accepts.includes("food") === true)) })),
        };
      case "labour_in_balance":
        return {
          ask: { key: "council.ask.hands", params: { idle: labour.unemploymentWarnPercent, vacant: labour.shortageWarnPercent } },
          now: { key: hold === "openJobs" ? "council.now.vacant" : "council.now.idle", params: { value } }, figure: percentLine(value),
          help: helpWith(() => ({ key: hold === "openJobs" ? "council.help.vacant" : "council.help.idleHands", showMe: { page: "hands" } })),
        };
      case "years_in_gain": {
        const total = view.ledger().thisYearTotal;
        return {
          ask: { key: "council.ask.gain", params: { count: bound } }, now: { key: total >= 0 ? "council.now.gain" : "council.now.loss", params: { rings: { key: "ui.status.rings", count: Math.abs(total) } } },
          figure: { key: "council.figure.years", params: { value, target: bound } },
          help: { key: total > 0 ? "council.help.gain" : "council.help.loss", showMe: { page: "treasury" } },
        };
      }
      case "keepers_heard":
        return {
          ask: { key: "council.ask.heard", params: { cords: condition.cords } }, now: { key: "council.now.heard", params: { value, target: bound } },
          figure: { key: "council.figure.heard", params: { value, target: bound } },
          help: helpWith(() => ({ key: hold === "notAsked" ? "council.help.heard.notAsked" : "council.help.heard.cords", showMe: { page: "keepers" } })),
        };
      case "feasts_held":
        return {
          ask: { key: "council.ask.feasts", params: { months: months(condition.months), count: bound } }, now: { key: "council.now.feasts", params: { value, target: bound } },
          figure: { key: "council.figure.feasts", params: { value, target: bound } },
          help: helpWith(() => ({ key: "council.help.feasts", showMe: { page: "keepers" } })),
        };
      case "monument_stage":
      case "monument_complete": {
        const standing = find((slot) => (kindAt(slot)?.monument ?? null) !== null);
        const help = hold === "noStage" ? "council.help.stage.none" : hold === "oldStage" ? "council.help.stage.old" : "council.help.monument";
        return {
          ask: condition.kind === "monument_complete" ? { key: "council.ask.monument" } : { key: "council.ask.stage", params: { years: { key: "council.span.years", count: condition.years } } },
          now: { key: value > 0 ? "council.now.done" : "council.now.notDone" }, figure: { key: "council.figure.done", params: { value, target: bound } },
          help: helpWith(() => ({ key: help, ...(standing < 0 ? {} : place(standing)) })),
        };
      }
      case "routes_traded":
        return {
          ask: { key: "council.ask.roads", params: { count: bound, months: months(condition.months) } }, now: { key: "council.now.roads", params: { value } },
          figure: { key: "council.figure.roads", params: { value, target: bound } },
          help: helpWith(() => ({ key: hold === "fewRoutes" ? "council.help.roads.more" : "council.help.roads.quiet", showMe: { page: "trade" } })),
        };
    }
  };
  /** A tied knot slips from the first monthly look that found its condition broken (`frayed`), not from every passing hour. */
  const stateOf = (knot: KnotAnswer): KnotState => (knot.tied ? (knot.frayed ? "slipping" : "tied") : knot.holds ? "tying" : "loose");
  const crown = (): CrownSample | null => {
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
            ...standing(knotDef.condition, knot),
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
    const now = view.mission.order();
    if (now === null) return null;
    const categoryOf = (good: number): ContentDb["goods"][number]["category"] => content.goods[good]?.category ?? "food";
    const goods = now.goods.map((row) => row.good);
    const takes = (kind: ContentDb["buildings"][number] | undefined): boolean => goods.some((good) => kind?.storage?.accepts.includes(categoryOf(good)) === true);
    const wares = now.goods.map(({ good, stored, ringsPerHundred, spare }) => ({
      good: content.goods[good]?.id ?? "", nameKey: content.goods[good]?.nameKey ?? "", picture: picture(content.goods[good]?.id ?? ""), rings: ringsPerHundred / 100, ready: stored, spare,
    }));
    const cheapest = Math.min(...now.goods.map((row) => row.ringsPerHundred));
    const lastMonth = Math.floor(now.lastDay / calendar.daysPerMonth) % calendar.months.length;
    const names = { first: { key: wares[0]?.nameKey ?? "" }, second: { key: wares[1]?.nameKey ?? wares[0]?.nameKey ?? "" } };
    const yard = find((slot) => takes(kindAt(slot)));
    const blocked: ReasonLine | null = !now.answered || view.mission.canSendOrder() === null ? null
      : yard < 0 ? { key: "council.order.noYard", params: { building: { key: content.buildings.find(takes)?.nameKey ?? "" } } }
        : { key: "council.order.empty", params: names, ...place(yard) };
    // Why less than everything goes with the first button: the homes and a deed are served first.
    const homes = now.goods.reduce((sum, row) => sum + Math.min(row.homes, row.stored), 0);
    const deed = now.goods.find((row) => row.deed > 0 && row.stored > 0);
    const kept: ReasonLine | null = now.spare.units >= now.ready.units ? null
      : deed !== undefined ? { key: "council.order.kept.deed", params: { target: deed.deed, good: { key: content.goods[deed.good]?.nameKey ?? "" } } } : { key: "council.order.kept", params: { units: homes } };
    return {
      asked: now.asked, taken: now.answered ? now.taken : null, sent: now.sent, monthKey: calendar.months[lastMonth]?.nameKey ?? "", daysLeft: now.daysLeft, wares,
      offers: SHARES.map((share) => {
        const units = share === "all" ? now.asked : share === "half" ? now.half : 0;
        return { share, units, rings: Math.floor((units * cheapest) / 100) };
      }),
      sendUnits: now.spare.units, sendRings: now.spare.rings, allUnits: now.ready.units, allRings: now.ready.rings, kept, blocked,
    };
  };

  // ---- Health and safety ----
  const care = (): CareSample | null => {
    const now = view.care();
    const rules = content.townRisk;
    if (now === null || rules === null) return null;
    const { health } = now;
    const low = health.lowMonths > 0;
    const span = (months: number) => ({ key: "guide.span.months", count: months });
    const line = (words: CareLine): ReasonLine =>
      ({ key: words.key, ...(words.params === undefined ? {} : { params: words.params }), ...(words.building === undefined ? {} : { showMe: select(words.building) }) });
    const help = health.on && health.total < rules.health.sickBelow ? healthHelp(view, content) : null;
    const score = { mark: rules.health.sickBelow };
    const years = [["fires", "fires"], ["collapses", "collapses"], ["sick", "fellSick"]] as const;
    return {
      score: health.total, low,
      parts: HEALTH_PARTS.map((id) => ({ id, nameKey: `council.care.part.${id}`, points: health[id], most: partPoints(content, id) })),
      state: !health.on ? { key: "council.care.state.small" }
        : !low ? { key: health.total < rules.health.sickBelow ? "council.care.state.falling" : "council.care.state.good", params: score }
          : health.monthsUntilSick > 0 ? { key: "council.care.state.low", params: { ...score, months: span(health.monthsUntilSick) } }
            : { key: "council.care.state.now", params: { ...score, percent: rules.health.maxSickPercent } },
      help: help === null ? null : line(help),
      sick: health.sick, worn: now.cover.find((row) => row.care === "wear")?.marked ?? 0,
      unhappy: now.discontentMonths === 0 ? null : {
        state: now.monthsUntilLeaving > 0 ? { key: "herald.care.unhappy", params: { mood: city().mood, months: span(now.monthsUntilLeaving) } } : { key: "herald.care.unhappy.leaving", params: { mood: city().mood } },
        help: line(moodHelp(view, content)),
      },
      cover: now.cover.map((row) => {
        const slot = row.worst < 0 ? -1 : buildings.slotOf(row.worst);
        return {
          id: row.care, nameKey: `council.care.cover.${row.care}`, cared: row.all - row.missed, all: row.all,
          gap: slot < 0 ? null : { ...line(careCause(view, content, slot, row.care)), showMe: select(row.worst) },
        };
      }),
      years: [
        ...years.map(([id, field]) => ({ id, nameKey: `council.care.year.${id}`, now: now.thisYear[field], last: now.lastYear[field] })),
        ...[["left", (year: CareYear) => year.leftHomeless + year.leftSick + year.leftDiscontent] as const].map(([id, sum]) => ({ id, nameKey: `council.care.year.${id}`, now: sum(now.thisYear), last: sum(now.lastYear) })),
      ],
    };
  };
  const city = () => view.city();

  const wave = (): WaveSample | null => {
    const now = view.mission.wave();
    return now === null ? null : { families: now.families, days: Math.max(0, now.daysLeft), places: now.places };
  };

  // ---- The stores, and the overview of the town (D_stores_and_overview): files of their own ----
  const stores = createStoresReader({ view, content, mission, picture, tuning });
  const keepers = createKeepersReader(view, content, mission, picture);
  const overview = createOverviewReader({ view, content, mission, tuning });

  return () => {
    const city = view.city();
    const homes = livedHomes(view, content);
    const pages = { stores: stores(homes), treasury: treasury(city), hands: hands(), care: care(), crown: crown(), keepers: keepers(), trade: valley.trade(), requests: valley.requests(), map: valley.map(), order: order(), wave: wave() };
    return { ...pages, overview: overview(pages, homes) };
  };
}
