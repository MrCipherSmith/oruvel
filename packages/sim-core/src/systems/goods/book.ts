// The town's book of goods (docs/planning/m2-build-plan.md, line 2; decision D_m2_chains): what
// was made, used and lost of every good, in units, in the running month and in the month closed
// last. It is the figure behind "made and used" on the Stores page, and the proof that no unit
// comes from nothing or goes nowhere:
//
//   made + brought = used + burnt + cleared + sold + the change of what stores, stalls, courts, workshops, plots
//          and walkers on the road hold
//
// WHAT COUNTS. Made: the output of a workshop's or a pit's cycle, a harvest when it is cut, and
// grain the Council sends. Used: the input of a cycle, and a unit handed into a larder (from
// then on it is counted there in resident-months: kernel/state.ts, `stock`). Burnt: what lay in
// a building that burnt down. Cleared: what lay in one the steward cleared, and the load of a carter who has neither a
// building to go home to nor a taker. Sold: what left the stores for
// Naveth's order (systems/mission/order.ts), for a neighbour's request (systems/mission/requests.ts) or to a caravan. Brought: what a caravan sold or gave to
// the stores (systems/mission/visitors.ts). Nothing else changes the units a town holds.
//
// The book is kept in a town with town rules only; elsewhere every number stays 0. Fields are
// matched by name in a save (id table `bookFields`): a new one is added at the end.
import type { SimContext, SimState } from "../../kernel/state";
import { kindOf } from "../city/rules";

export const BOOK_FIELDS = ["made", "used", "burnt", "cleared", "sold", "brought"] as const;
export type BookField = (typeof BOOK_FIELDS)[number];
export const BOOK_MADE = 0;
export const BOOK_USED = 1;
export const BOOK_BURNT = 2;
export const BOOK_CLEARED = 3;
export const BOOK_SOLD = 4;
export const BOOK_BROUGHT = 5;

/** Writes `units` of a good into a field of the running month. */
export function enter(ctx: SimContext, field: number, good: number, units: number): void {
  if (units <= 0 || ctx.content.town === null) return;
  const book = ctx.state.bookNow;
  const cell = field * ctx.content.goods.length + good;
  book[cell] = (book[cell] as number) + units;
}

/** Writes everything a building holds into a field: it is lost with the building. */
export function enterAllHeld(ctx: SimContext, field: number, slot: number): void {
  const stock = ctx.state.stock;
  for (let g = 0; g < stock.width; g++) enter(ctx, field, g, stock.data[slot * stock.width + g] as number);
}

/** Units of a good the town holds outside its larders: in every building that is no house, and on the road. */
export function unitsInTown(ctx: SimContext, good: number): number {
  const { buildings: b, walkers, stock } = ctx.state;
  let units = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] === 1 && kindOf(ctx.content, b, i).role !== "house") units += stock.data[i * stock.width + good] as number;
  }
  for (let w = 0; w < walkers.highWater; w++) {
    if (walkers.alive[w] === 1 && walkers.goodPlusOne[w] === good + 1) units += walkers.amount[w] as number;
  }
  return units;
}

/** First tick of a month: the running month becomes the last closed one. */
export function closeBook(state: SimState): void {
  state.bookLast.set(state.bookNow);
  state.bookNow.fill(0);
}

/** A field of the last closed month, or with `now` of the running one. */
export function booked(ctx: SimContext, field: number, good: number, now = false): number {
  return (now ? ctx.state.bookNow : ctx.state.bookLast)[field * ctx.content.goods.length + good] as number;
}
