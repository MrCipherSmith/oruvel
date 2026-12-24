// "labour.assign" (PRD 7.4; FR-LABR-01 to 04): once a day the city's one pool of workers
// is shared out. The pool is the workforce of the census. Every building that needs
// workers and has road access asks for them; jobs are filled sector by sector in the order
// of the sector list in the data (the default order; the player's own order arrives with
// the Hands page), and within a sector the older building first (by the day it was placed,
// then by slot). A building is filled whole before the next gets anyone, so a shortage
// leaves the youngest buildings of the last sectors empty. A building without road access
// gets nobody. In a sandbox city labour is not counted: every building with road access
// has all the hands it needs.
//
// HARVEST HANDS (FR-FARM-03, FR-PROD-03). A cut crop is worth nothing on the plot, and the
// sector order alone would leave it there: fields come before stores, so in a town short of
// hands the fields take everybody and no store works when the carters come. Therefore, on
// a day on which a crop WAITS, every store that accepts it and has room is given its
// smallest working crew (`workingCrew`: the fewest hands at which a building works at all,
// from `labour.minEfficiencyPercent`) BEFORE the sector order is gone through, the older
// store first; the sector order then fills these stores up in their turn like any other
// building. A crop waits when a plot with road access that is not under water holds cut
// goods, has a carter out with a load, or is sown and has come to its harvest month (so
// the store stands ready on the day of the cut, not a day late). The rule takes the
// smallest crew and no more, so that the fields keep the carters and the watch keeps as
// many wardens as can be spared; a store whose smallest crew the pool can no longer cover
// gets nobody ahead of the order, because fewer hands would not make it work.
import type { SystemDef } from "../../kernel/scheduler";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, takeCensus } from "./census";
import { RUIN_RUBBLE } from "../../entities/buildings";
import {
  PLOT_IDLE, PLOT_SOWN, acceptsCategory, footprintUnderWater, hasRoadAccess, kindOf, storageRoom, workersNeeded, workersNeededBy, workingCrew,
} from "./rules";

const census = emptyCensus();
let order = new Int32Array(64);
/** Hands given ahead of the sector order, by position in `order`. */
let ahead = new Int32Array(64);
/** One flag per good: a crop of this good waits on some plot today. */
let waits = new Uint8Array(0);
const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** Marks in `out` the goods of the crops that wait on plots today; returns whether any does. */
function cropsWaiting(ctx: SimContext, out: Uint8Array): boolean {
  const state = ctx.state;
  const b = state.buildings;
  const stock = state.stock;
  let any = false;
  let dated = false;
  out.fill(0);
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    const plot = kindOf(ctx.content, b, i).plot;
    if (plot === null || !hasRoadAccess(ctx, i) || footprintUnderWater(state, i)) continue;
    const row = i * stock.width;
    for (let g = 0; g < stock.width && g < out.length; g++) {
      if ((stock.data[row + g] as number) > 0) {
        out[g] = 1;
        any = true;
      }
    }
    const crop = (b.cropPlusOne[i] as number) - 1;
    if (crop < 0 || crop >= out.length) continue;
    // A load on a carter's back waits as much as one on the ground: the store must still
    // be at work when the carter arrives.
    let due = (b.walkersOut[i] as number) > 0;
    if (!due && b.state[i] === PLOT_SOWN) {
      if (!dated) {
        dateAtTickInto(ctx.content.calendar, state.tick, date);
        dated = true;
      }
      due = date.monthIndex === plot.harvestMonth;
    }
    if (due) {
      out[crop] = 1;
      any = true;
    }
  }
  return any;
}

/** True when a store accepts a good that is marked in `marked`. */
function takesMarked(ctx: SimContext, slot: number, marked: Uint8Array): boolean {
  const storage = kindOf(ctx.content, ctx.state.buildings, slot).storage;
  if (storage === null) return false;
  const goods = ctx.content.goods;
  for (let g = 0; g < marked.length; g++) {
    if (marked[g] === 1 && acceptsCategory(storage.accepts, goods[g]?.category)) return true;
  }
  return false;
}

function assignLabour(ctx: SimContext): void {
  const state = ctx.state;
  const b = state.buildings;
  let count = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    const needed = workersNeededBy(ctx, i);
    if (needed === 0 || !hasRoadAccess(ctx, i)) {
      if (b.staff[i] !== 0) b.staff[i] = 0;
      continue;
    }
    if (state.sandbox === 1) {
      b.staff[i] = needed > 255 ? 255 : needed;
      continue;
    }
    if (count === order.length) {
      const grown = new Int32Array(order.length * 2);
      grown.set(order);
      order = grown;
    }
    order[count++] = i;
  }
  if (state.sandbox === 1 || count === 0) return;
  const content = ctx.content;
  const list = order.subarray(0, count);
  list.sort((p, q) => {
    const bySector = kindOf(content, b, p).sector - kindOf(content, b, q).sector;
    if (bySector !== 0) return bySector;
    const byAge = (b.builtDay[p] as number) - (b.builtDay[q] as number);
    return byAge !== 0 ? byAge : p - q;
  });
  let pool = takeCensus(ctx, census).workforce;
  // Harvest hands: the smallest working crew for every store that can take a waiting crop.
  if (ahead.length < count) ahead = new Int32Array(order.length);
  ahead.fill(0, 0, count);
  if (waits.length !== content.goods.length) waits = new Uint8Array(content.goods.length);
  if (cropsWaiting(ctx, waits)) {
    for (let k = 0; k < count && pool > 0; k++) {
      const slot = list[k] as number;
      if (!takesMarked(ctx, slot, waits) || storageRoom(ctx, slot) === 0) continue;
      const crew = workingCrew(content, workersNeededBy(ctx, slot));
      // A crew too small to work would only take hands from the fields.
      if (crew > pool) continue;
      ahead[k] = crew;
      pool -= crew;
    }
  }
  for (let k = 0; k < count; k++) {
    const slot = list[k] as number;
    const had = ahead[k] as number;
    const needed = workersNeededBy(ctx, slot) - had;
    const given = needed < pool ? needed : pool;
    const staff = had + given;
    b.staff[slot] = staff > 255 ? 255 : staff;
    pool -= given;
  }
}

/**
 * The hands a plot that lies idle may count on once it is sown, as the town stands today
 * (the inspector's forecast, FR-FARM-07; read only, nothing is changed). It is the sharing
 * rule above with today's workforce: every building with road access that is served before
 * this plot takes its crew first, and every other idle plot that will be sown with it counts
 * with the hands it will then ask for; what the pool has left, up to the plot's own crew,
 * is the answer. The harvest hands rule is left out: it moves hands in the month of the cut,
 * not in the growing season. In a sandbox city labour is not counted: the full crew.
 */
export function handsForIdlePlot(ctx: SimContext, slot: number): number {
  const state = ctx.state;
  const b = state.buildings;
  const content = ctx.content;
  const own = kindOf(content, b, slot);
  if (!hasRoadAccess(ctx, slot)) return 0;
  const wanted = workersNeeded(own, b.w[slot] as number, b.h[slot] as number, PLOT_SOWN);
  if (state.sandbox === 1) return wanted;
  let pool = takeCensus(ctx, census).workforce;
  for (let i = 0; i < b.highWater && pool > 0; i++) {
    if (i === slot || b.alive[i] !== 1 || !hasRoadAccess(ctx, i)) continue;
    const kind = kindOf(content, b, i);
    // Served before this plot: an earlier sector, or the same sector and older (then the lower slot).
    const bySector = kind.sector - own.sector;
    const byAge = (b.builtDay[i] as number) - (b.builtDay[slot] as number);
    if (bySector > 0 || (bySector === 0 && (byAge > 0 || (byAge === 0 && i > slot)))) continue;
    const idlePlot = kind.plot !== null && b.state[i] === PLOT_IDLE && b.ruin[i] !== RUIN_RUBBLE && (b.cropPlusOne[i] as number) !== 0;
    pool -= idlePlot ? workersNeeded(kind, b.w[i] as number, b.h[i] as number, PLOT_SOWN) : workersNeededBy(ctx, i);
  }
  return pool <= 0 ? 0 : pool < wanted ? pool : wanted;
}

export const labourAssignSystem: SystemDef<SimContext> = { id: "labour.assign", cadence: "daily", staggered: false, run: assignLabour };
