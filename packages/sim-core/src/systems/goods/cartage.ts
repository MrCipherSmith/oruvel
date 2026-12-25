// Storage and cartage (PRD 7.5; FR-STOR-01, 04, 06; FR-WALK-07).
//
// STORAGE is by room: a storage building holds any mix of the goods its kind accepts up to
// one capacity in units. It takes and gives goods only while it works (road access and
// enough hands).
//
// A CARTER takes a load from the building it works for to the nearest taker: the storage
// that accepts the good, has room and is nearest by road (ties to the lower id), within
// `cartSearchLimit` road tiles. If there is none it is not sent, the goods stay where they
// are and the building reports why. On arrival it puts down what fits; with the rest it
// goes on to the next taker, or carries it back. Then it walks home, and if more is
// waiting there it takes the next load at once. Goods are never lost on the way: whatever
// happens to the roads or the taker, the load ends in a store or back in its building.
//
// A BUYER of a stall walks to the nearest storage that holds something the stall sells,
// takes up to its load (never more than the stall has room for) and brings it home.
//
// A CROP LEFT ON A PLOT. A plot's own hands cart its harvest, and they go on for as long as
// anything lies on the plot, whatever the plot's state: a crop that found no store in its
// season (none built, none with room, no road) is brought in on the first day a store can
// take it, by the hands the plot then asks for (systems/city/rules.ts, `workersNeededBy`),
// while the stores that can take it are given hands first (systems/city/labour.ts). A crop
// is never lost for being late. WHEN THE WATER RETURNS a plot with any tile under water is
// idle (FR-FARM-02): no carter goes into it, it asks for no hands, and it reports
// "report.plot.underWater". What lies on it is kept whole through the flood (nothing but
// fire destroys goods, PRD PD-08) and is carted when the water has left, beside the new
// sowing.
//
// "cartage.send" looks at every plot that holds goods and every stall once a day, staggered
// by building slot.
import type { BuildingKindDef, GoodCategory } from "@rc/content";
import { idOfSlot, resolveId } from "../../entities/stores";
import { wideRowSum } from "../../entities/tables";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { routeOnRoads } from "../../routing/roadroute";
import { MODE_ROAD, ROUTE_FLOODED, ROUTE_FOUND, ROUTE_NONE } from "../../routing/route";
import { takerField } from "../../routing/takers";
import { spawnWalker } from "../city/entities";
import {
  REPORT_CART_NOWHERE, REPORT_NONE, REPORT_PLOT_UNDER_WATER, REPORT_ROUTE_FLOODED, REPORT_STORE_NOTHING,
  acceptsCategory, accessTileOf, doorTilesOf, firstGoodHeld, footprintUnderWater, isWorking, kindOf, plotCarterLimit, staffOf, storageRoom,
} from "../city/rules";
import { WALKER_BUY, WALKER_CART, sendOnRoute } from "../walkers/tasks";

export { storageRoom };

const accepts = acceptsCategory;

/** Outcome of the last search: the building found, its road tile, and the road tile to start from. */
const found = { slot: -1, tile: -1, from: -1, flooded: false };

/** Scratch lists of `doorTilesOf`. */
const doors: number[] = [];
const starts: number[] = [];

/** Fills the taker lists with the road tiles of the storages that will do: the first of each, or every one. */
function listStorages(ctx: SimContext, wanted: (slot: number, kind: BuildingKindDef) => boolean, everyDoor: boolean): number {
  const derived = ctx.derived;
  const b = ctx.state.buildings;
  let count = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    const kind = kindOf(ctx.content, b, i);
    if (kind.storage === null || !wanted(i, kind) || !isWorking(ctx, i)) continue;
    const n = doorTilesOf(ctx, i, doors);
    for (let k = 0; k < (everyDoor ? n : n > 0 ? 1 : 0); k++) {
      if (count === derived.takerTiles.length) {
        const tiles = new Int32Array(count * 2);
        const ids = new Int32Array(count * 2);
        tiles.set(derived.takerTiles);
        ids.set(derived.takerIds);
        derived.takerTiles = tiles;
        derived.takerIds = ids;
      }
      derived.takerTiles[count] = doors[k] as number;
      derived.takerIds[count] = idOfSlot(b, i);
      count++;
    }
  }
  return count;
}

/**
 * Finds, from a road tile, the nearest working storage for which `wanted(slot)` holds.
 * Fills `found`; `found.flooded` says that some storage would do but water stands in the way.
 *
 * The search starts from the one road tile of the asker and ends at the one road tile of
 * each storage. When that finds nothing it is made once more with every road tile the
 * storages touch and, for a load that has not left yet, every one the building `owner`
 * touches: a building between two streets that do not meet serves both of them.
 */
function nearestStorage(ctx: SimContext, from: number, owner: number, wanted: (slot: number, kind: BuildingKindDef) => boolean): number {
  const state = ctx.state;
  const derived = ctx.derived;
  const b = state.buildings;
  const limit = ctx.content.walkers.cartSearchLimit;
  const count = listStorages(ctx, wanted, false);
  found.slot = -1;
  found.tile = -1;
  found.from = from;
  found.flooded = false;
  if (count === 0 || from < 0) return -1;
  // Each search builds its field afresh: the set of takers changes with every load.
  derived.takerSearches += 1;
  const field = takerField(derived.takers, state.grid, derived.roads.roadVersion, 0, derived.takerSearches, derived.takerTiles, derived.takerIds, count);
  const distance = field.distance[from] as number;
  if (distance >= 0 && distance <= limit) {
    const slot = resolveId(b, field.taker[from] as number);
    if (slot >= 0) {
      found.slot = slot;
      found.tile = accessTileOf(ctx, slot);
      return slot;
    }
  }
  const all = listStorages(ctx, wanted, true);
  if (owner < 0) {
    starts.length = 1;
    starts[0] = from;
  } else {
    doorTilesOf(ctx, owner, starts);
  }
  if (all > count || starts.length > 1) {
    derived.takerSearches += 1;
    const wide = takerField(derived.takers, state.grid, derived.roads.roadVersion, 0, derived.takerSearches, derived.takerTiles, derived.takerIds, all);
    let best = limit + 1;
    for (let k = 0; k < starts.length; k++) {
      const steps = wide.distance[starts[k] as number] as number;
      if (steps < 0 || steps >= best) continue;
      best = steps;
      found.from = starts[k] as number;
    }
    const slot = best > limit ? -1 : resolveId(b, wide.taker[found.from] as number);
    if (slot >= 0) {
      found.slot = slot;
      found.tile = nearestDoor(ctx, slot, found.from);
      return slot;
    }
    found.from = from;
  }
  // None in reach. Say whether water is what stands in the way (FR-ROAD-04).
  for (let i = 0; i < all && !found.flooded; i++) {
    if (routeOnRoads(derived.roads, state.grid, from, derived.takerTiles[i] as number, derived.route, false) === ROUTE_FLOODED) found.flooded = true;
  }
  return -1;
}

/** The road tile of a building with the shortest way by road from `from`; its first one when none leads there. */
export function nearestDoor(ctx: SimContext, slot: number, from: number): number {
  const n = doorTilesOf(ctx, slot, doors);
  if (n <= 1) return n === 0 ? -1 : (doors[0] as number);
  const { roads, route } = ctx.derived;
  let best = -1;
  let tile = doors[0] as number;
  for (let k = 0; k < n; k++) {
    if (routeOnRoads(roads, ctx.state.grid, from, doors[k] as number, route, false) !== ROUTE_FOUND) continue;
    if (best >= 0 && route.cost >= best) continue;
    best = route.cost;
    tile = doors[k] as number;
  }
  return tile;
}

/**
 * The road tile at which a walker standing on `from` comes home to its building: the
 * building's own one, or, when no road leads there from here, another one it touches.
 */
export function homeDoor(ctx: SimContext, slot: number, from: number): number {
  const home = accessTileOf(ctx, slot);
  if (home < 0 || from < 0) return home;
  const { roads, route } = ctx.derived;
  return routeOnRoads(roads, ctx.state.grid, from, home, route, false) === ROUTE_NONE ? nearestDoor(ctx, slot, from) : home;
}

/**
 * The nearest working storage that accepts a good and has room, from a road tile; -1 when
 * none. `owner` is the building the load still lies in, or -1 for a load that is under way.
 */
export function findTaker(ctx: SimContext, from: number, good: number, owner = -1): number {
  const category = ctx.content.goods[good]?.category;
  return nearestStorage(ctx, from, owner, (slot, kind) => kind.storage !== null && accepts(kind.storage.accepts, category) && storageRoom(ctx, slot) > 0);
}

/** The good of the given categories a building holds most of (ties to the lower index), or -1. */
export function bestGoodHeld(ctx: SimContext, slot: number, categories: readonly GoodCategory[]): number {
  const goods = ctx.content.goods;
  const stock = ctx.state.stock;
  const row = slot * stock.width;
  let best = -1;
  let most = 0;
  for (let g = 0; g < goods.length; g++) {
    const held = stock.data[row + g] as number;
    if (held > most && accepts(categories, goods[g]?.category)) {
      most = held;
      best = g;
    }
  }
  return best;
}

/** The nearest working storage that holds something of the given categories; -1 when none. `owner`: a stall whose buyer has not left yet, or -1. */
export function findSource(ctx: SimContext, from: number, categories: readonly GoodCategory[], owner = -1): number {
  return nearestStorage(ctx, from, owner, (slot) => bestGoodHeld(ctx, slot, categories) >= 0);
}

/** True when the last search failed because water stands on the only way. */
export function lastSearchFlooded(): boolean {
  return found.flooded;
}

/** The road tile of the building the last search found. */
export function lastSearchTile(): number {
  return found.tile;
}

/** The load planned by the last `planLoad`. */
const plan = { good: -1, taker: -1, tile: -1, from: -1 };

/**
 * Plans the next load of a building's goods from a road tile: the first good it holds and
 * the nearest taker for it. Returns false when the building holds nothing or nobody takes
 * it; the building then reports why and nothing changes.
 */
function planLoad(ctx: SimContext, owner: number, from: number, atHome: boolean): boolean {
  const state = ctx.state;
  const good = firstGoodHeld(state, owner);
  if (good < 0) return false;
  const taker = findTaker(ctx, from, good, atHome ? -1 : owner);
  if (taker < 0) {
    state.buildings.report[owner] = found.flooded ? REPORT_ROUTE_FLOODED : REPORT_CART_NOWHERE;
    return false;
  }
  plan.good = good;
  plan.taker = taker;
  plan.tile = found.tile;
  plan.from = found.from;
  return true;
}

/** Hands the planned load to a carter standing at the building and sends it off. */
function takeLoad(ctx: SimContext, walker: number, owner: number): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const b = state.buildings;
  const stock = state.stock;
  const cell = owner * stock.width + plan.good;
  const carry = ctx.content.walkers.kinds[walkers.kind[walker] as number]?.carry ?? 0;
  const held = stock.data[cell] as number;
  const load = held < carry ? held : carry;
  stock.data[cell] = held - load;
  walkers.goodPlusOne[walker] = plan.good + 1;
  walkers.amount[walker] = load;
  walkers.targetPlusOne[walker] = idOfSlot(b, plan.taker) + 1;
  walkers.state[walker] = WALKER_CART;
  b.report[owner] = REPORT_NONE;
  sendOnRoute(ctx, walker, plan.tile, MODE_ROAD);
}

/**
 * Gives a carter standing at its building the next load and sends it to the nearest taker.
 * Returns false, leaving everything as it was, when the building holds nothing or nobody
 * takes it.
 */
export function loadCarter(ctx: SimContext, walker: number, owner: number): boolean {
  // A carter that comes home to a plot under water takes no further load (FR-FARM-02).
  if (kindOf(ctx.content, ctx.state.buildings, owner).plot !== null && footprintUnderWater(ctx.state, owner)) return false;
  if (!planLoad(ctx, owner, ctx.state.walkers.fromTile[walker] as number, true)) return false;
  takeLoad(ctx, walker, owner);
  return true;
}

function sendCarters(ctx: SimContext, slot: number, kind: BuildingKindDef): void {
  const plot = kind.plot;
  if (plot === null) return;
  const state = ctx.state;
  const b = state.buildings;
  // Whatever lies on a plot is carted, in the harvest season and after it.
  if (wideRowSum(state.stock, slot) === 0 || !footprintUnderWater(state, slot)) {
    if (b.report[slot] === REPORT_PLOT_UNDER_WATER) b.report[slot] = REPORT_NONE;
    if (wideRowSum(state.stock, slot) === 0) return;
  } else {
    // The water is back: the crop waits on the plot and nothing is lost.
    b.report[slot] = REPORT_PLOT_UNDER_WATER;
    return;
  }
  const tile = accessTileOf(ctx, slot);
  if (tile < 0) return;
  // The field hands cart their own harvest: one carter per `tilesPerCarter` tiles, never more than the hands at work.
  let allowed = plotCarterLimit(plot, b.w[slot] as number, b.h[slot] as number);
  const hands = staffOf(ctx, slot);
  if (hands < allowed) allowed = hands;
  if (allowed === 0 && (b.walkersOut[slot] as number) === 0) {
    // No hands to send. When no store would take the crop anyway the plot says that; when
    // one would, an older word about the stores is withdrawn and "no workers" is the answer.
    if (planLoad(ctx, slot, tile, false)) b.report[slot] = REPORT_NONE;
    return;
  }
  while ((b.walkersOut[slot] as number) < allowed) {
    // Nobody takes the harvest now: no carter leaves and the goods stay on the plot.
    if (!planLoad(ctx, slot, tile, false)) return;
    const walker = spawnWalker(ctx, plot.carterWalker, idOfSlot(b, slot), plan.from, 0);
    if (walker < 0) return;
    b.walkersOut[slot] = (b.walkersOut[slot] as number) + 1;
    takeLoad(ctx, walker, slot);
  }
}

function sendBuyer(ctx: SimContext, slot: number, kind: BuildingKindDef): void {
  const vendor = kind.vendor;
  if (vendor === null) return;
  const state = ctx.state;
  const b = state.buildings;
  if ((b.walkersOut[slot] as number) > 0 || !isWorking(ctx, slot)) return;
  const carry = ctx.content.walkers.kinds[vendor.buyerWalker]?.carry ?? 0;
  const room = vendor.stockRoom - wideRowSum(state.stock, slot);
  // A buyer goes when a whole load fits, so that it does not walk for a handful.
  if (room < carry || carry <= 0) return;
  const tile = accessTileOf(ctx, slot);
  if (tile < 0) return;
  const source = findSource(ctx, tile, vendor.sells, slot);
  if (source < 0) {
    b.report[slot] = found.flooded ? REPORT_ROUTE_FLOODED : REPORT_STORE_NOTHING;
    return;
  }
  const target = found.tile;
  const walker = spawnWalker(ctx, vendor.buyerWalker, idOfSlot(b, slot), found.from, 0);
  if (walker < 0) return;
  b.walkersOut[slot] = (b.walkersOut[slot] as number) + 1;
  b.report[slot] = REPORT_NONE;
  state.walkers.state[walker] = WALKER_BUY;
  state.walkers.targetPlusOne[walker] = idOfSlot(b, source) + 1;
  sendOnRoute(ctx, walker, target, MODE_ROAD);
}

function sendCartage(ctx: SimContext, phase: number, period: number): void {
  const b = ctx.state.buildings;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1) continue;
    const kind = kindOf(ctx.content, b, i);
    if (kind.plot !== null) sendCarters(ctx, i, kind);
    else if (kind.vendor !== null) sendBuyer(ctx, i, kind);
  }
}

export const cartageSendSystem: SystemDef<SimContext> = { id: "cartage.send", cadence: "daily", staggered: true, run: sendCartage };
