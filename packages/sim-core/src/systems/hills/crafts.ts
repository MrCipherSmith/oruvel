// The knot Many Crafts (PRD FR-MISS-06 and 7.9; decision D_hill_rules): how many different crafts a town has at work.
//
// A good counts when a workshop of the town finished a cycle of it, and its category is one of a craft (`isCraft`). What was bought
// was never made here and does not count. It counts at the checks of the `months` months that begin after the one in which it was
// made last. Only a mission with the knot keeps the months (hills-state.ts).
import { isCraft } from "@rc/content";
import type { GoodDef } from "@rc/content";
import { ticksPerMonth } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";

const monthNow = (ctx: SimContext): number => (ctx.state.tick / ticksPerMonth(ctx.content.calendar)) | 0;

/** A cycle of a good has ended. */
export function noteMade(ctx: SimContext, good: number): void {
  const { made } = ctx.state.hills;
  if (made.length > 0) made[good] = monthNow(ctx) + 1;
}

/** One craft that counts, and at how many more monthly checks it does if none of it is made again. */
export interface CraftAnswer {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  readonly checksLeft: number;
}

/** The crafts that count now for a knot that looks `months` months back, in the order of the goods. */
export function craftsMade(ctx: SimContext, months: number): CraftAnswer[] {
  const { made } = ctx.state.hills;
  const out: CraftAnswer[] = [];
  for (let good = 0; good < made.length; good++) {
    const last = made[good] as number;
    if (last === 0 || !isCraft(ctx.content.goods[good] as GoodDef)) continue;
    const checksLeft = months - (monthNow(ctx) - (last - 1));
    if (checksLeft >= 0) out.push({ good, checksLeft });
  }
  return out;
}
