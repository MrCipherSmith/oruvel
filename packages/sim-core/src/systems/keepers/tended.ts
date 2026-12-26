// "keepers.month" (PRD 7.7; FR-RELG-09; decision D_keepers; docs/planning/keepers.md, 2.3): were the houses tended?
//
// Every Keeper looks at some months of the year (`months` in data/keepers.json). On the first tick of a month
// the month that ended is looked at: for every Keeper who has arrived and whose month it was, the residents of the
// houses where the service of the Keeper's shrines still holds are added to `served` and all residents to
// `all`. After the last of the months the two sums become `servedLast` and `allLast` and begin
// anew. "Tended" is a yes when the first is at least `tendedPercent` of the second; a time without
// a single resident is a no. A large town therefore counts by its people, and a month in which the
// shrines had no hands is felt but not the end of it.
//
// It runs right after "trouble.month" wrote the month down. The first tick of a town has no month before it.
import type { KeeperDef } from "@rc/content";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import type { KeeperRow } from "./keeper-state";

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

export const keeperOf = (ctx: SimContext, row: KeeperRow): KeeperDef => ctx.content.keepers?.keepers[row.keeper] as KeeperDef;

/** True while a shrine-keeper's visit still holds at a house. */
export function isTended(ctx: SimContext, slot: number, row: KeeperRow): boolean {
  const { serviceUntil, tick } = ctx.state;
  return (serviceUntil.data[slot * serviceUntil.width + keeperOf(ctx, row).service] as number) > tick;
}

/** How many of the Keepers who have arrived a house is tended for: what a tier's `worship` counts. */
export function keepersAt(ctx: SimContext, slot: number): number {
  let count = 0;
  for (let i = 0; i < ctx.state.keepers.length; i++) if (isTended(ctx, slot, ctx.state.keepers[i] as KeeperRow)) count++;
  return count;
}

/** Residents in houses tended for a Keeper now, and all residents. */
export function tendedNow(ctx: SimContext, row: KeeperRow): { served: number; all: number } {
  const b = ctx.state.buildings;
  let served = 0;
  let all = 0;
  for (let slot = 0; slot < b.highWater; slot++) {
    const residents = b.residents[slot] as number;
    if (b.alive[slot] !== 1 || residents === 0) continue;
    all += residents;
    if (isTended(ctx, slot, row)) served += residents;
  }
  return { served, all };
}

/** "Tended": yes or no for two sums. */
export function isEnough(ctx: SimContext, served: number, all: number): boolean {
  return all > 0 && served * 100 >= (ctx.content.keepers?.tendedPercent ?? 100) * all;
}

function countMonth(ctx: SimContext): void {
  const { state, content } = ctx;
  if (state.keepers.length === 0 || state.tick === state.startTick) return;
  const year = content.calendar.months.length;
  const ended = (dateAtTickInto(content.calendar, state.tick, date).monthIndex + year - 1) % year;
  for (let i = 0; i < state.keepers.length; i++) {
    const row = state.keepers[i] as KeeperRow;
    const { months } = keeperOf(ctx, row);
    if (!months.includes(ended)) continue;
    const now = tendedNow(ctx, row);
    row.served += now.served;
    row.all += now.all;
    if (ended !== months[months.length - 1]) continue;
    row.servedLast = row.served;
    row.allLast = row.all;
    row.served = 0;
    row.all = 0;
  }
}

export const keepersMonthSystem: SystemDef<SimContext> = { id: "keepers.month", cadence: "monthly", staggered: false, run: countMonth };

