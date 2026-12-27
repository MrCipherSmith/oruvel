// What is left of the feasts of the Keepers when they are over (D_keepers_feast; the feast itself is feast.ts): the mood, the count for the knot
// *Feast Days*, the rings. In a file of its own because the census and the knots read it, which the feast stands upon.
import type { SimContext } from "../../kernel/state";
import { dayOfTick } from "../city/rules";
import type { KeeperRow } from "./keeper-state";

/** Days the mood of the last feast still lasts, today counted; 0 when it is over. */
export function feastMoodDays(ctx: SimContext): number {
  const def = ctx.content.keepers;
  const rows = ctx.state.keepers;
  if (def === null || rows.length === 0) return 0;
  let last = 0;
  for (let i = 0; i < rows.length; i++) if ((rows[i] as KeeperRow).heldDay > last) last = (rows[i] as KeeperRow).heldDay;
  if (last === 0) return 0;
  const left = last + def.feast.moodDays - (dayOfTick(ctx.content, ctx.state.tick) + 1);
  return left > 0 ? left : 0;
}

/** What feasts add to the mood today. */
export const feastMood = (ctx: SimContext): number => (feastMoodDays(ctx) > 0 ? (ctx.content.keepers?.feast.mood ?? 0) : 0);

/** Feasts held within the last `days` days, by the two last ones of every Keeper. */
export function feastsSince(ctx: SimContext, days: number): number {
  const rows = ctx.state.keepers;
  const from = dayOfTick(ctx.content, ctx.state.tick) + 1 - days;
  let count = 0;
  for (let i = 0; i < rows.length; i++) {
    const { heldDay, heldBefore } = rows[i] as KeeperRow;
    if (heldDay > 0 && heldDay > from) count++;
    if (heldBefore > 0 && heldBefore > from) count++;
  }
  return count;
}

/** Rings paid for feasts, as the ledger has its lines: spending is below zero. */
export function feastRings(rows: readonly KeeperRow[]): { thisYear: number; lastYear: number } {
  let [thisYear, lastYear] = [0, 0];
  for (let i = 0; i < rows.length; i++) {
    thisYear -= (rows[i] as KeeperRow).feastRings;
    lastYear -= (rows[i] as KeeperRow).feastRingsLast;
  }
  return { thisYear, lastYear };
}
