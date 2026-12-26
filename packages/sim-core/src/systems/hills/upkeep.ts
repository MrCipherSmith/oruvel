// Tools as the upkeep of a quarry (PRD 8.3; decision D_hill_rules; `producer.upkeep` in the data).
//
// They are no input of a cycle. A day of work wears the tool in hand down by the hands that work: with every hand `perYear` tools go
// in a year, with half of them half as many, so a block costs the same tools however many cut it. A tool that is worn out
// is replaced from the few the site keeps, and carters bring new ones as they bring a workshop its inputs (needs.ts). With none left
// the work goes on at `withoutPercent` of its pace and never stops for it: a stone town without copper is slow, not
// dead. A day on which the site stands still for another reason wears nothing.
//
// WHAT IS KEPT. What the tool in hand is still good for stands in the building's `timer`, which no producer uses otherwise, in shares
// of a tool: a whole one is the days of a year times the hands of the kind, a day of one hand takes `perYear` of them.
import type { BuildingKindDef, UpkeepDef } from "@rc/content";
import type { SimContext } from "../../kernel/state";
import { dayOfTick } from "../city/rules";
import { BOOK_USED, enter } from "../goods/book";

const heldOf = (ctx: SimContext, slot: number, good: number): number => ctx.state.stock.data[slot * ctx.state.stock.width + good] as number;

/** True when a site has a tool for a day of work with so many hands: in hand, or among those it keeps. */
export function hasTool(ctx: SimContext, slot: number, upkeep: UpkeepDef, hands: number): boolean {
  return (ctx.state.buildings.timer[slot] as number) >= upkeep.perYear * hands || heldOf(ctx, slot, upkeep.good) > 0;
}

/** Wears the tool of a site down by a day, taking a new one when the old is worn out. Returns the worker-days the day is worth, of `work` with a tool. */
export function wearTool(ctx: SimContext, slot: number, kind: BuildingKindDef, hands: number, work: number): number {
  const upkeep = kind.producer?.upkeep ?? null;
  if (upkeep === null) return work;
  const { buildings: b, stock } = ctx.state;
  const wear = upkeep.perYear * hands;
  if (!hasTool(ctx, slot, upkeep, hands)) {
    // Whole worker-days by the number of the day, so that over a hundred days the share is exact and no remainder has to be kept.
    const day = dayOfTick(ctx.content, ctx.state.tick);
    const slow = work * upkeep.withoutPercent;
    return ((((day + 1) * slow) / 100) | 0) - (((day * slow) / 100) | 0);
  }
  if ((b.timer[slot] as number) < wear) {
    const { daysPerMonth, months } = ctx.content.calendar;
    const cell = slot * stock.width + upkeep.good;
    stock.data[cell] = (stock.data[cell] as number) - 1;
    enter(ctx, BOOK_USED, upkeep.good, 1);
    b.timer[slot] = (b.timer[slot] as number) + daysPerMonth * months.length * kind.workers;
  }
  b.timer[slot] = (b.timer[slot] as number) - wear;
  return work;
}
