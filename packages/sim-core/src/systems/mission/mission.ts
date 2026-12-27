// Treasury v1 and mission v1 (PRD 7.9 and 7.10; FR-ECON-01, FR-MISS-03, FR-MISS-05).
//
// THE LEDGER. Every ring that enters or leaves the purse goes through `book`, which adds it
// to one named line of the running calendar year. The state keeps this year and the year
// before; "ledger.year" moves one into the other on the first tick of a year. Income is
// positive, spending negative, so the lines of a year always sum to what the purse changed
// by in it. Lines of this version: construction (roads, buildings and plots, less what
// clearing and "undo" paid back), repairs (rebuilding rubble), gifts (rings given to the
// city once: the Council's rescue gift), allowance (what the Council sends every year) and
// steps (what the Council pays for steps the town reaches: systems/mission/steps.ts),
// questions (what it pays for a question met: systems/mission/question.ts), tax and wages
// (systems/economy/month.ts), orders (what Naveth pays for household ware:
// systems/mission/order.ts), trade (caravans: systems/mission/visitors.ts), share (what goes to the valley at
// the end of a year: systems/economy/share.ts), requests (what a promise kept brings: systems/mission/requests.ts).
//
// THE COUNCIL'S PURSE (PRD FR-ECON-01, FR-ECON-06; the owner's decision "debt with a safety
// net"). A town may build on debt down to its `debtLimit` (systems/build/build.ts): the
// economy's, or the mission's own where its file names one. Both the limit and the size of
// the rescue gift are copied into the state when the city is founded, so that a loaded town
// keeps the terms it was founded on (decision D_council_pays_for_deeds). A mission may also
// say what debt is for (`debtOnlyFor`): then only those kinds of building may take the purse
// below zero, so that a reserve meant for water and food cannot be spent on anything else.
// Two things bring
// rings back, both sent by "council.purse" and both reported with their reason
// (`councilGift`), so that the interface can say who sent what and why:
//   - THE RESCUE GIFT: once in a mission, in the first tick in which the purse stands below
//     zero, the Council sends `rescueGift` rings (ledger line "gifts"). A mission whose file
//     sets 0 has none (mission 1, where the Council pays for steps instead). It is held back while
//     more promises were broken than kept (systems/mission/requests.ts).
//   - THE YEARLY ALLOWANCE: on the first tick of every calendar year after the founding
//     one, while the mission is being played (its goals have not all been met), the
//     Council sends the mission's `yearlyAllowance` rings (ledger line "allowance"). It
//     stops for good in the tick of the victory. A mission with its own income sets 0.
// Neither is sent to a sandbox city, whose purse refuses nothing.
//
// THE COUNCIL'S GRAIN (the owner's decision "milder fire and grain from the Council"). A
// mission may promise grain for the town's first granary (`councilGrain` in its file; none
// when it is 0). The state holds what is still owed, `councilGrainDue`. "council.grain"
// looks once a day, on the day's first tick: while grain is owed, the oldest store that was
// placed on an earlier day, accepts the good (`economy.councilGrainGood`), has a road and
// has room for all of it receives it, and nothing is owed any more. It needs no workers:
// the Council's carters bring it. It is told twice: as "councilGrain" (who sent
// it) and as "goodsStored" (goods entered a store, as for a carter's load), in that order.
// It cannot come twice: the count goes to 0 with the delivery and nothing raises it again,
// so a second granary, a granary cleared and built anew, and a loaded city get nothing
// more. A granary that is taken back or cleared on the day it was placed has received
// nothing, so nothing is lost; one that holds the grain cannot be taken back with "undo"
// (it holds goods), only cleared, and then the grain goes with it like any other goods.
// DEBT ENDS NO MISSION (decision D_town_lost). A purse at the limit buys nothing more, and a
// town that suffers from it empties like a town in any other trouble: that one ending is in
// systems/mission/trouble.ts.
// Wages at the limit are paid as far as the purse goes and the hands stay at work
// (systems/economy/month.ts). Where the Council pays the wages (mission 1) it goes on paying
// them whatever the purse holds.
// NOT BUILT YET: the stop of imports in debt (trade, mission 4).
//
// THE START VALUES of a mission are read once, when the city is made (`readMissionStart`),
// and copied into the state: the start date as the first tick, the purse, whether the
// Council pays the wages, the lists of what may be placed, and the goals. A loaded city
// needs no mission file.
//
// GOALS are predicates over the state from one fixed vocabulary (GOAL_KINDS; no scripts,
// SIM-X4). Their progress is counted afresh from the state whenever it is asked for.
// "mission.check" looks at them once a tick, after the walkers have moved: in the tick in
// which all of them hold it records the victory and reports it once. The player then
// answers with "continueMission": stay and govern (the city plays on without goals) or
// move on.
import type { ContentDb, MissionDef } from "@rc/content";
import type { ContinueMissionCommand } from "../../api/commands";
import { tickAtDate, ticksPerYear } from "../../kernel/calendar";
import { SimLoadError } from "../../kernel/errors";
import { INT32_MAX } from "../../kernel/fixed";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { idOfSlot } from "../../entities/stores";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { dayOfTick, hasRoadAccess, kindOf, roomFor } from "../city/rules";
import { BOOK_MADE, BOOK_SOLD, enter } from "../goods/book";
import { turnFeastYear, withoutShrinesOf } from "../keepers/keeper-state";
import { standsComplete } from "../works/site";

// ------------------------------------------------------------------------------- ledger

/** The lines of the yearly ledger. Each is a text key. New lines are added at the end. */
export const LEDGER_LINES = ["ledger.construction", "ledger.repairs", "ledger.gifts", "ledger.allowance", "ledger.steps", "ledger.questions", "ledger.tax", "ledger.wages", "ledger.orders", "ledger.trade", "ledger.share", "ledger.requests"] as const;
export type LedgerLine = (typeof LEDGER_LINES)[number];
export const LEDGER_CONSTRUCTION = 0;
export const LEDGER_REPAIRS = 1;
export const LEDGER_GIFTS = 2;
export const LEDGER_ALLOWANCE = 3;
export const LEDGER_STEPS = 4;
export const LEDGER_QUESTIONS = 5;
export const LEDGER_TAX = 6;
export const LEDGER_WAGES = 7;
export const LEDGER_ORDERS = 8;
export const LEDGER_TRADE = 9;
export const LEDGER_SHARE = 10;
export const LEDGER_REQUESTS = 11;

/** Moves `amount` rings into the purse (out of it when negative) and books them on a line of this year. */
export function book(state: SimState, line: number, amount: number): void {
  if (amount === 0) return;
  state.funds += amount;
  state.ledgerThisYear[line] = (state.ledgerThisYear[line] as number) + amount;
}

/** First tick of a calendar year: this year's lines become last year's. */
function turnLedgerYear(ctx: SimContext): void {
  const state = ctx.state;
  // The year the city is founded in has no year before it to close.
  if (state.tick === state.startTick) return;
  state.ledgerLastYear.set(state.ledgerThisYear);
  state.ledgerThisYear.fill(0);
  turnFeastYear(state.keepers);
}

export const ledgerYearSystem: SystemDef<SimContext> = { id: "ledger.year", cadence: "yearly", staggered: false, run: turnLedgerYear };

// ------------------------------------------------------------------- the Council's purse

/** Why the Council sent rings; each is a text key. New reasons are added at the end. */
export const COUNCIL_GIFT_REASONS = ["council.gift.rescue", "council.gift.allowance"] as const;
export type CouncilGiftReason = (typeof COUNCIL_GIFT_REASONS)[number];

/** How the purse stands: fine, low (under the mission's line) or in debt (under zero). Each is a text key. */
export const FUNDS_STATES = ["funds.fine", "funds.low", "funds.debt"] as const;
export type FundsState = (typeof FUNDS_STATES)[number];

/** The state of the purse. A sandbox purse is always fine. */
export function fundsStateOf(state: SimState): FundsState {
  if (state.sandbox === 1) return "funds.fine";
  if (state.funds < 0) return "funds.debt";
  return state.funds < state.lowFunds ? "funds.low" : "funds.fine";
}

/** Books rings that come into the purse. False, and nothing booked, for no rings or more than the purse could hold. */
export function bookIncome(state: SimState, line: number, amount: number): boolean {
  const booked = state.ledgerThisYear[line] as number;
  if (amount <= 0 || amount > INT32_MAX - (state.funds > booked ? state.funds : booked)) return false;
  book(state, line, amount);
  return true;
}

/** Books rings the Council sends and reports them with their reason. */
function councilSends(ctx: SimContext, line: number, reason: CouncilGiftReason, amount: number): boolean {
  const state = ctx.state;
  if (!bookIncome(state, line, amount)) return false;
  ctx.events.push({ kind: "councilGift", reason, amount, funds: state.funds });
  return true;
}

/** True while the Council holds the rescue gift back: more promises were broken than kept (FR-MISS-08). */
export function rescueWithheld(state: SimState): boolean {
  return state.valley.broken > state.valley.kept;
}

/** "council.purse": the yearly allowance at the turn of a year, and the one rescue gift. */
function councilPurse(ctx: SimContext): void {
  const state = ctx.state;
  if (state.sandbox === 1) return;
  if (state.tick % ticksPerYear(ctx.content.calendar) === 0 && state.tick !== state.startTick) {
    if (state.missionStatus === MISSION_PLAYING) councilSends(ctx, LEDGER_ALLOWANCE, "council.gift.allowance", state.yearlyAllowance);
  }
  if (state.funds < 0 && state.rescueGiftSent === 0 && !rescueWithheld(state) && councilSends(ctx, LEDGER_GIFTS, "council.gift.rescue", state.rescueGift)) {
    state.rescueGiftSent = 1;
  }
}

export const councilPurseSystem: SystemDef<SimContext> = { id: "council.purse", cadence: "tick", staggered: false, run: councilPurse };

// ------------------------------------------------------------------- the Council's grain

/** "council.grain": the grain the mission promised goes to the town's first granary with a road, once. */
function councilGrain(ctx: SimContext): void {
  const state = ctx.state;
  const due = state.councilGrainDue;
  if (due <= 0) return;
  const content = ctx.content;
  const good = content.economy.councilGrainGood;
  const b = state.buildings;
  const today = dayOfTick(content, state.tick);
  // The oldest store that can take all of it; among stores of one day the lower slot.
  let store = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    // Rubble stores nothing; a store placed today may still be taken back or moved, so it gets the grain tomorrow.
    if (b.ruin[i] === RUIN_RUBBLE || (b.builtDay[i] as number) >= today) continue;
    if (!hasRoadAccess(ctx, i) || roomFor(ctx, i, good) < due) continue;
    if (store < 0 || (b.builtDay[i] as number) < (b.builtDay[store] as number)) store = i;
  }
  if (store < 0) return;
  const cell = store * state.stock.width + good;
  state.stock.data[cell] = (state.stock.data[cell] as number) + due;
  state.councilGrainDue = 0;
  enter(ctx, BOOK_MADE, good, due);
  const id = idOfSlot(b, store);
  ctx.events.push({ kind: "councilGrain", id, good, amount: due });
  ctx.events.push({ kind: "goodsStored", id, good, amount: due });
}

export const councilGrainSystem: SystemDef<SimContext> = { id: "council.grain", cadence: "daily", staggered: false, run: councilGrain };

// ------------------------------------------------------------------------- start values

/** Goal predicates, in the order their codes are stored (FR-MISS-03). */
export const GOAL_KINDS = ["population", "stock", "housing_tier", "funds", "promises_kept", "strand", "knot", "monument"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
const GOAL_POPULATION = 0;
const GOAL_STOCK = 1;
const GOAL_HOUSING_TIER = 2;
const GOAL_FUNDS = 3;
const GOAL_PROMISES = 4;
const GOAL_STRAND = 5;
const GOAL_KNOT = 6;
const GOAL_MONUMENT = 7;
/** Numbers stored per goal: kind, subject, target. */
export const GOAL_FIELDS = 3;
/** One bit per goal is kept in a 32-bit scalar. */
export const MAX_GOALS = 30;

export const MISSION_PLAYING = 0;
/** All goals held; the player has not yet chosen how to go on. */
export const MISSION_WON = 1;
/** The player stayed to govern: the city plays on without goals. */
export const MISSION_GOVERNING = 2;
/** The player moved on to the next mission. */
export const MISSION_MOVED_ON = 3;
/** The town has emptied (systems/mission/trouble.ts). A victory before it stays recorded in `wonTickPlusOne`. */
export const MISSION_LOST = 4;
export const MISSION_STATUSES = ["playing", "won", "governing", "movedOn", "lost"] as const;
export type MissionStatus = (typeof MISSION_STATUSES)[number];

/** The most grain a mission may promise: what one cell of a store's stock can count. */
export const MAX_COUNCIL_GRAIN = 0xffff;

export interface MissionStart {
  startTick: number;
  startFunds: number;
  sandbox: number;
  councilPaysWages: number;
  yearlyAllowance: number;
  lowFunds: number;
  debtLimit: number;
  /** 1 when the mission lends for the kinds of `debtKinds` only. */
  debtSelective: number;
  debtKinds: Uint8Array;
  /** Rings of the one rescue gift; 0 = none. */
  rescueGift: number;
  /** Units of grain the Council sends to the first granary; 0 = none. */
  councilGrain: number;
  /** Families a month at the most; 0 = the housing table's number. */
  maxFamilies: number;
  /** Families who come with the founding (systems/housing/migration.ts). */
  founders: number;
  missionLimits: number;
  allowedBuildings: Uint8Array;
  allowedRoads: Uint8Array;
  goals: Int32Array;
}

function isInt(value: unknown): value is number {
  return typeof value === "number" && (value | 0) === value;
}

function badMission(detail: string): never {
  throw new SimLoadError("load.badShape", `mission ${detail}`);
}

function flagsOf(list: unknown, count: number, what: string): Uint8Array {
  const flags = new Uint8Array(count);
  if (list === undefined) return flags.fill(1);
  if (!Array.isArray(list)) badMission(what);
  for (let i = 0; i < (list as unknown[]).length; i++) {
    const index: unknown = (list as unknown[])[i];
    if (!isInt(index) || index < 0 || index >= count) badMission(what);
    flags[index as number] = 1;
  }
  return flags;
}

/**
 * The start values of a city from the mission given to `createSim`. Every field is
 * optional: a bare `{ id }` is a sandbox city that starts on the first day of year 1 with
 * no goals and no limits. A mission with integer `startFunds` is a real one. Throws
 * SimLoadError for values this content cannot hold (a data error, not a player one).
 */
export function readMissionStart(content: ContentDb, mission: MissionDef): MissionStart {
  const spec = mission as MissionDef & {
    readonly startFunds?: unknown; readonly startYear?: unknown; readonly startMonth?: unknown; readonly startDay?: unknown;
    readonly councilPaysWages?: unknown; readonly allowedRoads?: unknown; readonly allowedBuildings?: unknown; readonly goals?: unknown;
    readonly yearlyAllowance?: unknown; readonly lowFunds?: unknown; readonly councilGrain?: unknown;
    readonly debtLimit?: unknown; readonly debtOnlyFor?: unknown; readonly rescueGift?: unknown;
    readonly maxFamiliesPerMonth?: unknown; readonly foundingFamilies?: unknown;
  };
  const allowance = spec.yearlyAllowance === undefined ? 0 : spec.yearlyAllowance;
  const lowFunds = spec.lowFunds === undefined ? 0 : spec.lowFunds;
  if (!isInt(allowance) || allowance < 0) badMission("yearlyAllowance");
  if (!isInt(lowFunds) || lowFunds < 0) badMission("lowFunds");
  // A mission that says nothing of its own (undefined or null) has the economy's limit and gift.
  const debtLimit = spec.debtLimit ?? content.economy.debtLimit;
  const rescueGift = spec.rescueGift ?? content.economy.rescueGift;
  if (!isInt(debtLimit) || debtLimit > 0) badMission("debtLimit");
  if (!isInt(rescueGift) || rescueGift < 0) badMission("rescueGift");
  // A store's stock is counted in 16 bits.
  const grain = spec.councilGrain === undefined ? 0 : spec.councilGrain;
  if (!isInt(grain) || grain < 0 || grain > MAX_COUNCIL_GRAIN) badMission("councilGrain");
  const maxFamilies = spec.maxFamiliesPerMonth ?? 0;
  if (!isInt(maxFamilies) || maxFamilies < 0) badMission("maxFamiliesPerMonth");
  const founders = spec.foundingFamilies ?? 0;
  if (!isInt(founders) || founders < 0) badMission("foundingFamilies");
  const calendar = content.calendar;
  const real = isInt(spec.startFunds);
  // The date: a year counted from 1, a month index and a day index, as the content compiles them.
  const year = spec.startYear === undefined ? 1 : spec.startYear;
  const month = spec.startMonth === undefined ? 0 : spec.startMonth;
  const day = spec.startDay === undefined ? 0 : spec.startDay;
  if (!isInt(year) || !isInt(month) || !isInt(day) || year < 1 || month < 0 || month >= calendar.months.length || day < 0 || day >= calendar.daysPerMonth) {
    badMission("start date");
  }
  if ((year as number) > ((INT32_MAX / ticksPerYear(calendar)) | 0) - 1) badMission("start year");
  const startTick = tickAtDate(calendar, (year as number) - 1, month as number, day as number);

  const limited = spec.allowedBuildings !== undefined || spec.allowedRoads !== undefined;
  const goalList: unknown = spec.goals === undefined ? [] : spec.goals;
  if (!Array.isArray(goalList) || goalList.length > MAX_GOALS) badMission("goals");
  const list = goalList as unknown[];
  const goals = new Int32Array(list.length * GOAL_FIELDS);
  for (let i = 0; i < list.length; i++) {
    const goal = list[i] as { readonly kind?: unknown; readonly atLeast?: unknown; readonly good?: unknown; readonly tier?: unknown; readonly residents?: unknown; readonly strand?: unknown; readonly knot?: unknown; readonly building?: unknown } | null;
    if (typeof goal !== "object" || goal === null) badMission(`goals[${String(i)}]`);
    const kind = GOAL_KINDS.indexOf((goal as { kind: GoalKind }).kind);
    let subject = 0;
    let target: unknown = (goal as { atLeast?: unknown }).atLeast;
    if (kind === GOAL_STOCK) {
      const good = (goal as { good?: unknown }).good;
      if (!isInt(good) || good < -1 || good >= content.goods.length) badMission(`goals[${String(i)}].good`);
      subject = (good as number) + 1;
    } else if (kind === GOAL_HOUSING_TIER) {
      const tier = (goal as { tier?: unknown }).tier;
      if (!isInt(tier) || tier < 0 || tier >= content.housing.tiers.length) badMission(`goals[${String(i)}].tier`);
      subject = tier as number;
      target = (goal as { residents?: unknown }).residents;
    } else if (kind === GOAL_STRAND) {
      const strand = (goal as { strand?: unknown }).strand;
      if (!isInt(strand) || strand < 0 || strand >= (content.strands?.strands.length ?? 0)) badMission(`goals[${String(i)}].strand`);
      subject = strand as number;
    } else if (kind === GOAL_KNOT) {
      const knot = (goal as { knot?: unknown }).knot;
      if (!isInt(knot) || knot < 0 || knot >= (content.strands?.knots.length ?? 0)) badMission(`goals[${String(i)}].knot`);
      subject = knot as number;
      target = 1;
    } else if (kind === GOAL_MONUMENT) {
      const building = (goal as { building?: unknown }).building;
      if (!isInt(building) || (content.buildings[building]?.monument ?? null) === null) badMission(`goals[${String(i)}].building`);
      subject = building as number;
      target = 1;
    }
    if (kind < 0 || !isInt(target) || (kind !== GOAL_FUNDS && target < 0)) badMission(`goals[${String(i)}]`);
    goals[i * GOAL_FIELDS] = kind;
    goals[i * GOAL_FIELDS + 1] = subject;
    goals[i * GOAL_FIELDS + 2] = target as number;
  }
  return {
    startTick,
    startFunds: real ? (spec.startFunds as number) : 0,
    sandbox: real ? 0 : 1,
    // Nobody is held to wages in a sandbox city.
    councilPaysWages: !real || spec.councilPaysWages === true ? 1 : 0,
    // The Council's purse is for real missions.
    yearlyAllowance: real ? (allowance as number) : 0,
    lowFunds: real ? (lowFunds as number) : 0,
    debtLimit: debtLimit as number,
    debtSelective: (spec.debtOnlyFor ?? null) === null ? 0 : 1,
    debtKinds: flagsOf(spec.debtOnlyFor ?? undefined, content.buildings.length, "debtOnlyFor"),
    rescueGift: rescueGift as number,
    // The Council's grain is for real missions too.
    councilGrain: real ? (grain as number) : 0,
    maxFamilies: maxFamilies as number,
    founders: real ? (founders as number) : 0,
    missionLimits: limited ? 1 : 0,
    allowedBuildings: withoutShrinesOf(content, mission, flagsOf(spec.allowedBuildings, content.buildings.length, "allowedBuildings")),
    allowedRoads: flagsOf(spec.allowedRoads, content.roads.length, "allowedRoads"),
    goals,
  };
}

/** True when the mission lets the player place a building kind (always, without lists). */
export function buildingAllowed(state: SimState, kindIndex: number): boolean {
  return state.missionLimits === 0 || state.allowedBuildings[kindIndex] === 1;
}

/** True when the city may place a building that sends out a walker with a service: only then does the trouble it stands against exist. */
export function serviceAllowed(ctx: SimContext, service: number): boolean {
  const kinds = ctx.content.buildings;
  for (let k = 0; k < kinds.length; k++) if (kinds[k]?.service === service && buildingAllowed(ctx.state, k)) return true;
  return false;
}

export function roadAllowed(state: SimState, roadIndex: number): boolean {
  return state.missionLimits === 0 || state.allowedRoads[roadIndex] === 1;
}

// -------------------------------------------------------------------------------- goals

export function goalCount(state: SimState): number {
  return (state.goals.length / GOAL_FIELDS) | 0;
}

/** People living in houses. */
export function residentsOf(state: SimState): number {
  const b = state.buildings;
  let people = 0;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1) people += b.residents[i] as number;
  return people;
}

/** People living in houses of a tier (an index) or a better one. */
export function residentsInTier(state: SimState, tier: number): number {
  const b = state.buildings;
  let people = 0;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && (b.tier[i] as number) >= tier) people += b.residents[i] as number;
  return people;
}

/** Units of a good (of every food together for -1) lying in storage buildings. */
export function unitsInStores(ctx: SimContext, good: number): number {
  const goods = ctx.content.goods;
  const stock = ctx.state.stock;
  const b = ctx.state.buildings;
  let units = 0;
  for (let i = 0; i < b.highWater; i++) {
    // What lies under rubble is not in store until the store is rebuilt.
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(ctx.content, b, i).storage === null) continue;
    if (good >= 0) {
      units += stock.data[i * stock.width + good] as number;
      continue;
    }
    for (let g = 0; g < goods.length; g++) if (goods[g]?.category === "food") units += stock.data[i * stock.width + g] as number;
  }
  return units;
}

/** Takes up to `most` units of a good out of the stores, slot by slot, for somebody outside the town. Returns how many it were. */
export function takeFromStores(ctx: SimContext, good: number, most: number): number {
  const { buildings: b, stock } = ctx.state;
  let left = most;
  for (let i = 0; i < b.highWater && left > 0; i++) {
    // What lies under rubble is not stored: `unitsInStores` does not offer it either.
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(ctx.content, b, i).storage === null) continue;
    const cell = i * stock.width + good;
    const held = stock.data[cell] as number;
    const taken = held < left ? held : left;
    stock.data[cell] = held - taken;
    left -= taken;
  }
  enter(ctx, BOOK_SOLD, good, most - left);
  return most - left;
}

/** Tied knots of a strand of the reed crown. */
export function knotsTiedOn(ctx: SimContext, strand: number): number {
  const knots = ctx.content.strands?.knots ?? [];
  let tied = 0;
  for (let k = 0; k < knots.length; k++) if (knots[k]?.strand === strand && ctx.state.knotsTied[k] === 1) tied++;
  return tied;
}

/**
 * What the state holds now of what goal `index` asks for:
 *   population     people living in houses;
 *   stock          units of the good (or of every food together) lying in storage buildings;
 *   housing_tier   people living in houses of the tier or a better one;
 *   funds          rings in the purse;
 *   strand         tied knots of the strand (systems/mission/knots.ts);
 *   monument       1 when a monument of the kind stands complete (systems/works/site.ts);
 *   promises_kept  requests of the Council that were met (systems/mission/requests.ts).
 */
export function goalValue(ctx: SimContext, index: number): number {
  const state = ctx.state;
  const kind = state.goals[index * GOAL_FIELDS] as number;
  const subject = state.goals[index * GOAL_FIELDS + 1] as number;
  switch (kind) {
    case GOAL_POPULATION:
      return residentsOf(state);
    case GOAL_STOCK:
      return unitsInStores(ctx, subject - 1);
    case GOAL_HOUSING_TIER:
      return residentsInTier(state, subject);
    case GOAL_FUNDS:
      return state.funds;
    case GOAL_PROMISES:
      return state.valley.kept;
    case GOAL_STRAND:
      return knotsTiedOn(ctx, subject);
    case GOAL_KNOT:
      return state.knotsTied[subject] as number;
    case GOAL_MONUMENT:
      return standsComplete(ctx, subject) ? 1 : 0;
    default:
      return 0;
  }
}

export function goalTarget(state: SimState, index: number): number {
  return state.goals[index * GOAL_FIELDS + 2] as number;
}

function checkMission(ctx: SimContext): void {
  const state = ctx.state;
  const count = goalCount(state);
  if (state.missionStatus !== MISSION_PLAYING || count === 0) return;
  let met = 0;
  for (let i = 0; i < count; i++) if (goalValue(ctx, i) >= goalTarget(state, i)) met |= 1 << i;
  const before = state.goalsMet;
  if (met !== before) {
    for (let i = 0; i < count; i++) {
      const bit = 1 << i;
      if ((met & bit) !== (before & bit)) ctx.events.push({ kind: "goalChanged", goal: i, met: (met & bit) !== 0 });
    }
    state.goalsMet = met;
  }
  if (met !== (count === 32 ? -1 : (1 << count) - 1)) return;
  state.missionStatus = MISSION_WON;
  state.wonTickPlusOne = state.tick + 1;
  ctx.events.push({ kind: "missionWon", tick: state.tick });
}

export const missionCheckSystem: SystemDef<SimContext> = { id: "mission.check", cadence: "tick", staggered: false, run: checkMission };

/** Null when the choice can be made now, else why not. Shared with the view. */
export function checkContinue(state: SimState, choice: "stayAndGovern" | "moveOn"): Failure | null {
  const status = state.missionStatus;
  if (status === MISSION_WON || (status === MISSION_GOVERNING && choice === "moveOn")) return null;
  return fail("reject.mission.notWon", -1, -1);
}

/** The steward governs on: the city is kept, with no goals. */
export function governOn(state: SimState): void {
  state.missionStatus = MISSION_GOVERNING;
  state.goals = new Int32Array(0);
  state.goalsMet = 0;
}

/** The player's answer to the victory: stay and govern, or move on (FR-MISS-05). */
export function continueMission(ctx: SimContext, cmd: ContinueMissionCommand): Failure | null {
  const state = ctx.state;
  const refused = checkContinue(state, cmd.choice);
  if (refused !== null) return refused;
  if (cmd.choice === "stayAndGovern") {
    governOn(state);
  } else {
    state.missionStatus = MISSION_MOVED_ON;
  }
  ctx.events.push({ kind: "missionContinued", choice: cmd.choice });
  return null;
}
