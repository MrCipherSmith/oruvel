// What is left of the feasts of the Keepers when they are over (D_keepers_feast; the feast itself is feast.ts): the mood, the count for the knot
// *Feast Days*, the rings. In a file of its own because the census and the knots read it, which the feast stands upon.
import type { SimContext } from "../../kernel/state";
import { dayOfTick } from "../city/rules";
import type { KeeperRow } from "./keeper-state";

/** What feasts add to the mood today, and for how many days yet, today counted: of a small and a great one the greater while it lasts. Zeros when both are over. */
export function feastMoodNow(ctx: SimContext): { mood: number; days: number } {
  const def = ctx.content.keepers;
  const rows = ctx.state.keepers;
  if (def === null || rows.length === 0) return { mood: 0, days: 0 };
  const { feast } = def;
  let [last, lastGreat] = [0, 0];
  for (let i = 0; i < rows.length; i++) {
    const { heldDay, greatDay } = rows[i] as KeeperRow;
    if (heldDay > last) last = heldDay;
    if (greatDay > lastGreat) lastGreat = greatDay;
  }
  const today = dayOfTick(ctx.content, ctx.state.tick) + 1;
  if (feast.great !== null && lastGreat > 0 && lastGreat + feast.great.moodDays > today) return { mood: feast.great.mood, days: lastGreat + feast.great.moodDays - today };
  return last > 0 && last + feast.moodDays > today ? { mood: feast.mood, days: last + feast.moodDays - today } : { mood: 0, days: 0 };
}

export const feastMood = (ctx: SimContext): number => feastMoodNow(ctx).mood;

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
