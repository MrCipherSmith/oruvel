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
// WHAT IS MADE (PRD FR-PROD-03, 04; decision D_m2_chains). A producer sends its carter when its
// output room is filled to `sendAtPercent`: to the nearest workshop that ASKS for the good, and
// only when none does to a store that takes it. A workshop asks for an input while what lies in
// its input room and what is on the way to it come to `askAtPercent` of that room or less; the
// load is no larger than the room that is left. The carters of a goods yard bring workshops
// what they ask for as well, the nearest one first; with nobody asking they carry what lies
// there against the steward's rule (policy.ts) to other stores. A yard keeps room for the loads
// its own carters have on the road, so one that comes back with its load always finds a place.
// A workshop that is gone, switched off or full when the carter arrives is a lost goal like a
// store: on to the next taker, else home.
//
// A COURT sells more than one kind of goods. Its stock room is shared evenly among them, so
// that grain never leaves baskets without a place, nor pots that no house uses yet (`quotaOf`),
// and its buyer goes for the good the court has least of that any store in reach can give.
//
// A SITE (systems/works/site.ts) asks for the materials of its running stage as a workshop does, for all that is missing, while it is
// not paused; it needs no hands to take them. Blocks are left out: a crew fetches them with its sledge. Two things help it along
// (D_stair_gets_its_bricks). A workshop that makes what the running stage still lacks is served before the others: else the weavers,
// who are never full, take every reed on its way to the brickyard. And a site is the one taker no `cartSearchLimit` holds for:
// it stands where the bank allows, not where the yards are.
//
// AN OFFERING (systems/keepers/offering.ts). All year round the working stores bring the shrines what they ask
// for: behind the workshops, and only what would be left if every stall and court with a bare
// shelf had fetched its next load (`spareInStores`), so that a house never waits for what went to a shrine. Not the whole
// shelf: after the harvest all of them are bare at once, and the few lentils of a year would be gone. A yard sends
// its own carters; a store that keeps none, the granary, sends one of its hands for this alone. What was just made goes to a
// store first. A shrine takes a load without hands of its own. In a town without Keepers none of this is asked.
//
// "cartage.send" looks at every plot that holds goods, every stall, producer and goods yard
// once a day, staggered by building slot.
import type { BuildingKindDef, RecipeDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { idOfSlot, resolveId } from "../../entities/stores";
import { wideRowSum } from "../../entities/tables";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { routeOnRoads } from "../../routing/roadroute";
import { MODE_ROAD, ROUTE_FLOODED, ROUTE_FOUND, ROUTE_NONE } from "../../routing/route";
import { takerField } from "../../routing/takers";
import { spawnWalker } from "../city/entities";
import {
  POLICY_REFUSE, REPORT_CART_NOWHERE, REPORT_NONE, REPORT_PLOT_UNDER_WATER, REPORT_ROUTE_FLOODED, REPORT_STORE_HELD, REPORT_STORE_NOTHING,
  acceptsCategory, accessTileOf, doorTilesOf, firstGoodHeld, footprintUnderWater, hasRoadAccess, isWorking, kindOf, plotCarterLimit, policyOf, restsForSeason, roomFor, staffOf, storageRoom,
  inSeason,
  outboundOf,
} from "../city/rules";
import { isUsedBy } from "../housing/housing";
import { offeringAsked } from "../keepers/offering";
import { keeperOf } from "../keepers/tended";
import { recipeOf, unitsHeld } from "./production";
import { leavesIt } from "../works/leave";
import { foodIn, forSale, freeFood, holdsAllBack } from "../works/reserve";
import { siteRoom, stageOf } from "../works/site";
import { hasSpread, siltRoom, spreadOf } from "../works/spread";
import { COL_PAUSED, rowOf } from "../works/works-state";
import { WALKER_BUY, WALKER_CART, WALKER_HAUL, sendOnRoute } from "../walkers/tasks";

export { storageRoom };

const accepts = acceptsCategory;

/** Outcome of the last search: the building found, its road tile, and the road tile to start from. */
const found = { slot: -1, tile: -1, from: -1, flooded: false };

/** Scratch lists of `doorTilesOf`. */
const doors: number[] = [];
const starts: number[] = [];

/** Fills the taker lists with the road tiles of the buildings that will do and are `open`: the first of each, or every one. */
function listTakers(ctx: SimContext, wanted: (slot: number, kind: BuildingKindDef) => boolean, everyDoor: boolean, open: typeof isWorking): number {
  const derived = ctx.derived;
  const b = ctx.state.buildings;
  let count = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    const kind = kindOf(ctx.content, b, i);
    if (!wanted(i, kind) || !open(ctx, i)) continue;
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
 * Finds, from a road tile, the nearest working building for which `wanted(slot)` holds.
 * Fills `found`; `found.flooded` says that some building would do but water stands in the way.
 *
 * The search starts from the one road tile of the asker and ends at the one road tile of
 * each building. When that finds nothing it is made once more with every road tile those
 * buildings touch and, for a load that has not left yet, every one the building `owner`
 * touches: a building between two streets that do not meet serves both of them.
 *
 * `open`: when a building will do at all; a shrine takes its offering without a hand. `limit`: the most road tiles to it.
 */
export function nearestBuilding(ctx: SimContext, from: number, owner: number, wanted: (slot: number, kind: BuildingKindDef) => boolean, open = isWorking, limit = ctx.content.walkers.cartSearchLimit): number {
  const state = ctx.state;
  const derived = ctx.derived;
  const b = state.buildings;
  const count = listTakers(ctx, wanted, false, open);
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
  const all = listTakers(ctx, wanted, true, open);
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

/** Units of a good a workshop can still lay into its input room; 0 for a good its recipe does not use. */
export function workshopRoom(ctx: SimContext, slot: number, good: number): number {
  const { producer, monument, plot } = kindOf(ctx.content, ctx.state.buildings, slot);
  if (monument !== null) return siteRoom(ctx, slot, good);
  if (plot !== null) return siltRoom(ctx, slot, good);
  if (producer === null) return 0;
  const inputs = recipeOf(ctx, slot, producer).inputs;
  for (let i = 0; i < inputs.length; i++) {
    if ((inputs[i] as RecipeDef["output"]).good !== good) continue;
    const room = producer.inputRoom - unitsHeld(ctx, slot, good);
    return room > 0 ? room : 0;
  }
  return 0;
}

/** Units of a good that carters are bringing to a building. */
export function underWayTo(ctx: SimContext, slot: number, good: number): number {
  const { buildings, walkers } = ctx.state;
  const target = idOfSlot(buildings, slot) + 1;
  let units = 0;
  for (let w = 0; w < walkers.highWater; w++) {
    if (walkers.alive[w] !== 1 || walkers.targetPlusOne[w] !== target) continue;
    if ((walkers.state[w] === WALKER_CART || walkers.state[w] === WALKER_HAUL) && walkers.goodPlusOne[w] === good + 1) units += walkers.amount[w] as number;
  }
  return units;
}

/** Units of a good a workshop asks for now (FR-PROD-04); 0 while enough lies there or is on the way. */
export function unitsAsked(ctx: SimContext, slot: number, good: number): number {
  const town = ctx.content.town;
  const { producer, monument, plot } = kindOf(ctx.content, ctx.state.buildings, slot);
  if (town === null || (producer === null && monument === null && plot === null)) return 0;
  // Blocks come on the sledge of a crew and on no cart (FR-MONU-03).
  if (monument !== null && (ctx.content.goods[good]?.category === "block" || rowOf(ctx.state.works, slot, COL_PAUSED) === 1)) return 0;
  const room = workshopRoom(ctx, slot, good);
  if (room === 0) return 0;
  // Out of its season it takes in nothing, and it never takes the last of a food (systems/works/leave.ts).
  if (producer !== null && (!inSeason(ctx, producer) || leavesIt(ctx, slot, good))) return 0;
  const left = room - underWayTo(ctx, slot, good);
  if (producer === null) return left > 0 ? left : 0;
  // What is there and on the way, against the share of the room at which it asks.
  return (producer.inputRoom - left) * 100 <= producer.inputRoom * town.askAtPercent && left > 0 ? left : 0;
}

/** More road tiles than any way on the map has: the reach of the loads for a site (D_stair_gets_its_bricks). */
export function anyWay(ctx: SimContext): number {
  return ctx.state.grid.width * ctx.state.grid.height;
}

/** Goods the running stages of the town's open sites still lack: what the makers of these work for goes before all else. Empty without great works. */
const lacking: number[] = [];

function listLacking(ctx: SimContext): void {
  lacking.length = 0;
  if (ctx.content.works === null || ctx.state.works.on === 0) return;
  const b = ctx.state.buildings;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || kindOf(ctx.content, b, i).monument === null || rowOf(ctx.state.works, i, COL_PAUSED) === 1) continue;
    const materials = stageOf(ctx, i)?.materials ?? [];
    for (let k = 0; k < materials.length; k++) {
      const { good } = materials[k] as { readonly good: number };
      if (siteRoom(ctx, i, good) > 0) lacking.push(good);
    }
  }
}

/**
 * The nearest workshop that asks for something. While a site lacks a good, the workshops that make it come first, and then the site
 * itself, however long the road to it is. Fields that take silt come before all of them or behind them, as the town chose (systems/works/spread.ts).
 */
function nearestAsking(ctx: SimContext, from: number, owner: number, asks: (slot: number) => boolean): number {
  let wet = false;
  const fields = hasSpread(ctx);
  if (fields && ctx.state.works.fieldsFirst === 1) {
    const field = nearestBuilding(ctx, from, owner, (slot, kind) => kind.plot !== null && asks(slot));
    if (field >= 0) return field;
    wet = found.flooded;
  }
  listLacking(ctx);
  if (lacking.length > 0) {
    const maker = nearestBuilding(ctx, from, owner, (slot, kind) => kind.producer !== null && lacking.includes(recipeOf(ctx, slot, kind.producer).output.good) && asks(slot));
    if (maker >= 0) return maker;
    wet ||= found.flooded;
    const site = nearestBuilding(ctx, from, owner, (slot, kind) => kind.monument !== null && asks(slot), isWorking, anyWay(ctx));
    if (site >= 0) return site;
    wet ||= found.flooded;
  }
  if (fields) {
    const workshop = nearestBuilding(ctx, from, owner, (slot, kind) => kind.plot === null && asks(slot));
    if (workshop >= 0) return workshop;
    wet ||= found.flooded;
  }
  const near = nearestBuilding(ctx, from, owner, asks);
  if (near < 0 && wet) found.flooded = true;
  return near;
}

/**
 * The nearest working building that takes a good, from a road tile: a workshop that asks for
 * it, else a store that accepts it and has room; -1 when none. `owner` is the building the
 * load still lies in, or -1 for a load that is under way.
 */
export function findTaker(ctx: SimContext, from: number, good: number, owner = -1): number {
  let wet = false;
  if (ctx.content.town !== null) {
    const workshop = nearestAsking(ctx, from, owner, (slot) => unitsAsked(ctx, slot, good) > 0);
    if (workshop >= 0) return workshop;
    wet = found.flooded;
  }
  const store = nearestBuilding(ctx, from, owner, (slot) => roomFor(ctx, slot, good) > 0);
  if (store < 0 && wet) found.flooded = true;
  return store;
}

/** True when some household lives in a house whose tier, or the next one, uses a good. */
function isWanted(ctx: SimContext, good: number): boolean {
  const b = ctx.state.buildings;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] === 1 && b.residents[i] !== 0 && b.ruin[i] !== RUIN_RUBBLE && isUsedBy(ctx, i, good)) return true;
  }
  return false;
}

/**
 * The most units of a good a shop keeps. A stall: its whole stock room. A court: the room is
 * shared evenly among the categories it sells, and the household goods' part evenly again
 * among the goods the town's houses use, so that a good nobody buys can never fill the shelf
 * of one that is missed; 0 for a good it does not sell, is told to refuse, or nobody uses.
 */
function quotaOf(ctx: SimContext, shop: number, good: number): number {
  const vendor = kindOf(ctx.content, ctx.state.buildings, shop).vendor;
  const goods = ctx.content.goods;
  const category = goods[good]?.category;
  if (vendor === null || !accepts(vendor.sells, category) || policyOf(ctx.state, shop, good) === POLICY_REFUSE) return 0;
  if (vendor.sells.length === 1) return vendor.stockRoom;
  const share = (vendor.stockRoom / vendor.sells.length) | 0;
  if (category === "food") return share;
  if (!isWanted(ctx, good)) return 0;
  let kinds = 0;
  for (let g = 0; g < goods.length; g++) {
    if (goods[g]?.category === category && policyOf(ctx.state, shop, g) !== POLICY_REFUSE && isWanted(ctx, g)) kinds++;
  }
  return (share / kinds) | 0;
}

/** Units of a good a shop has room for now. */
export function shopRoom(ctx: SimContext, shop: number, good: number): number {
  const vendor = kindOf(ctx.content, ctx.state.buildings, shop).vendor;
  const quota = quotaOf(ctx, shop, good);
  if (vendor === null || quota === 0) return 0;
  const stock = ctx.state.stock;
  let room = vendor.stockRoom - wideRowSum(stock, shop);
  if (vendor.sells.length > 1) {
    // Food fills its part together, whatever its kinds; a household good has a part of its own.
    let left = quota;
    if (ctx.content.goods[good]?.category !== "food") left -= unitsHeld(ctx, shop, good);
    else for (let g = 0; g < stock.width; g++) if (ctx.content.goods[g]?.category === "food") left -= unitsHeld(ctx, shop, g);
    if (left < room) room = left;
  }
  return room > 0 ? room : 0;
}

/** Units of a good a shop's buyer fetches at once: its load, or all the shop keeps of it if that is less. */
function loadOf(ctx: SimContext, shop: number, good: number): number {
  const quota = quotaOf(ctx, shop, good);
  const carry = ctx.content.walkers.kinds[kindOf(ctx.content, ctx.state.buildings, shop).vendor?.buyerWalker ?? -1]?.carry ?? 0;
  return carry < quota ? carry : quota;
}

/** True when a buyer may set out for a good: a whole load of it fits, or all the shop keeps of it. */
function worthTheWay(ctx: SimContext, shop: number, good: number): boolean {
  return quotaOf(ctx, shop, good) > 0 && shopRoom(ctx, shop, good) >= loadOf(ctx, shop, good);
}

/**
 * True when a shop has a bare shelf that a buyer should fill: a stall whenever a load fits, a
 * court when it holds nothing at all of a part it sells. Then an empty store is worth a word.
 */
export function hasBareShelf(ctx: SimContext, shop: number): boolean {
  const vendor = kindOf(ctx.content, ctx.state.buildings, shop).vendor;
  if (vendor === null) return false;
  if (vendor.sells.length === 1) return true;
  const goods = ctx.content.goods;
  for (let k = 0; k < vendor.sells.length; k++) {
    let held = false;
    let sold = false;
    for (let g = 0; g < goods.length; g++) {
      if (goods[g]?.category !== vendor.sells[k]) continue;
      if (unitsHeld(ctx, shop, g) > 0) held = true;
      if (quotaOf(ctx, shop, g) > 0) sold = true;
    }
    if (sold && !held) return true;
  }
  return false;
}

/**
 * The good the buyer of a shop takes from a store, or -1: for a stall the one the store holds
 * most of, for a court the one the court has least of (ties to the lower index). `setOut`:
 * the buyer is still at home and asks for the room of a whole load.
 */
export function goodToBuy(ctx: SimContext, shop: number, store: number, setOut: boolean): number {
  const vendor = kindOf(ctx.content, ctx.state.buildings, shop).vendor;
  if (vendor === null || kindOf(ctx.content, ctx.state.buildings, store).storage === null) return -1;
  const several = vendor.sells.length > 1;
  const goods = ctx.content.goods;
  let best = -1;
  let rank = 0;
  for (let g = 0; g < goods.length; g++) {
    const held = forSale(ctx, store, g);
    if (held === 0 || !accepts(vendor.sells, goods[g]?.category) || policyOf(ctx.state, shop, g) === POLICY_REFUSE) continue;
    if (several && !(setOut ? worthTheWay(ctx, shop, g) : shopRoom(ctx, shop, g) > 0)) continue;
    const here = several ? -unitsHeld(ctx, shop, g) : held;
    if (best >= 0 && here <= rank) continue;
    best = g;
    rank = here;
  }
  return best;
}

/**
 * The nearest working storage a shop's buyer can fetch from; -1 when none. `owner`: the shop
 * while its buyer has not left yet, or -1. For a court the good it has least of comes first,
 * wherever it lies within reach, then the next.
 */
export function findSource(ctx: SimContext, from: number, shop: number, owner = -1): number {
  const vendor = kindOf(ctx.content, ctx.state.buildings, shop).vendor;
  if (vendor === null) return -1;
  const setOut = owner >= 0;
  if (vendor.sells.length === 1) return nearestBuilding(ctx, from, owner, (slot) => goodToBuy(ctx, shop, slot, setOut) >= 0);
  const b = ctx.state.buildings;
  const goods = ctx.content.goods;
  tried.length = goods.length;
  tried.fill(false);
  let wet = false;
  for (;;) {
    let good = -1;
    for (let g = 0; g < goods.length; g++) {
      if (tried[g] === true || (good >= 0 && unitsHeld(ctx, shop, g) >= unitsHeld(ctx, shop, good))) continue;
      if (!accepts(vendor.sells, goods[g]?.category)) continue;
      let held = false;
      for (let i = 0; i < b.highWater && !held; i++) held = b.alive[i] === 1 && forSale(ctx, i, g) > 0 && kindOf(ctx.content, b, i).storage !== null;
      if (held && (setOut ? worthTheWay(ctx, shop, g) : shopRoom(ctx, shop, g) > 0)) good = g;
      else tried[g] = true;
    }
    if (good < 0) break;
    tried[good] = true;
    const store = nearestBuilding(ctx, from, owner, (slot, kind) => kind.storage !== null && forSale(ctx, slot, good) > 0);
    if (store >= 0) return store;
    if (found.flooded) wet = true;
  }
  found.slot = -1;
  found.tile = -1;
  found.flooded = wet;
  return -1;
}

/** What a shop reports whose buyer found nothing from a road tile: that a store within reach holds its food back, or that the stores are empty. */
export function nothingToBuy(ctx: SimContext, shop: number, from: number): number {
  const vendor = kindOf(ctx.content, ctx.state.buildings, shop).vendor;
  const wants = vendor !== null && accepts(vendor.sells, "food") && foodIn(ctx, shop) === 0;
  return wants && nearestBuilding(ctx, from, -1, (slot) => holdsAllBack(ctx, slot)) >= 0 ? REPORT_STORE_HELD : REPORT_STORE_NOTHING;
}

/** Scratch of `findSource`: goods already looked for. */
const tried: boolean[] = [];

/** True when the last search failed because water stands on the only way. */
export function lastSearchFlooded(): boolean {
  return found.flooded;
}

/** The road tile of the building the last search found. */
export function lastSearchTile(): number {
  return found.tile;
}

/** The load planned by the last `planLoad`; `units` is the most it may be. */
const plan = { good: -1, units: 0, taker: -1, tile: -1, from: -1 };

function setPlan(good: number, units: number, taker: number): true {
  plan.good = good;
  plan.units = units;
  plan.taker = taker;
  plan.tile = found.tile;
  plan.from = found.from;
  return true;
}

/** Units of a good, or of any food together, the working stores would have left if the workshops had what they ask for and every shop with a shelf bare enough the next load for it. */
export function spareInStores(ctx: SimContext, good: number): number {
  const { content } = ctx;
  const { buildings: b } = ctx.state;
  const category = content.goods[good]?.category;
  let spare = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    const { storage, producer, vendor } = kindOf(content, b, i);
    if ((storage === null && producer === null && vendor === null) || !isWorking(ctx, i)) continue;
    if (producer !== null) spare -= unitsAsked(ctx, i, good);
    else if (vendor !== null) spare -= accepts(vendor.sells, category) && worthTheWay(ctx, i, good) ? loadOf(ctx, i, good) : 0;
    else spare += category === "food" ? freeFood(ctx, i) : unitsHeld(ctx, i, good);
  }
  return spare;
}

/** The next load of a store for a shrine (AN OFFERING), in the order in which the Keepers arrived. */
function planOffering(ctx: SimContext, owner: number, from: number, start: number): boolean {
  const { keepers } = ctx.state;
  for (let i = 0; i < keepers.length; i++) {
    const good = keeperOf(ctx, keepers[i] as (typeof keepers)[number]).offering;
    const held = forSale(ctx, owner, good);
    if (held === 0) continue;
    const shrine = nearestBuilding(ctx, from, start, (slot) => offeringAsked(ctx, slot, good) > 0, hasRoadAccess);
    if (shrine < 0) continue;
    const [asked, spare] = [offeringAsked(ctx, shrine, good), spareInStores(ctx, good)];
    const most = asked < spare ? asked : spare;
    if (most > 0) return setPlan(good, held < most ? held : most, shrine);
  }
  return false;
}

/** What a taker may be sent of `units`: a workshop no more than it asks for, a store all of it. */
function forTaker(ctx: SimContext, taker: number, good: number, units: number): number {
  if (kindOf(ctx.content, ctx.state.buildings, taker).storage !== null) return units;
  const asked = unitsAsked(ctx, taker, good);
  return asked < units ? asked : units;
}

/** True when a producer has enough of its output to send a carter (`sendAtPercent`). */
export function readyToSend(ctx: SimContext, slot: number): boolean {
  const town = ctx.content.town;
  const producer = kindOf(ctx.content, ctx.state.buildings, slot).producer;
  if (town === null || producer === null) return false;
  const held = unitsHeld(ctx, slot, recipeOf(ctx, slot, producer).output.good);
  // A year's fruit is brought away to the last basket: the next comes only in a year.
  if (producer.grove !== null) return held > 0;
  // What is left when its season is over goes as well.
  if (held > 0 && restsForSeason(ctx, slot, producer)) return true;
  return held > 0 && held * 100 >= producer.outputRoom * town.sendAtPercent;
}

/** The next load of a producer: its output, once enough of it lies there. */
function planOutput(ctx: SimContext, owner: number, from: number, atHome: boolean): boolean {
  const producer = kindOf(ctx.content, ctx.state.buildings, owner).producer;
  if (producer === null || !readyToSend(ctx, owner)) return false;
  const good = recipeOf(ctx, owner, producer).output.good;
  const taker = findTaker(ctx, from, good, atHome ? -1 : owner);
  return taker >= 0 && setPlan(good, forTaker(ctx, taker, good, unitsHeld(ctx, owner, good)), taker);
}

/** The next load of a store: what the nearest workshop asks for, else an offering, else what it is told to send away. One that keeps no carters sends offerings only. */
function planDelivery(ctx: SimContext, owner: number, from: number, atHome: boolean): boolean {
  const goods = ctx.content.goods.length;
  const start = atHome ? -1 : owner;
  if (kindOf(ctx.content, ctx.state.buildings, owner).storage?.carters === 0) return planOffering(ctx, owner, from, start);
  /** The first good a workshop asks for that the yard holds, or -1. */
  const askedOf = (slot: number): number => {
    const { producer, monument } = kindOf(ctx.content, ctx.state.buildings, slot);
    const spread = spreadOf(ctx, slot);
    if (spread !== null) return unitsHeld(ctx, owner, spread.good) > 0 && unitsAsked(ctx, slot, spread.good) > 0 ? spread.good : -1;
    const inputs = producer !== null ? recipeOf(ctx, slot, producer).inputs : monument !== null ? (stageOf(ctx, slot)?.materials ?? []) : [];
    for (let i = 0; i < inputs.length; i++) {
      const good = (inputs[i] as RecipeDef["output"]).good;
      if (unitsHeld(ctx, owner, good) > 0 && unitsAsked(ctx, slot, good) > 0) return good;
    }
    return -1;
  };
  const workshop = nearestAsking(ctx, from, start, (slot) => askedOf(slot) >= 0);
  if (workshop >= 0) {
    const good = askedOf(workshop);
    return setPlan(good, forTaker(ctx, workshop, good, unitsHeld(ctx, owner, good)), workshop);
  }
  if (planOffering(ctx, owner, from, start)) return true;
  for (let good = 0; good < goods; good++) {
    const surplus = outboundOf(ctx, owner, good);
    if (surplus === 0) continue;
    const store = nearestBuilding(ctx, from, start, (slot) => slot !== owner && roomFor(ctx, slot, good) > 0);
    if (store >= 0) return setPlan(good, surplus, store);
  }
  return false;
}

/**
 * Plans the next load of a building's goods from a road tile: for a plot the first good it
 * holds and the nearest taker for it, for a producer and a yard as above. Returns false when
 * there is nothing to send or nobody takes it, and nothing changes; a plot then reports why
 * (for the others the answer is worked out when it is asked for: supply.ts).
 */
function planLoad(ctx: SimContext, owner: number, from: number, atHome: boolean): boolean {
  const state = ctx.state;
  const kind = kindOf(ctx.content, state.buildings, owner);
  if (kind.producer !== null) return planOutput(ctx, owner, from, atHome);
  if (kind.storage !== null) return planDelivery(ctx, owner, from, atHome);
  const good = firstGoodHeld(state, owner);
  if (good < 0) return false;
  const taker = findTaker(ctx, from, good, atHome ? -1 : owner);
  if (taker < 0) {
    state.buildings.report[owner] = found.flooded ? REPORT_ROUTE_FLOODED : REPORT_CART_NOWHERE;
    return false;
  }
  return setPlan(good, unitsHeld(ctx, owner, good), taker);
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
  const most = held < plan.units ? held : plan.units;
  const load = most < carry ? most : carry;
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
  const kind = kindOf(ctx.content, ctx.state.buildings, owner);
  // A carter that comes home to a plot under water takes no further load (FR-FARM-02).
  if (kind.plot !== null && footprintUnderWater(ctx.state, owner)) return false;
  // Nor does one whose workshop or yard was switched off or lost its hands meanwhile.
  if (kind.plot === null && !isWorking(ctx, owner)) return false;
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
  if (carry <= 0) return;
  // A buyer goes when a whole load fits, so that it does not walk for a handful; a court asks that of each good (`worthTheWay`).
  if (vendor.sells.length === 1 && vendor.stockRoom - wideRowSum(state.stock, slot) < carry) return;
  const tile = accessTileOf(ctx, slot);
  if (tile < 0) return;
  const source = findSource(ctx, tile, slot, slot);
  if (source < 0) {
    b.report[slot] = found.flooded ? REPORT_ROUTE_FLOODED : hasBareShelf(ctx, slot) ? nothingToBuy(ctx, slot, tile) : REPORT_NONE;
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

/** The carters of a producer or a goods yard: as many as its kind keeps, while it works and has a load for them. */
function sendOwnCarters(ctx: SimContext, slot: number, carters: number, walkerKind: number): void {
  if (ctx.content.town === null || carters === 0 || !isWorking(ctx, slot)) return;
  const b = ctx.state.buildings;
  const tile = accessTileOf(ctx, slot);
  if (tile < 0) return;
  while ((b.walkersOut[slot] as number) < carters) {
    if (!planLoad(ctx, slot, tile, false)) return;
    const walker = spawnWalker(ctx, walkerKind, idOfSlot(b, slot), plan.from, 0);
    if (walker < 0) return;
    b.walkersOut[slot] = (b.walkersOut[slot] as number) + 1;
    takeLoad(ctx, walker, slot);
  }
}

function sendCartage(ctx: SimContext, phase: number, period: number): void {
  const b = ctx.state.buildings;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1) continue;
    const kind = kindOf(ctx.content, b, i);
    if (kind.plot !== null) sendCarters(ctx, i, kind);
    else if (kind.vendor !== null) sendBuyer(ctx, i, kind);
    else if (kind.producer !== null) sendOwnCarters(ctx, i, kind.producer.carters, kind.producer.carterWalker);
    else if (kind.storage !== null) {
      if (kind.storage.carters > 0) sendOwnCarters(ctx, i, kind.storage.carters, kind.storage.carterWalker);
      else if (ctx.state.keepers.length > 0) sendOwnCarters(ctx, i, 1, ctx.content.keepers?.offering.carter ?? -1);
    }
  }
}

export const cartageSendSystem: SystemDef<SimContext> = { id: "cartage.send", cadence: "daily", staggered: true, run: sendCartage };
