// "labour.assign" (PRD 7.4; FR-LABR-01 to 04): once a day the city's one pool of workers
// is shared out. The pool is the workforce of the census. Every building that needs
// workers and has road access asks for them; jobs are filled sector by sector in the
// steward's order (`sectorOrder`; a new town has the order of the data, and only a town with
// town rules may change it: systems/economy/orders.ts), and within a sector the older building first (by the day it was placed,
// then by slot). A building is filled whole before the next gets anyone, so a shortage
// leaves the youngest buildings of the last sectors empty. A building without road access
// gets nobody, and so does one that is switched off, itself or with its sector: its hands go
// to the others by the same order at the next daily sharing, which is also when a new order
// takes effect. In a sandbox city labour is not counted: every building with road access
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
//
// FOOD HANDS (FR-HOUS-03, FR-STOR-04; the owner's decision "milder fire and grain from the
// Council"). Food in a store feeds nobody until a stall has fetched it, and the same order
// that left a cut crop on its plot leaves food in the store: fields and the watch come
// before stores, and within the stores' sector an older granary is filled whole before a
// stall gets anybody, so a young town can hold grain for months while every larder is
// empty. Therefore, before the sector order is gone through and after the harvest hands:
//   1. a stall that holds goods of its own to hand out gets its smallest working crew;
//   2. a stall with room for a whole buyer's load, and the oldest store that holds a good
//      it sells, get their smallest working crews TOGETHER: if the pool cannot cover what
//      the two still lack, neither is given anything for it, because a store with a crew
//      and no buyer, or a buyer and no crew at the store, would only take hands from the
//      fields.
// Both must have road access and be switched on; rubble counts for nothing. A building never gets two crews:
// what the harvest hands or an earlier step gave it counts. So a granary keeps hands for
// food only while a stall can still take a load, and gives them back to the fields when
// the stall is full or the granary is empty. Whether a road joins the two is not asked
// here: the buyer finds that out. The rule has no number of its own. It asks what a stall's
// kind sells, so a trading court and the goods yard that holds its baskets have it as well:
// a court that sells several categories looks for a store for each category of which it has
// nothing left (a full shelf of grain must not keep the yard's hands away from the baskets).
//
// TAX HANDS (decision D_m2_early_years). A town that pays its own way lives on tax, and
// administration is served after the workshops: a young town puts up its hall, the workshops
// take the last hands, and no ring ever comes in. Therefore, after the harvest and the food
// hands and before the sector order is gone through, the oldest tax hall and the oldest house
// of the tax service (the reckoner) get their smallest working crews TOGETHER: tax needs both,
// so while one of them is missing, or the pool cannot cover both, neither is given anything.
// The rest of their crews waits for its turn in the steward's order. It is no rule for the
// first tax alone: that was tried, and the crews left again the day after the first few rings.
//
// FIELD HANDS AND LODGES (PRD FR-LABR-06; systems/works/seasonal.ts). Between harvest and sowing the hands of the fields are offered to the
// works lodges in whole crews, ahead of everything else here. In the growing season the fields come before a lodge whatever the order of the
// sectors, unless the steward told the lodge to keep its people.
import type { VendorDef } from "@rc/content";
import type { SystemDef } from "../../kernel/scheduler";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, takeCensus } from "./census";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { wideRowSum } from "../../entities/tables";
import { fieldsCall, shareFieldHands } from "../works/seasonal";
import { COL_EXTRA, COL_FIELDS_LAST, rowOf } from "../works/works-state";
import {
  PLOT_IDLE, PLOT_SOWN, footprintUnderWater, hasRoadAccess, isSwitchedOff, kindOf, roomFor, workersNeeded, workersNeededBy, workingCrew,
} from "./rules";

const census = emptyCensus();
let order = new Int32Array(64);
/** Hands given ahead of the sector order, by position in `order`. */
let ahead = new Int32Array(64);
/** One flag per good: a crop of this good waits on some plot today. */
let waits = new Uint8Array(0);
/** One entry per building slot: the crew it has ahead of the sector order (harvest, food and tax hands). */
let crews = new Int32Array(64);
/** Position of each sector in the steward's order. */
let ranks = new Int32Array(0);
const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** Fills `ranks` from the state: the sector with rank 0 is given hands first. */
function readRanks(ctx: SimContext): void {
  const order = ctx.state.sectorOrder;
  if (ranks.length !== order.length) ranks = new Int32Array(order.length);
  for (let p = 0; p < order.length; p++) ranks[order[p] as number] = p;
}

/** The rank of a sector; a building of no sector (-1) comes before all, and never asks for hands. */
function rankOf(sector: number): number {
  return sector < 0 ? -1 : (ranks[sector] as number);
}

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
    // Nobody cuts or carts on a plot that is switched off; a carter who is already out still comes.
    if ((b.walkersOut[i] as number) === 0 && isSwitchedOff(ctx, i)) continue;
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

/** True when a store can take a good that is marked in `marked` now: its kind, its room and the steward's rule for the good. */
function takesMarked(ctx: SimContext, slot: number, marked: Uint8Array): boolean {
  const storage = kindOf(ctx.content, ctx.state.buildings, slot).storage;
  if (storage === null) return false;
  for (let g = 0; g < marked.length; g++) if (marked[g] === 1 && roomFor(ctx, slot, g) > 0) return true;
  return false;
}

/** The oldest store with road access (then the lower slot) that holds a good of the category, or -1. */
function storeHolding(ctx: SimContext, category: VendorDef["sells"][number]): number {
  const state = ctx.state;
  const b = state.buildings;
  const stock = state.stock;
  const goods = ctx.content.goods;
  let best = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(ctx.content, b, i).storage === null) continue;
    if (best >= 0 && (b.builtDay[i] as number) >= (b.builtDay[best] as number)) continue;
    let holds = false;
    const row = i * stock.width;
    for (let g = 0; g < stock.width && !holds; g++) holds = (stock.data[row + g] as number) > 0 && goods[g]?.category === category;
    if (holds && hasRoadAccess(ctx, i) && !isSwitchedOff(ctx, i)) best = i;
  }
  return best;
}

/** Units of a category's goods a building holds. */
function heldOf(ctx: SimContext, slot: number, category: VendorDef["sells"][number]): number {
  const stock = ctx.state.stock;
  const goods = ctx.content.goods;
  let units = 0;
  for (let g = 0; g < stock.width; g++) if (goods[g]?.category === category) units += stock.data[slot * stock.width + g] as number;
  return units;
}

/**
 * The food hands rule (see the head of this file). `crews` has one entry per building slot:
 * on entry the crew a building already has ahead of the order (harvest hands), on return
 * also what this rule gave. Stalls are gone through in slot order. Returns what is left of
 * `pool`.
 */
function giveFoodHands(ctx: SimContext, pool: number, crews: Int32Array): number {
  const state = ctx.state;
  const content = ctx.content;
  const b = state.buildings;
  let left = pool;
  for (let step = 0; step < 2 && left > 0; step++) {
    for (let i = 0; i < b.highWater && left > 0; i++) {
      if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
      const vendor = kindOf(content, b, i).vendor;
      if (vendor === null || !hasRoadAccess(ctx, i) || isSwitchedOff(ctx, i)) continue;
      const own = wideRowSum(state.stock, i);
      const lacks = (crews[i] as number) > 0 ? 0 : workingCrew(content, workersNeededBy(ctx, i));
      if (step === 0) {
        // 1. Goods of its own to hand out.
        if (own === 0 || lacks === 0 || lacks > left) continue;
        crews[i] = lacks;
        left -= lacks;
        continue;
      }
      // 2. Room for a buyer's load, and a store that holds what the stall sells: both or neither.
      const carry = content.walkers.kinds[vendor.buyerWalker]?.carry ?? 0;
      if (carry <= 0 || vendor.stockRoom - own < carry) continue;
      for (let k = 0; k < vendor.sells.length; k++) {
        const category = vendor.sells[k] as VendorDef["sells"][number];
        if (vendor.sells.length > 1 && heldOf(ctx, i, category) > 0) continue;
        const store = storeHolding(ctx, category);
        if (store < 0) continue;
        const stallLacks = (crews[i] as number) > 0 ? 0 : lacks;
        const storeLacks = (crews[store] as number) > 0 ? 0 : workingCrew(content, workersNeededBy(ctx, store));
        if (stallLacks + storeLacks > left) continue;
        if (stallLacks > 0) crews[i] = stallLacks;
        if (storeLacks > 0) crews[store] = storeLacks;
        left -= stallLacks + storeLacks;
      }
    }
  }
  return left;
}

/** The oldest building (then the lower slot) `wanted` picks that has road access and is switched on; -1 for none. */
function oldestOf(ctx: SimContext, wanted: (slot: number) => boolean): number {
  const b = ctx.state.buildings;
  let best = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || !wanted(i) || !hasRoadAccess(ctx, i) || isSwitchedOff(ctx, i)) continue;
    if (best < 0 || (b.builtDay[i] as number) < (b.builtDay[best] as number)) best = i;
  }
  return best;
}

/** The tax hands rule (see the head of this file); `crews` and the answer are those of `giveFoodHands`. */
function giveTaxHands(ctx: SimContext, pool: number, crews: Int32Array): number {
  const { state, content } = ctx;
  const town = content.town;
  if (town === null || pool <= 0) return pool;
  const b = state.buildings;
  const hall = oldestOf(ctx, (slot) => b.kind[slot] === town.taxHall);
  const reckoner = hall < 0 ? -1 : oldestOf(ctx, (slot) => kindOf(content, b, slot).service === town.taxService);
  if (reckoner < 0) return pool;
  const forHall = workingCrew(content, workersNeededBy(ctx, hall));
  const forReckoner = workingCrew(content, workersNeededBy(ctx, reckoner));
  if (forHall + forReckoner > pool) return pool;
  crews[hall] = forHall;
  crews[reckoner] = forReckoner;
  return pool - forHall - forReckoner;
}

/** True for a works lodge that lets the fields go first in the growing season. */
function comesAfterFields(ctx: SimContext, slot: number): boolean {
  return kindOf(ctx.content, ctx.state.buildings, slot).role === "lodge" && rowOf(ctx.state.works, slot, COL_FIELDS_LAST) === 0;
}

/** Hands the fields behind position `from` of the order still ask for. */
function fieldsLack(ctx: SimContext, list: Int32Array, from: number, count: number): number {
  let hands = 0;
  for (let k = from + 1; k < count; k++) {
    if (kindOf(ctx.content, ctx.state.buildings, list[k] as number).plot !== null) hands += workersNeededBy(ctx, list[k] as number) - (ahead[k] as number);
  }
  return hands;
}

function assignLabour(ctx: SimContext): void {
  const state = ctx.state;
  if (state.works.on === 1) shareFieldHands(ctx, state.sandbox === 1 ? 0x7fffffff : takeCensus(ctx, census).workforce);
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
  readRanks(ctx);
  list.sort((p, q) => {
    const bySector = rankOf(kindOf(content, b, p).sector) - rankOf(kindOf(content, b, q).sector);
    if (bySector !== 0) return bySector;
    const byAge = (b.builtDay[p] as number) - (b.builtDay[q] as number);
    return byAge !== 0 ? byAge : p - q;
  });
  let pool = takeCensus(ctx, census).workforce;
  // Harvest hands: the smallest working crew for every store that can take a waiting crop.
  if (ahead.length < count) ahead = new Int32Array(order.length);
  ahead.fill(0, 0, count);
  // Field hands, in whole crews, for the lodges that lead them.
  if (state.works.on === 1) {
    for (let k = 0; k < count && pool > 0; k++) {
      const led = rowOf(state.works, list[k] as number, COL_EXTRA) * (content.works?.crewSize ?? 0);
      ahead[k] = led < pool ? led : pool;
      pool -= ahead[k] as number;
    }
  }
  const calling = state.works.on === 1 && fieldsCall(ctx);
  if (waits.length !== content.goods.length) waits = new Uint8Array(content.goods.length);
  if (cropsWaiting(ctx, waits)) {
    for (let k = 0; k < count && pool > 0; k++) {
      const slot = list[k] as number;
      if (!takesMarked(ctx, slot, waits)) continue;
      const crew = workingCrew(content, workersNeededBy(ctx, slot));
      // A crew too small to work would only take hands from the fields.
      if (crew > pool) continue;
      ahead[k] = crew;
      pool -= crew;
    }
  }
  // Food hands: stalls with food to hand out, and a stall with room together with the store that holds what it sells.
  if (crews.length < b.highWater) crews = new Int32Array(b.capacity);
  crews.fill(0, 0, b.highWater);
  for (let k = 0; k < count; k++) crews[list[k] as number] = ahead[k] as number;
  pool = giveTaxHands(ctx, giveFoodHands(ctx, pool, crews), crews);
  for (let k = 0; k < count; k++) ahead[k] = crews[list[k] as number] as number;
  for (let k = 0; k < count; k++) {
    const slot = list[k] as number;
    const had = ahead[k] as number;
    const needed = workersNeededBy(ctx, slot) - had;
    // What the fields behind it in the order still lack is not for a lodge that lets them go first.
    const open = calling && comesAfterFields(ctx, slot) ? pool - fieldsLack(ctx, list, k, count) : pool;
    const given = needed < open ? needed : open > 0 ? open : 0;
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
 * not in the growing season. The food hands and the tax hands are counted as they stand
 * today: the buildings they serve get their smallest crews ahead of every plot. A plot that is switched
 * off can count on nobody. In a sandbox city labour is not counted: the full crew.
 */
export function handsForIdlePlot(ctx: SimContext, slot: number): number {
  const state = ctx.state;
  const b = state.buildings;
  const content = ctx.content;
  const own = kindOf(content, b, slot);
  if (!hasRoadAccess(ctx, slot) || isSwitchedOff(ctx, slot)) return 0;
  const wanted = workersNeeded(own, b.w[slot] as number, b.h[slot] as number, PLOT_SOWN);
  if (state.sandbox === 1) return wanted;
  let pool = takeCensus(ctx, census).workforce;
  if (crews.length < b.highWater) crews = new Int32Array(b.capacity);
  crews.fill(0, 0, b.highWater);
  giveTaxHands(ctx, giveFoodHands(ctx, pool, crews), crews);
  readRanks(ctx);
  for (let i = 0; i < b.highWater && pool > 0; i++) {
    if (i === slot || b.alive[i] !== 1 || !hasRoadAccess(ctx, i) || isSwitchedOff(ctx, i)) continue;
    const kind = kindOf(content, b, i);
    if (comesAfterFields(ctx, i)) continue;
    // Served before this plot: an earlier sector, or the same sector and older (then the lower slot).
    const bySector = rankOf(kind.sector) - rankOf(own.sector);
    const byAge = (b.builtDay[i] as number) - (b.builtDay[slot] as number);
    if (bySector > 0 || (bySector === 0 && (byAge > 0 || (byAge === 0 && i > slot)))) {
      // Served after it, but the food hands come first.
      pool -= crews[i] as number;
      continue;
    }
    const idlePlot = kind.plot !== null && b.state[i] === PLOT_IDLE && b.ruin[i] !== RUIN_RUBBLE && (b.cropPlusOne[i] as number) !== 0;
    pool -= idlePlot ? workersNeeded(kind, b.w[i] as number, b.h[i] as number, PLOT_SOWN) : workersNeededBy(ctx, i);
  }
  return pool <= 0 ? 0 : pool < wanted ? pool : wanted;
}

export const labourAssignSystem: SystemDef<SimContext> = { id: "labour.assign", cadence: "daily", staggered: false, run: assignLabour };
