// The annals: one row of whole numbers for every month of the town (decision D_town_lost).
//
// Events are not state: a step reports them and forgets them, and the interface keeps only
// the newest messages. So that the story of a town can be told long after, and the same way
// after a load, the simulation writes down at each month's end how many lived in the town,
// who came, who left and why, what burnt, what was cut and stored, and what stood. No rule
// reads a row except three: "did the town grow this month" and "was a family burnt out lately"
// (systems/mission/trouble.ts), and "were the last month's wages paid in full"
// (systems/economy/month.ts). The interface chooses months from the rows and words them.
//
// HOW A ROW IS MADE. `annalNow` holds the running month. The rules add to its counters where
// the thing happens (`tally`), and "trouble.month" closes it on the first tick of the next
// month (`closeMonth`): the values that are counted from the state (residents, food, what
// stands, the purse) are filled in, the row goes to the end of `annals`, and the counters
// start from zero. A city's first row therefore covers its first month. A town from a save
// that is older than the annals has rows only from then on.
//
// FIELDS are matched by name in a save (id table `annalFields`), like the ledger's lines: a
// build with more fields reads an older save, whose rows then hold 0 for them. New fields
// are added at the end.
import type { SimContext, SimState } from "../../kernel/state";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { monthsPerYear, ticksPerMonth } from "../../kernel/calendar";
import type { Census } from "../city/census";
import { kindOf } from "../city/rules";

export const ANNAL_FIELDS = [
  /** The month, counted from the calendar's first (year 1, first month = 0). */
  "month",
  /** People living in houses at the month's end. */
  "residents",
  "came",
  /** People who left, by cause. */
  "leftFire", "leftHunger", "leftThirst",
  /** ... from a house without water and without food. */
  "leftBoth",
  /** ... because their house fell a tier and holds fewer. */
  "leftFall",
  /** ... because the player cleared their house. */
  "leftCleared",
  /** Buildings that began to show the sign of fire. */
  "marked",
  /** Fires that started, those of them caught from a neighbour, and fires a warden put out. */
  "fires", "firesSpread", "firesOut",
  "burntHouses", "burntStores", "burntOthers",
  "rebuilt",
  /** Residents with food in the larder, and with water at the house, at the month's end. */
  "fed", "watered",
  /** Units of food cut on the plots, brought into stores, and lying on plots at the month's end. */
  "harvestCut", "harvestStored", "harvestLying",
  /** Units of food in stores and stalls at the month's end. */
  "food",
  /** Buildings that stood at the month's end (rubble does not stand). */
  "posts", "stalls", "wells", "stores", "plots",
  /** Rings in the purse at the month's end. */
  "funds",
  /** Rings of tax gathered, wages paid, and wages the purse could not pay (systems/economy/month.ts). */
  "tax", "wages", "wagesUnpaid",
  /** Wear and sickness (systems/risk): buildings that began to show the sign of wear, buildings that came down, houses that fell sick. */
  "worn", "collapses", "fellSick",
  /** People who left because their house came down, because a sickness ended without a healer, because the mood of the town was too low. */
  "leftCollapse", "leftSick", "leftDiscontent",
] as const;
export type AnnalField = (typeof ANNAL_FIELDS)[number];
/** Why people left: the fields that count them. */
export type LeaveCause = Extract<AnnalField, `left${string}`>;
export const ANNAL_WIDTH = ANNAL_FIELDS.length;

const at = (name: AnnalField): number => ANNAL_FIELDS.indexOf(name);
const MONTH = at("month");
const RESIDENTS = at("residents");
const FED = at("fed");
const WATERED = at("watered");
const LYING = at("harvestLying");
const FOOD = at("food");
const POSTS = at("posts");
const STALLS = at("stalls");
const WELLS = at("wells");
const STORES = at("stores");
const PLOTS = at("plots");
const FUNDS = at("funds");
export const ANNAL_CAME = at("came");
export const ANNAL_LEFT_FIRE = at("leftFire");
export const ANNAL_LEFT_HUNGER = at("leftHunger");
export const ANNAL_LEFT_THIRST = at("leftThirst");
export const ANNAL_LEFT_BOTH = at("leftBoth");
export const ANNAL_LEFT_FALL = at("leftFall");
export const ANNAL_LEFT_CLEARED = at("leftCleared");
export const ANNAL_MARKED = at("marked");
export const ANNAL_FIRES = at("fires");
export const ANNAL_FIRES_SPREAD = at("firesSpread");
export const ANNAL_FIRES_OUT = at("firesOut");
export const ANNAL_BURNT_HOUSES = at("burntHouses");
export const ANNAL_BURNT_STORES = at("burntStores");
export const ANNAL_BURNT_OTHERS = at("burntOthers");
export const ANNAL_REBUILT = at("rebuilt");
export const ANNAL_HARVEST_CUT = at("harvestCut");
export const ANNAL_HARVEST_STORED = at("harvestStored");
export const ANNAL_TAX = at("tax");
export const ANNAL_WAGES = at("wages");
export const ANNAL_WAGES_UNPAID = at("wagesUnpaid");
export const ANNAL_WORN = at("worn");
export const ANNAL_COLLAPSES = at("collapses");
export const ANNAL_FELL_SICK = at("fellSick");
export const ANNAL_LEFT_COLLAPSE = at("leftCollapse");
export const ANNAL_LEFT_SICK = at("leftSick");
export const ANNAL_LEFT_DISCONTENT = at("leftDiscontent");

/** Adds to a counter of the running month. */
export function tally(state: SimState, field: number, amount: number): void {
  state.annalNow[field] = (state.annalNow[field] as number) + amount;
}

export function annalRows(state: SimState): number {
  return (state.annals.length / ANNAL_WIDTH) | 0;
}

/** A field of the last closed month, or `none` when no month was closed yet. */
export function lastMonth(state: SimState, field: number, none: number): number {
  return state.annals.length === 0 ? none : (state.annals[state.annals.length - ANNAL_WIDTH + field] as number);
}

/** Residents at the end of the last closed month, or -1. */
export function residentsLastMonth(state: SimState): number {
  return lastMonth(state, RESIDENTS, -1);
}

/** Closes the month that ended with the tick before this one. `census` is the city as it stands now. */
export function closeMonth(ctx: SimContext, census: Census): void {
  const { state, content } = ctx;
  const b = state.buildings;
  const stock = state.stock;
  const row = state.annalNow;
  row[MONTH] = ((state.tick / ticksPerMonth(content.calendar)) | 0) - 1;
  row[RESIDENTS] = census.residents;
  row[FED] = census.fedResidents;
  row[WATERED] = census.residents - census.dryResidents;
  row[FUNDS] = state.funds;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const kind = kindOf(content, b, i);
    let food = 0;
    if (kind.storage !== null || kind.vendor !== null || kind.plot !== null) {
      for (let g = 0; g < content.goods.length; g++) {
        if (content.goods[g]?.category === "food") food += stock.data[i * stock.width + g] as number;
      }
    }
    if (kind.plot !== null) {
      tally(state, PLOTS, 1);
      tally(state, LYING, food);
    } else if (kind.storage !== null) {
      // A yard for the goods of workshops takes no harvest: a town with a yard alone has no store for its bread.
      if (kind.storage.accepts.includes("food")) tally(state, STORES, 1);
      tally(state, FOOD, food);
    } else if (kind.vendor !== null) {
      tally(state, STALLS, 1);
      tally(state, FOOD, food);
    } else if (kind.water !== null) tally(state, WELLS, 1);
    else if (kind.service >= 0 && kind.service === content.risk.fireService) tally(state, POSTS, 1);
  }
  const grown = new Int32Array(state.annals.length + ANNAL_WIDTH);
  grown.set(state.annals);
  grown.set(row, state.annals.length);
  state.annals = grown;
  row.fill(0);
}

/** True once a family has settled in the town, whatever became of it. */
export function everCame(state: SimState): boolean {
  if ((state.annalNow[ANNAL_CAME] as number) > 0) return true;
  for (let at = ANNAL_CAME; at < state.annals.length; at += ANNAL_WIDTH) if ((state.annals[at] as number) > 0) return true;
  return false;
}

/** Months in a row, up to `most`, that ended with people in the town and food in the larders of at least `percent` of them. */
export function monthsAllFed(state: SimState, most: number, percent: number): number {
  let months = 0;
  for (let r = annalRows(state) - 1; r >= 0 && months < most; r--) {
    const residents = state.annals[r * ANNAL_WIDTH + RESIDENTS] as number;
    if (residents === 0 || (state.annals[r * ANNAL_WIDTH + FED] as number) * 100 < residents * percent) break;
    months++;
  }
  return months;
}

/**
 * Whole calendar years in a row, up to `most`, that ended with more in the purse than they began
 * with. A year begins with the purse of the month before it, so the first year of a town, which
 * begins with what the Council gave, is not one of them.
 */
export function yearsInGain(ctx: SimContext, most: number): number {
  const state = ctx.state;
  const length = monthsPerYear(ctx.content.calendar);
  const rows = annalRows(state);
  if (rows === 0) return 0;
  const last = state.annals[(rows - 1) * ANNAL_WIDTH + MONTH] as number;
  let years = 0;
  // The row in which the last whole year ended.
  for (let r = rows - 1 - ((last + 1) % length); r - length >= 0 && years < most; r -= length) {
    if ((state.annals[r * ANNAL_WIDTH + FUNDS] as number) <= (state.annals[(r - length) * ANNAL_WIDTH + FUNDS] as number)) break;
    years++;
  }
  return years;
}

/** One month of the town, as the interface reads it. */
export type AnnalMonth = Readonly<Record<AnnalField, number>>;

/** Every closed month, oldest first. A new list per call. */
export function annalMonths(state: SimState): AnnalMonth[] {
  const out: AnnalMonth[] = [];
  for (let r = 0; r < annalRows(state); r++) {
    const month = {} as Record<AnnalField, number>;
    for (let f = 0; f < ANNAL_WIDTH; f++) month[ANNAL_FIELDS[f] as AnnalField] = state.annals[r * ANNAL_WIDTH + f] as number;
    out.push(month);
  }
  return out;
}

/** True when food was cut on the plots in a month, counted from the calendar's first, or after it. */
export function cutSince(state: SimState, month: number): boolean {
  if ((state.annalNow[ANNAL_HARVEST_CUT] as number) > 0) return true;
  for (let at = state.annals.length - ANNAL_WIDTH; at >= 0 && (state.annals[at + MONTH] as number) >= month; at -= ANNAL_WIDTH) {
    if ((state.annals[at + ANNAL_HARVEST_CUT] as number) > 0) return true;
  }
  return false;
}
