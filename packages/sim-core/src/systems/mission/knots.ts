// The knots of the reed crown (PRD FR-MISS-06; decision D_m2_streets_and_crown).
//
// A mission names the knots it has (`knots` in its file); each hangs on one strand of
// data/strands.json. A knot is one yes-or-no condition over the state, from a fixed list of
// kinds (KnotCondition). "knots.month" looks at every knot on the first tick of a month, after
// the month that ended was written into the annals. A loose knot whose condition holds at
// `tieMonths` checks in a row is tied; a tied one whose condition fails at `looseMonths` checks
// in a row comes loose; one check the other way sets the count back to 0. While that count runs
// a tied knot is frayed, and it still counts. A strand is worth its tied knots.
//
// WHAT EACH ASKS (`knotStand`; every share is of the residents, and a town without people ties nothing):
//   water_share        they live in houses with water of a level, from a well or from carriers;
//   service_share      a service reaches their house;
//   no_empty_larder    so many months ended, one after the other, with food in the larders of nearly
//                      everybody. "Nearly", because a family brings none: its larder is empty until a
//                      vendor has passed, and a town that grows has such a house every month;
//   food_in_store      the food in the stores, eaten by everybody who lives here, lasts so many months;
//   labour_in_balance  unemployed people and open jobs both stay within the lines at which the
//                      Hands page warns (data/labour.json);
//   years_in_gain      so many whole years ended with more in the purse than they began with. A
//                      year is whole when the town stood at its first day;
//   keepers_heard      every Keeper who has arrived has asked at least once in this town and has so many cords.
//                      The value is the number of them who have, the bound the number who have arrived.
//   feasts_held        so many feasts were held within so many months, whoever of the Keepers they were for;
//   monument_stage     a stage of a monument was done within so many years, or a monument stands complete;
//   monument_complete  a monument stands complete. Both are 1 or 0 of 1;
//   routes_traded      so many trade routes moved goods within so many months. A visit without a sale or a purchase does not count.
// The third and the sixth are read from the annals, so nothing else is kept for them.
//
// The same function answers the view, so the page, the check and the goal say one thing: what
// holds a knot loose, the live value against its bound, and a house to go and see.
import type { ContentDb, MissionDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { SimLoadError } from "../../kernel/errors";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, larderHasFood, takeCensus } from "../city/census";
import type { Census } from "../city/census";
import { dayOfTick, houseWater, kindOf } from "../city/rules";
import { feastsSince } from "../keepers/feasts-past";
import type { KeeperRow } from "../keepers/keeper-state";
import type { RouteState } from "../trade/trade-state";
import { anyComplete } from "../works/site";
import { monthsAllFed, yearsInGain } from "./annals";
import { MISSION_LOST, MISSION_MOVED_ON, unitsInStores } from "./mission";

/** What holds a knot loose, one plain cause each. */
export type KnotHold =
  /** Nobody lives here. */
  | "nobody"
  /** Too few people have water of the level asked for. */
  | "water"
  /** Too few people are reached by the service. */
  | "service"
  /** A house stood without food within the months asked for. */
  | "larder"
  /** The stores hold too little food. */
  | "store"
  /** Too many people without work / too many jobs nobody fills. */
  | "unemployed"
  | "openJobs"
  /** Too few whole years with a gain. */
  | "gain"
  /** A Keeper has not asked yet / has too few cords. */
  | "notAsked"
  | "cords"
  /** Too few feasts within the months asked for. */
  | "feasts"
  /** No stage of a monument was ever done / the last one is too long ago. */
  | "noStage"
  | "oldStage"
  /** No monument stands complete. */
  | "noMonument"
  /** Too few routes are open / open ones moved no goods for too long. */
  | "fewRoutes"
  | "quietRoutes";

export interface KnotStand {
  readonly holds: boolean;
  /** The live value and its bound: percent, months, years or Keepers. At least the bound is asked for, at most it for "labour_in_balance". */
  readonly value: number;
  readonly bound: number;
  /** Null while the condition holds. */
  readonly hold: KnotHold | null;
  /** Slot of the first house that lacks what is asked for, or -1. */
  readonly house: number;
}

/** One flag per knot of the content: 1 for those the mission has. */
export function knotsOfMission(content: ContentDb, mission: MissionDef): Uint8Array {
  const flags = new Uint8Array(content.strands?.knots.length ?? 0);
  const given = (mission as MissionDef & { readonly knots?: unknown }).knots;
  if (given === undefined) return flags;
  if (!Array.isArray(given)) throw new SimLoadError("load.badShape", "mission knots");
  for (let i = 0; i < given.length; i++) {
    const knot: unknown = given[i];
    if (typeof knot !== "number" || (knot | 0) !== knot || knot < 0 || knot >= flags.length) throw new SimLoadError("load.badShape", "mission knots");
    flags[knot] = 1;
  }
  return flags;
}

const census = emptyCensus();
const NOBODY: Omit<KnotStand, "bound"> = { holds: false, value: 0, hold: "nobody", house: -1 };

function atLeast(value: number, bound: number, hold: KnotHold, house = -1): KnotStand {
  const holds = value >= bound;
  return { holds, value, bound, hold: holds ? null : hold, house: holds ? -1 : house };
}

/** Residents of the houses for which `has` is true, in percent of all, and the first house for which it is not. */
function shareOf(ctx: SimContext, percent: number, hold: KnotHold, has: (slot: number) => boolean): KnotStand {
  const b = ctx.state.buildings;
  let all = 0;
  let served = 0;
  let first = -1;
  for (let i = 0; i < b.highWater; i++) {
    const residents = b.residents[i] as number;
    if (b.alive[i] !== 1 || residents === 0 || b.ruin[i] === RUIN_RUBBLE) continue;
    all += residents;
    if (has(i)) served += residents;
    else if (first < 0) first = i;
  }
  return atLeast(all === 0 ? 0 : ((served * 100) / all) | 0, percent, hold, first);
}

/** A share in percent, rounded up, so that a value over its bound never reads as the bound itself. */
function percentUp(part: number, whole: number): number {
  return whole === 0 ? 0 : ((part * 100 + whole - 1) / whole) | 0;
}

/** Unemployment against its line, or the open jobs where those are the trouble. */
function balance(ctx: SimContext, town: Census): KnotStand {
  const { unemploymentWarnPercent, shortageWarnPercent } = ctx.content.labour;
  const idle = percentUp(town.workforce - town.employed - town.seasonal, town.workforce);
  const open = percentUp(town.jobs > town.employed ? town.jobs - town.employed : 0, town.jobs);
  if (idle > unemploymentWarnPercent) return { holds: false, value: idle, bound: unemploymentWarnPercent, hold: "unemployed", house: -1 };
  if (open > shortageWarnPercent) return { holds: false, value: open, bound: shortageWarnPercent, hold: "openJobs", house: -1 };
  return { holds: true, value: idle, bound: unemploymentWarnPercent, hold: null, house: -1 };
}

/** The Keepers who have arrived: how many have asked and have `cords`; what holds the first of the others. */
function heard(rows: readonly KeeperRow[], cords: number): KnotStand {
  let count = 0;
  let hold: KnotHold = "notAsked";
  for (let i = rows.length - 1; i >= 0; i--) {
    const { asked, bond } = rows[i] as KeeperRow;
    if (asked > 0 && bond >= cords) count++;
    else hold = asked === 0 ? "notAsked" : "cords";
  }
  // Where nobody has arrived there is nobody to be heard by.
  return atLeast(count, rows.length === 0 ? 1 : rows.length, hold);
}

/** A stage of a monument within the last `years`; a finished monument keeps the knot for good. */
function stageDone(ctx: SimContext, years: number): KnotStand {
  const { state, content } = ctx;
  const { lastStageDay } = state.works;
  const { daysPerMonth, months } = content.calendar;
  const recent = lastStageDay > 0 && dayOfTick(content, state.tick) + 1 - lastStageDay < years * daysPerMonth * months.length;
  return atLeast(recent || anyComplete(ctx) ? 1 : 0, 1, lastStageDay === 0 ? "noStage" : "oldStage");
}

/** The routes that moved goods within the last `months`. */
function routesTraded(ctx: SimContext, routes: number, months: number): KnotStand {
  const { state, content } = ctx;
  const rows = state.trade.routes;
  const tomorrow = dayOfTick(content, state.tick) + 1;
  let open = 0;
  let recent = 0;
  for (let i = 0; i < rows.length; i++) {
    const { open: isOpen, lastTradeDay } = rows[i] as RouteState;
    open += isOpen;
    if (lastTradeDay > 0 && tomorrow - lastTradeDay < months * content.calendar.daysPerMonth) recent++;
  }
  return atLeast(recent, routes, open < routes ? "fewRoutes" : "quietRoutes");
}

/** How a knot of the content stands now, whether or not the mission has it. */
export function knotStand(ctx: SimContext, knot: number): KnotStand {
  const { content, state } = ctx;
  const condition = content.strands?.knots[knot]?.condition;
  if (condition === undefined) return { ...NOBODY, bound: 0 };
  const town = takeCensus(ctx, census);
  switch (condition.kind) {
    case "water_share":
      if (town.residents === 0) return { ...NOBODY, bound: condition.percent };
      return shareOf(ctx, condition.percent, "water", (slot) => houseWater(ctx, slot) >= condition.waterLevel);
    case "service_share": {
      if (town.residents === 0) return { ...NOBODY, bound: condition.percent };
      const timers = state.serviceUntil;
      return shareOf(ctx, condition.percent, "service", (slot) => (timers.data[slot * timers.width + condition.service] as number) > state.tick);
    }
    case "no_empty_larder": {
      if (town.residents === 0) return { ...NOBODY, bound: condition.months };
      let hungry = -1;
      const b = state.buildings;
      for (let i = 0; i < b.highWater && hungry < 0; i++) {
        if (b.alive[i] === 1 && (b.residents[i] as number) > 0 && kindOf(content, b, i).role === "house" && !larderHasFood(ctx, i)) hungry = i;
      }
      return atLeast(monthsAllFed(state, condition.months, condition.percent), condition.months, "larder", hungry);
    }
    case "food_in_store":
      if (town.residents === 0) return { ...NOBODY, bound: condition.months };
      return atLeast(((unitsInStores(ctx, -1) * content.housing.foodResidentsPerUnitMonth) / town.residents) | 0, condition.months, "store");
    case "labour_in_balance":
      return town.residents === 0 ? { ...NOBODY, bound: content.labour.unemploymentWarnPercent } : balance(ctx, town);
    case "years_in_gain":
      return atLeast(yearsInGain(ctx, condition.years), condition.years, "gain");
    case "keepers_heard":
      return town.residents === 0 ? { ...NOBODY, bound: state.keepers.length } : heard(state.keepers, condition.cords);
    case "feasts_held":
      return town.residents === 0 ? { ...NOBODY, bound: condition.feasts } : atLeast(feastsSince(ctx, condition.months * content.calendar.daysPerMonth), condition.feasts, "feasts");
    case "monument_stage":
      return stageDone(ctx, condition.years);
    case "monument_complete":
      return atLeast(anyComplete(ctx) ? 1 : 0, 1, "noMonument");
    case "routes_traded":
      return routesTraded(ctx, condition.routes, condition.months);
  }
}

function turnKnots(ctx: SimContext): void {
  const { state, content } = ctx;
  const strands = content.strands;
  if (strands === null || state.tick === state.startTick || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return;
  for (let k = 0; k < strands.knots.length; k++) {
    if (state.knotsOn[k] !== 1) continue;
    const tied = state.knotsTied[k] === 1;
    const holds = knotStand(ctx, k).holds;
    if (holds === tied) {
      state.knotMonths[k] = 0;
      continue;
    }
    const months = (state.knotMonths[k] as number) + 1;
    const needed = tied ? strands.looseMonths : strands.tieMonths;
    const turns = months >= needed;
    state.knotMonths[k] = turns ? 0 : months;
    if (turns) state.knotsTied[k] = tied ? 0 : 1;
    // A loose knot on its way to being tied is told on the page only; the rest is worth a word.
    if (turns || tied) ctx.events.push({ kind: "knotChanged", knot: k, change: turns ? (tied ? "loose" : "tied") : "frayed", monthsLeft: turns ? 0 : needed - months });
  }
}

export const knotsMonthSystem: SystemDef<SimContext> = { id: "knots.month", cadence: "monthly", staggered: false, run: turnKnots };
