// The second of a Keeper's three questions (PRD 7.7; decision D_keepers; docs/planning/keepers.md, 2.2 and 2.5): was the offering
// ready?
//
// THE AMOUNT grows with the town: `perHundred` units for every hundred residents, `least` at least. The notice fixes it
// `fixedDaysBefore` days before the day of answer (reckoning.ts); before that the town of today is asked.
//
// GATHERING. As long as a shrine stands it asks for its good, all year round: lentils are cut once a year, and what is not laid
// by at the harvest is eaten long before the Keeper asks. All shrines of a Keeper together, with what is on the way, ask for
// `gatherPercent` of today's amount, because families go on arriving after the harvest, and once the notice was given for exactly
// what it says; one shrine holds `box` units at the most. What lies in
// a shrine is ordinary stock and stays there from year to year; only the offering itself is taken, on the day, and only when it is
// whole. The steward may switch the gathering off for a Keeper.
//
// WHO BRINGS IT. The cartage (systems/goods/cartage.ts, "AN OFFERING"): from a store, behind every workshop, stall and court.
// A shrine takes it without hands of its own, a road is enough: a year in which every hand is in the fields can still be
// answered with an offering.
//
// THE FIRST DAY. A Keeper asks for the first time on the first of its days that comes `firstAskAfterDays` (its own, or the table's) after the town's first
// shrine of it was built, and from then on every year, with a shrine or without.
import type { OfferingDef } from "@rc/content";
import type { SetOfferingCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { resolveId } from "../../entities/stores";
import { ticksPerYear } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { fail } from "../build/build";
import type { Failure } from "../build/build";
import { hasRoadAccess, kindOf } from "../city/rules";
import { BOOK_USED, enter } from "../goods/book";
import { WALKER_CART } from "../walkers/tasks";
import type { KeeperRow } from "./keeper-state";
import { keeperOf } from "./tended";

const rulesOf = (ctx: SimContext): OfferingDef => (ctx.content.keepers as NonNullable<SimContext["content"]["keepers"]>).offering;

/** The Keeper whose shrine stands in a slot, or null for any other building, and under rubble. */
export function keeperOfShrine(ctx: SimContext, slot: number): KeeperRow | null {
  const { keepers, buildings: b } = ctx.state;
  if (keepers.length === 0 || b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE) return null;
  const { service } = kindOf(ctx.content, b, slot);
  for (let i = 0; i < keepers.length; i++) if (keeperOf(ctx, keepers[i] as KeeperRow).service === service) return keepers[i] as KeeperRow;
  return null;
}

/** Units of the offering a town of so many residents is asked for. */
export function amountFor(ctx: SimContext, residents: number): number {
  const { perHundred, least } = rulesOf(ctx);
  const units = ((residents * perHundred) / 100) | 0;
  return units < least ? least : units;
}

/** What the Keeper asks for: the amount the notice fixed, before it that of the town as it stands. */
export function amountNow(ctx: SimContext, row: KeeperRow): number {
  if (row.amount > 0) return row.amount;
  const b = ctx.state.buildings;
  let residents = 0;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1) residents += b.residents[i] as number;
  return amountFor(ctx, residents);
}

/** Units of its offering that lie in the shrines of a Keeper. */
export function gathered(ctx: SimContext, row: KeeperRow): number {
  const { buildings, stock } = ctx.state;
  const good = keeperOf(ctx, row).offering;
  let units = 0;
  for (let i = 0; i < buildings.highWater; i++) if (keeperOfShrine(ctx, i) === row) units += stock.data[i * stock.width + good] as number;
  return units;
}

/** Units on their way to the shrines of a Keeper, or to one of them alone. */
export function underWay(ctx: SimContext, row: KeeperRow, only = -1): number {
  const { buildings, walkers } = ctx.state;
  const good = keeperOf(ctx, row).offering;
  let units = 0;
  for (let w = 0; w < walkers.highWater; w++) {
    if (walkers.alive[w] !== 1 || walkers.state[w] !== WALKER_CART || walkers.goodPlusOne[w] !== good + 1) continue;
    const target = resolveId(buildings, (walkers.targetPlusOne[w] as number) - 1);
    if (target >= 0 && (only < 0 ? keeperOfShrine(ctx, target) === row : target === only)) units += walkers.amount[w] as number;
  }
  return units;
}

/** The day on which the town's first shrine of a Keeper was built, or -1. Rubble was a shrine once. */
export function firstShrineDay(ctx: SimContext, row: KeeperRow): number {
  if (row.shrineDay > 0) return row.shrineDay - 1;
  const b = ctx.state.buildings;
  const { service } = keeperOf(ctx, row);
  let day = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || kindOf(ctx.content, b, i).service !== service) continue;
    const built = b.builtDay[i] as number;
    if (day < 0 || built < day) day = built;
  }
  return day;
}

/** True when a Keeper asks on `day`, given that it is one of its days. */
export function asksOn(ctx: SimContext, row: KeeperRow, day: number): boolean {
  if (row.asked > 0) return true;
  const built = firstShrineDay(ctx, row);
  return built >= 0 && day - built >= (keeperOf(ctx, row).firstAskAfterDays ?? ctx.content.keepers?.firstAskAfterDays ?? 0);
}

/** The next day of answer that begins at a tick or after it, counted from tick 0; -1 for a Keeper who asks nothing because no shrine was ever built. */
export function nextDay(ctx: SimContext, row: KeeperRow, tick: number): number {
  if (row.asked === 0 && firstShrineDay(ctx, row) < 0) return -1;
  const { calendar } = ctx.content;
  const { months } = keeperOf(ctx, row);
  const year = calendar.daysPerMonth * calendar.months.length;
  const inYear = (((months[months.length - 1] as number) + 1) % calendar.months.length) * calendar.daysPerMonth;
  let day = ((tick / ticksPerYear(calendar)) | 0) * year + inYear;
  while (day * calendar.ticksPerDay < tick || !asksOn(ctx, row, day)) day += year;
  return day;
}

/** Units all shrines of a Keeper gather together (GATHERING): with something to spare until the notice, rounded up. */
export function gatherGoal(ctx: SimContext, row: KeeperRow): number {
  const amount = amountNow(ctx, row);
  return row.amount > 0 ? amount : ((amount * rulesOf(ctx).gatherPercent + 99) / 100) | 0;
}

/** Units of a good a shrine can still lay into its box; 0 for any other good and any other building. */
export function shrineRoom(ctx: SimContext, slot: number, good: number): number {
  const row = keeperOfShrine(ctx, slot);
  if (row === null || keeperOf(ctx, row).offering !== good) return 0;
  const { stock } = ctx.state;
  const room = rulesOf(ctx).box - (stock.data[slot * stock.width + good] as number);
  return room > 0 ? room : 0;
}

/** Units of a good a shrine asks for now (GATHERING); 0 for any other good and any other building. */
export function offeringAsked(ctx: SimContext, slot: number, good: number): number {
  const row = keeperOfShrine(ctx, slot);
  if (row === null || row.gatherOff === 1 || keeperOf(ctx, row).offering !== good || !hasRoadAccess(ctx, slot)) return 0;
  const missing = gatherGoal(ctx, row) - gathered(ctx, row) - underWay(ctx, row);
  const room = shrineRoom(ctx, slot, good) - underWay(ctx, row, slot);
  const units = missing < room ? missing : room;
  return units > 0 ? units : 0;
}

/** Takes the offering out of the shrines, first come first. The caller has made sure that it is there. */
export function takeOffering(ctx: SimContext, row: KeeperRow, amount: number): void {
  const { buildings, stock } = ctx.state;
  const good = keeperOf(ctx, row).offering;
  let left = amount;
  for (let i = 0; i < buildings.highWater && left > 0; i++) {
    if (keeperOfShrine(ctx, i) !== row) continue;
    const cell = i * stock.width + good;
    const held = stock.data[cell] as number;
    const units = held < left ? held : left;
    stock.data[cell] = held - units;
    left -= units;
  }
  enter(ctx, BOOK_USED, good, amount);
}

/** The row of a Keeper by its id, or null when it has not arrived here. */
export function arrivedAs(ctx: SimContext, id: string): KeeperRow | null {
  const rows = ctx.state.keepers;
  for (let i = 0; i < rows.length; i++) if (keeperOf(ctx, rows[i] as KeeperRow).id === id) return rows[i] as KeeperRow;
  return null;
}

/** Why "setOffering" for a Keeper would be refused, or null. The view asks the same. */
export function checkSetOffering(ctx: SimContext, keeper: string): Failure | null {
  return arrivedAs(ctx, keeper) === null ? fail("reject.keepers.notHere", -1, -1) : null;
}

/** Switches the gathering for a Keeper on or off. What lies in the shrines stays there, and what is on the way still arrives. */
export function setOffering(ctx: SimContext, cmd: SetOfferingCommand): Failure | null {
  const row = arrivedAs(ctx, cmd.keeper);
  if (row === null) return checkSetOffering(ctx, cmd.keeper);
  row.gatherOff = cmd.on ? 0 : 1;
  return null;
}
