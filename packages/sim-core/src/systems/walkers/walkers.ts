// Walkers (PRD 7.2 and 7.5; FR-WALK-01 to 04, 07; architecture.md, "Walkers").
//
// PATROL WALKERS. "patrol.send" (daily, staggered by building slot): a building whose kind
// has a `patrol` entry counts its timer down by one each day. At zero, if its walker is not
// out, it has road access and it has the hands to work, it sends one walker from its road
// tile with the kind's step budget, and sets the timer to the kind's interval in days
// divided by its staffing (half the hands, twice the days; FR-LABR-04). A stall's vendor
// only leaves when the stall has something to hand out.
//
// SEVERAL AT ONCE. A kind with `patrolWalkers` above 1 (a trading court: two vendors, FR-WALK-08)
// sends the next one that many times as often, while a place on the streets is free, so its
// rounds overlap instead of leaving side by side. Its vendors share one memory of where they
// walked: the second keeps off the streets the first has just done (`walkedLately`).
//
// A patrol walker needs `walkers.ticksPerTile` ticks per tile. On each tile it serves the
// houses around it (below), then picks the next road tile among the four neighbours: never
// the tile it came from unless that is the only way, and among the others by a weighted
// draw from the "walkers" stream in which a tile it has not walked within its last
// `recentMemory` tiles weighs `patrolFreshWeight` and a remembered one weighs 1. When its
// step budget is spent it asks the path queue for the shortest way home and follows it,
// serving on the way; at home it leaves the map. A road tile under water is no road
// (FR-ROAD-04): no walker is sent onto it, none steps onto it, and a patrol walker caught
// on one leaves the map.
//
// SERVING. On every tile a patrol walker stands on, each house within `serviceRadius`
// tiles (diagonals count as one) has its timer for the building's service set to run out
// `durationDays` after this tick, and a vendor fills the house's larder from the stall's
// stock up to `larderMaxMonths` of the house's own eating, in whole units, while its
// round's allowance lasts. The goods go from the stall's stock straight into the larder.
// Household goods (everything that is not food) go before food, and only to a house whose tier
// or whose next tier uses them; one unit lasts a small house longer than the larder's limit, so
// the last unit is given whole (decision D_m2_chains).
//
// TRACES. The tiles of each patrol, out and home, are kept per building for its last
// `traceCount` patrols (state.traces), so the inspector can show why a street is missed. Every
// walker writes into the trace of its own patrol, so that two vendors who are out together leave
// two ways and not one that jumps between them (decision D_breaker_mission_2). Which trace is a
// walker's own is not saved: it is the one that is as long as the way it has walked and ends on
// the tile it came from (`traceOf`).
//
// DESTINATION WALKERS (carters, buyers, families) follow a route from the path queue tile
// by tile. A family's leads over open ground to a road and by road from there
// (routing/familyroute.ts); when the road at the lot fails it, it goes on to the lot itself.
// Before each step the next tile is checked; if it can no longer be walked the walker asks
// for a new way from where it stands. What happens at the goal, and when no
// way exists, depends on the task (systems/walkers/tasks.ts) and is written in `arrive`
// and `routeFailed` below; goods are handed over in every case (FR-STOR-06).
import type { BuildingKindDef, VendorDef } from "@rc/content";
import { buildingWalker, setBuildingWalker } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import {
  listAt, listClear, listDropFront, listInsert, listLength, listPush, listSet, wideRowSum,
} from "../../entities/tables";
import { walkerOwner } from "../../entities/walkers";
import type { Grid } from "../../grid/grid";
import { nextInt, rngStreamIndex } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { MODE_LAND, MODE_ROAD, ROUTE_FLOODED, ROUTE_FOUND } from "../../routing/route";
import { noteRoadUse } from "../build/build";
import { despawnWalker, spawnWalker } from "../city/entities";
import {
  REPORT_CART_NOWHERE, REPORT_NONE, REPORT_ROUTE_FLOODED, REPORT_ROUTE_NONE,
  POLICY_REFUSE, accessTileOf, isWorking, kindOf, policyOf, roomFor, staffOf, workersNeededBy,
} from "../city/rules";
import { forSale } from "../works/reserve";
import { spreadSilt } from "../works/spread";
import { BOOK_CLEARED, BOOK_USED, enter } from "../goods/book";
import { feastReached } from "../keepers/feast";
import { shrineRoom } from "../keepers/offering";
import {
  findSource, findTaker, goodToBuy, homeDoor, lastSearchFlooded, lastSearchTile, loadCarter, nothingToBuy, shopRoom, workshopRoom,
} from "../goods/cartage";
import { isUsedBy, larderPerUnit } from "../housing/housing";
import { moveIn } from "../families/ages";
import { ANNAL_CAME, ANNAL_HARVEST_STORED, tally } from "../mission/annals";
import { wardenPasses } from "../risk/fire";
import { healerPasses } from "../risk/health";
import { menderPasses } from "../risk/wear";
import { crewArrives } from "../works/crews";
import { patrolIntervalWith, roundsOut, sendingInterval } from "./round";
import {
  WALKER_BUY, WALKER_BUY_BACK, WALKER_CART, WALKER_CART_BACK, WALKER_CREW, WALKER_FEAST, WALKER_FETCH, WALKER_HAUL, WALKER_LEAVE, WALKER_MIGRATE, WALKER_PART, WALKER_PATROL,
  WALKER_RETURN, WALKER_SAIL, WALKER_STAND, WALKER_VISIT, WALKER_WORK, onWater, sendOnRoute,
} from "./tasks";

const WALKERS_STREAM = rngStreamIndex("walkers");

/** Scratch lists of candidate tiles and their weights for one walker's choice; never part of state. */
const candidates = new Int32Array(4);
const weights = new Int32Array(4);

function usableRoad(grid: Grid, t: number): boolean {
  return grid.layers.road[t] !== 0 && grid.layers.flood[t] === 0;
}

function modeOf(task: number): number {
  return task === WALKER_MIGRATE || task === WALKER_LEAVE || task === WALKER_VISIT || task === WALKER_PART ? MODE_LAND : MODE_ROAD;
}

// --------------------------------------------------------------------------- serving

/** A vendor's hand-out to one house: whole units of each good the stall sells, up to the larder's limit; household goods first, then food. */
function topUp(ctx: SimContext, walker: number, stall: number, vendorKind: BuildingKindDef, house: number): void {
  const vendor = vendorKind.vendor;
  if (vendor === null) return;
  if (vendor.sells.length > 1) handOut(ctx, walker, stall, vendor, house, false);
  handOut(ctx, walker, stall, vendor, house, true);
}

function handOut(ctx: SimContext, walker: number, stall: number, vendor: VendorDef, house: number, food: boolean): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const residents = state.buildings.residents[house] as number;
  if (residents === 0) return;
  const goods = ctx.content.goods;
  const data = state.stock.data;
  const width = state.stock.width;
  const limit = ctx.content.housing.larderMaxMonths * residents;
  for (let g = 0; g < goods.length; g++) {
    let allowance = walkers.amount[walker] as number;
    if (allowance === 0) return;
    const inStall = data[stall * width + g] as number;
    if (inStall === 0) continue;
    const category = goods[g]?.category;
    if ((category === "food") !== food) continue;
    let sold = false;
    for (let i = 0; i < vendor.sells.length; i++) if (vendor.sells[i] === category) sold = true;
    if (!sold || policyOf(state, stall, g) === POLICY_REFUSE) continue;
    if (!food && !isUsedBy(ctx, house, g)) continue;
    const perUnit = larderPerUnit(ctx.content, g);
    const held = data[house * width + g] as number;
    let units = held >= limit ? 0 : ((limit - held + (food ? 0 : perUnit - 1)) / perUnit) | 0;
    if (units > inStall) units = inStall;
    if (units > allowance) units = allowance;
    if (units <= 0) continue;
    data[stall * width + g] = inStall - units;
    data[house * width + g] = held + units * perUnit;
    enter(ctx, BOOK_USED, g, units);
    allowance -= units;
    walkers.amount[walker] = allowance;
  }
}

/** Serves every house around the tile a patrol walker stands on. */
function serveHouses(ctx: SimContext, walker: number, owner: number, here: number): void {
  const state = ctx.state;
  const content = ctx.content;
  const b = state.buildings;
  const ownerKind = kindOf(content, b, owner);
  const service = ownerKind.service;
  const sells = ownerKind.vendor !== null;
  if (service < 0 && !sells) return;
  const grid = state.grid;
  const occupant = grid.layers.occupant;
  const radius = content.walkers.serviceRadius;
  // A warden also looks after every building it passes, lived in or not (systems/risk).
  if (service >= 0 && service === content.risk.fireService) wardenPasses(ctx, walker, here, radius);
  // So does a mender.
  if (service >= 0 && service === content.townRisk?.wear.service) menderPasses(ctx, here, radius);
  const heals = service >= 0 && content.townRisk !== null && service === content.town?.healService;
  const x = here % grid.width;
  const y = (here / grid.width) | 0;
  const x0 = x - radius < 0 ? 0 : x - radius;
  const y0 = y - radius < 0 ? 0 : y - radius;
  const x1 = x + radius >= grid.width ? grid.width - 1 : x + radius;
  const y1 = y + radius >= grid.height ? grid.height - 1 : y + radius;
  const until = service < 0 ? 0 : state.tick + (content.services[service]?.durationDays ?? 0) * content.calendar.ticksPerDay;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const id = occupant[ty * grid.width + tx] as number;
      if (id === NO_ENTITY) continue;
      const house = resolveId(b, id);
      if (house < 0 || kindOf(content, b, house).role !== "house") continue;
      // Services and goods are for people: a lot nobody lives in takes none (systems/housing), but for
      // the water of a kind that brings it there too, so that a first family can come.
      if (b.residents[house] === 0) {
        if (ownerKind.watersEmptyLots) state.serviceUntil.data[house * state.serviceUntil.width + service] = until;
        continue;
      }
      if (heals) healerPasses(ctx, house);
      if (service >= 0) state.serviceUntil.data[house * state.serviceUntil.width + service] = until;
      // Vendors keep clear of a sick house: it lives on what its larder holds.
      if (sells && b.sickDays[house] === 0) topUp(ctx, walker, owner, ownerKind, house);
    }
  }
}

/** Starts a new patrol in a building's trace list and forgets the oldest beyond `traceCount`. */
function openTrace(ctx: SimContext, owner: number): void {
  const traces = ctx.state.traces;
  // At least the patrols that are out are kept: they are the walkers' memory of where they have been.
  const places = kindOf(ctx.content, ctx.state.buildings, owner).patrolWalkers;
  let keep = ctx.content.walkers.traceCount;
  if (keep < places) keep = places;
  if (keep < 1) keep = 1;
  listPush(traces, owner, -1);
  let patrols = 0;
  const length = listLength(traces, owner);
  for (let i = 0; i < length; i++) if (listAt(traces, owner, i) === -1) patrols++;
  while (patrols > keep) {
    // Drop the oldest patrol: everything before the second marker.
    let cut = 1;
    while (listAt(traces, owner, cut) !== -1) cut++;
    listDropFront(traces, owner, cut);
    patrols--;
  }
}

/**
 * Where the trace of a patrol walker's own way ends in its building's list (the index after its
 * last tile), or -1. `walked` is the tile it stood on last, -1 for one that has only set out. A
 * walker on patrol has as many tiles behind it as steps are gone from its budget; one on its way
 * home has more than the whole budget. Two walkers for whom both hold stand on one tile, and then
 * it does not matter which way is whose. None fits in a town saved before every walker had a
 * trace of its own: the rest of that round is then not written down.
 */
function traceOf(ctx: SimContext, walker: number, owner: number, walked: number): number {
  const { traces, walkers, buildings } = ctx.state;
  const budget = kindOf(ctx.content, buildings, owner).patrol?.stepBudget ?? 0;
  const home = walkers.state[walker] === WALKER_RETURN;
  const steps = budget - (walkers.stepsLeft[walker] as number);
  let end = listLength(traces, owner);
  for (let k = end - 1; k >= 0; k--) {
    if (listAt(traces, owner, k) !== -1) continue;
    const length = end - k - 1;
    if (home ? length > budget : length === steps) {
      if (length === 0 || listAt(traces, owner, end - 1) === walked) return end;
    }
    end = k;
  }
  return -1;
}

/** True when `tile` is among the last `recentMemory` tiles of the trace that ends at `end`. */
function inTail(ctx: SimContext, owner: number, end: number, tile: number): boolean {
  const traces = ctx.state.traces;
  const memory = ctx.content.walkers.recentMemory;
  for (let k = end - 1; k >= 0 && k >= end - memory; k--) {
    const walked = listAt(traces, owner, k);
    if (walked === -1) return false;
    if (walked === tile) return true;
  }
  return false;
}

/**
 * True when a patrol walker stood on `tile` within its last `recentMemory` tiles, back to the
 * start of this patrol. A building with several walkers out has one memory for them all: the
 * last tiles of its newest rounds, as many as it has walkers, count beside the walker's own.
 * `ownEnd` is where the walker's own trace ends (`traceOf`), or -1.
 */
function walkedLately(ctx: SimContext, owner: number, ownEnd: number, tile: number): boolean {
  if (ownEnd >= 0 && inTail(ctx, owner, ownEnd, tile)) return true;
  const traces = ctx.state.traces;
  let others = kindOf(ctx.content, ctx.state.buildings, owner).patrolWalkers;
  if (others < 2) return false;
  let end = listLength(traces, owner);
  for (let k = end - 1; k >= 0 && others > 0; k--) {
    if (listAt(traces, owner, k) !== -1) continue;
    if (end !== ownEnd && inTail(ctx, owner, end, tile)) return true;
    end = k;
    others--;
  }
  return false;
}

/** What a patrol walker does on every tile it stands on, out and home. Returns where its own trace ends now, or -1. */
function visit(ctx: SimContext, walker: number, here: number, cameFrom: number): number {
  const state = ctx.state;
  noteRoadUse(state, here);
  const owner = resolveId(state.buildings, walkerOwner(state.walkers, walker));
  if (owner < 0) return -1;
  let end: number;
  if (kindOf(ctx.content, state.buildings, owner).patrolWalkers < 2) {
    // The only walker of its building: its trace is the last.
    listPush(state.traces, owner, here);
    end = listLength(state.traces, owner);
  } else {
    end = traceOf(ctx, walker, owner, cameFrom);
    if (end >= 0) listInsert(state.traces, owner, end++, here);
  }
  serveHouses(ctx, walker, owner, here);
  return end;
}

// --------------------------------------------------------------------- patrol: sending

function sendPatrols(ctx: SimContext, phase: number, period: number): void {
  const state = ctx.state;
  const b = state.buildings;
  const walkers = state.walkers;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1) continue;
    const kind = kindOf(ctx.content, b, i);
    const patrol = kind.patrol;
    if (patrol === null) continue;
    let timer = b.timer[i] as number;
    if (timer > 0) {
      timer -= 1;
      b.timer[i] = timer;
    }
    if (timer > 0) continue;
    const places = kind.patrolWalkers;
    if (places < 2 ? resolveId(walkers, buildingWalker(b, i)) >= 0 : roundsOut(state, i) >= places) continue;
    if (!isWorking(ctx, i)) continue;
    if (kind.vendor !== null && kind.service < 0 && wideRowSum(state.stock, i) === 0) continue;
    const tile = accessTileOf(ctx, i);
    if (tile < 0) continue;
    const ownerId = idOfSlot(b, i);
    const slot = spawnWalker(ctx, patrol.walkerKind, ownerId, tile, patrol.stepBudget);
    if (slot < 0) continue;
    setBuildingWalker(b, i, idOfSlot(walkers, slot));
    walkers.state[slot] = WALKER_PATROL;
    if (kind.vendor !== null) walkers.amount[slot] = ctx.content.walkers.kinds[patrol.walkerKind]?.carry ?? 0;
    // Patrol frequency follows staffing: with half the hands the next walker leaves after twice the days.
    const needed = workersNeededBy(ctx, i);
    const staff = staffOf(ctx, i);
    b.timer[i] = patrolIntervalWith(sendingInterval(patrol.intervalDays, places), needed, staff);
    openTrace(ctx, i);
  }
}

// --------------------------------------------------------------------- patrol: walking

/** A patrol walker standing on `here` chooses where to go. `cameFrom` is the tile it left, or -1. */
function patrolChoose(ctx: SimContext, i: number, here: number, cameFrom: number): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const grid = state.grid;
  const width = grid.width;
  if (!usableRoad(grid, here)) {
    despawnWalker(ctx, i);
    return;
  }
  const ownEnd = visit(ctx, i, here, cameFrom);
  if ((walkers.stepsLeft[i] as number) <= 0) {
    // The budget is spent: the shortest way home, through the path queue.
    const owner = resolveId(state.buildings, walkerOwner(walkers, i));
    const home = owner < 0 ? -1 : accessTileOf(ctx, owner);
    if (home < 0 || home === here) {
      despawnWalker(ctx, i);
      return;
    }
    walkers.state[i] = WALKER_RETURN;
    sendOnRoute(ctx, i, home, MODE_ROAD);
    return;
  }
  // Road neighbours in the fixed order north, east, south, west.
  const x = here % width;
  const y = (here / width) | 0;
  let n = 0;
  let backOpen = false;
  if (y > 0 && usableRoad(grid, here - width)) {
    if (here - width === cameFrom) backOpen = true; else candidates[n++] = here - width;
  }
  if (x + 1 < width && usableRoad(grid, here + 1)) {
    if (here + 1 === cameFrom) backOpen = true; else candidates[n++] = here + 1;
  }
  if (y + 1 < grid.height && usableRoad(grid, here + width)) {
    if (here + width === cameFrom) backOpen = true; else candidates[n++] = here + width;
  }
  if (x > 0 && usableRoad(grid, here - 1)) {
    if (here - 1 === cameFrom) backOpen = true; else candidates[n++] = here - 1;
  }
  let next: number;
  if (n === 0) {
    if (!backOpen) {
      despawnWalker(ctx, i);
      return;
    }
    next = cameFrom;
  } else if (n === 1) {
    next = candidates[0] as number;
  } else {
    const fresh = ctx.content.walkers.patrolFreshWeight;
    const owner = resolveId(state.buildings, walkerOwner(walkers, i));
    let total = 0;
    for (let c = 0; c < n; c++) {
      weights[c] = owner >= 0 && walkedLately(ctx, owner, ownEnd, candidates[c] as number) ? 1 : fresh;
      total += weights[c] as number;
    }
    let roll = nextInt(state.rng, WALKERS_STREAM, total);
    let pick = 0;
    while (roll >= (weights[pick] as number)) {
      roll -= weights[pick] as number;
      pick++;
    }
    next = candidates[pick] as number;
  }
  // The tile it sets out for is in use from this moment (the undo rule, systems/build).
  noteRoadUse(state, next);
  walkers.fromTile[i] = here;
  walkers.toTile[i] = next;
  walkers.progress[i] = 0;
}

// ------------------------------------------------------------- destination: hand-overs

/** Puts what a walker carries into a building's stock. */
function handOver(ctx: SimContext, walker: number, building: number): void {
  const walkers = ctx.state.walkers;
  const good = (walkers.goodPlusOne[walker] as number) - 1;
  const amount = walkers.amount[walker] as number;
  if (good >= 0 && amount > 0) {
    const stock = ctx.state.stock;
    stock.data[building * stock.width + good] = (stock.data[building * stock.width + good] as number) + amount;
  }
  walkers.goodPlusOne[walker] = 0;
  walkers.amount[walker] = 0;
}

/** A load that has neither a home nor a taker is lost with the building it came from, and the book says so. */
function giveUpLoad(ctx: SimContext, walker: number): void {
  const walkers = ctx.state.walkers;
  enter(ctx, BOOK_CLEARED, (walkers.goodPlusOne[walker] as number) - 1, walkers.amount[walker] as number);
}

/** Sends a walker to its home building's road tile; when that is gone, it is home at once. */
function goHome(ctx: SimContext, walker: number, owner: number, task: number): void {
  const walkers = ctx.state.walkers;
  walkers.state[walker] = task;
  walkers.targetPlusOne[walker] = 0;
  const home = homeDoor(ctx, owner, walkers.fromTile[walker] as number);
  if (home < 0) {
    handOver(ctx, walker, owner);
    despawnWalker(ctx, walker);
    return;
  }
  sendOnRoute(ctx, walker, home, MODE_ROAD);
}

/**
 * A walker with a load and no place for it: on to the nearest taker, else back to its
 * building; with neither (its building is gone and nobody takes the good) the load is given up.
 */
function carryOn(ctx: SimContext, walker: number): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const here = walkers.fromTile[walker] as number;
  const owner = resolveId(state.buildings, walkerOwner(walkers, walker));
  const taker = findTaker(ctx, here, (walkers.goodPlusOne[walker] as number) - 1);
  if (taker >= 0) {
    walkers.state[walker] = WALKER_CART;
    walkers.targetPlusOne[walker] = idOfSlot(state.buildings, taker) + 1;
    sendOnRoute(ctx, walker, lastSearchTile(), MODE_ROAD);
    return;
  }
  if (owner < 0) {
    giveUpLoad(ctx, walker);
    despawnWalker(ctx, walker);
    return;
  }
  // What a workshop or a yard cannot get rid of is answered when it is asked for (supply.ts).
  if (kindOf(ctx.content, state.buildings, owner).plot !== null) state.buildings.report[owner] = lastSearchFlooded() ? REPORT_ROUTE_FLOODED : REPORT_CART_NOWHERE;
  goHome(ctx, walker, owner, WALKER_CART_BACK);
}

/** A walker reached the end of its route. */
function arrive(ctx: SimContext, i: number): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const b = state.buildings;
  const content = ctx.content;
  const task = walkers.state[i] as number;
  const owner = resolveId(b, walkerOwner(walkers, i));
  const target = resolveId(b, (walkers.targetPlusOne[i] as number) - 1);
  switch (task) {
    case WALKER_CART: {
      const good = (walkers.goodPlusOne[i] as number) - 1;
      // A shrine takes its offering without a hand (systems/keepers/offering.ts).
      const box = target >= 0 && good >= 0 ? shrineRoom(ctx, target, good) : 0;
      if (target >= 0 && good >= 0 && (box > 0 || isWorking(ctx, target))) {
        const store = kindOf(content, b, target).storage !== null;
        const room = box > 0 ? box : store ? roomFor(ctx, target, good) : workshopRoom(ctx, target, good);
        if (room > 0) {
          const amount = walkers.amount[i] as number;
          const put = amount < room ? amount : room;
          if (kindOf(content, b, target).plot !== null) spreadSilt(ctx, target, put);
          else {
            const cell = target * state.stock.width + good;
            state.stock.data[cell] = (state.stock.data[cell] as number) + put;
          }
          walkers.amount[i] = amount - put;
          if (store && put > 0) {
            // Bread that was bought is no harvest.
            const bought = owner >= 0 && (kindOf(content, b, owner).storage?.trades ?? null) !== null;
            if (content.goods[good]?.category === "food" && !bought) tally(state, ANNAL_HARVEST_STORED, put);
            ctx.events.push({ kind: "goodsStored", id: idOfSlot(b, target), good, amount: put });
          }
        }
      }
      if ((walkers.amount[i] as number) > 0) {
        carryOn(ctx, i);
      } else if (owner < 0) {
        despawnWalker(ctx, i);
      } else {
        walkers.goodPlusOne[i] = 0;
        goHome(ctx, i, owner, WALKER_CART_BACK);
      }
      return;
    }
    case WALKER_CART_BACK: {
      if (owner < 0) {
        if ((walkers.amount[i] as number) > 0) carryOn(ctx, i); else despawnWalker(ctx, i);
        return;
      }
      handOver(ctx, i, owner);
      // More waiting at home: the next load at once.
      if (!loadCarter(ctx, i, owner)) despawnWalker(ctx, i);
      return;
    }
    case WALKER_BUY: {
      const vendor = owner < 0 ? null : kindOf(content, b, owner).vendor;
      if (owner < 0 || vendor === null) {
        despawnWalker(ctx, i);
        return;
      }
      const good = target >= 0 && isWorking(ctx, target) ? goodToBuy(ctx, owner, target, false) : -1;
      if (good < 0) {
        // This store has nothing (any more): the next nearest, else home with empty hands.
        const here = walkers.fromTile[i] as number;
        const other = findSource(ctx, here, owner);
        if (other >= 0 && other !== target) {
          walkers.targetPlusOne[i] = idOfSlot(b, other) + 1;
          sendOnRoute(ctx, i, lastSearchTile(), MODE_ROAD);
        } else {
          b.report[owner] = nothingToBuy(ctx, owner, here);
          goHome(ctx, i, owner, WALKER_BUY_BACK);
        }
        return;
      }
      const carry = content.walkers.kinds[walkers.kind[i] as number]?.carry ?? 0;
      const room = shopRoom(ctx, owner, good);
      const cell = target * state.stock.width + good;
      const held = state.stock.data[cell] as number;
      const sold = forSale(ctx, target, good);
      let take = sold < carry ? sold : carry;
      if (take > room) take = room > 0 ? room : 0;
      state.stock.data[cell] = held - take;
      walkers.goodPlusOne[i] = take > 0 ? good + 1 : 0;
      walkers.amount[i] = take;
      b.report[owner] = REPORT_NONE;
      goHome(ctx, i, owner, WALKER_BUY_BACK);
      return;
    }
    case WALKER_BUY_BACK: {
      if (owner < 0) {
        if ((walkers.amount[i] as number) > 0) carryOn(ctx, i); else despawnWalker(ctx, i);
        return;
      }
      handOver(ctx, i, owner);
      despawnWalker(ctx, i);
      return;
    }
    case WALKER_MIGRATE: {
      if (target >= 0 && kindOf(content, b, target).role === "house") {
        const people = walkers.amount[i] as number;
        const waiting = b.arriving[target] as number;
        b.arriving[target] = waiting > people ? waiting - people : 0;
        const tier = content.housing.tiers[b.tier[target] as number];
        const room = (tier?.capacity ?? 0) - (b.residents[target] as number);
        const settle = people < room ? people : room > 0 ? room : 0;
        if (settle > 0) {
          b.residents[target] = (b.residents[target] as number) + settle;
          moveIn(ctx, target, settle);
          tally(state, ANNAL_CAME, settle);
          ctx.events.push({ kind: "residentsChanged", id: idOfSlot(b, target), residents: b.residents[target] as number, change: settle });
        }
      }
      despawnWalker(ctx, i);
      return;
    }
    case WALKER_VISIT:
    case WALKER_SAIL:
      // The rest is up to "visitors.day" (systems/mission/visitors.ts) or "trade.routes".
      walkers.state[i] = WALKER_STAND;
      walkers.routePos[i] = 0;
      return;
    case WALKER_CREW:
    case WALKER_FETCH:
    case WALKER_HAUL:
      // Its block has no site to go to: it is taken like any other load.
      if (!crewArrives(ctx, i)) carryOn(ctx, i);
      return;
    case WALKER_FEAST:
      feastReached(ctx, i, true);
      return;
    default:
      // A crew, a procession or a patrol walker is home; a leaving family, caravan or boat is off the map.
      despawnWalker(ctx, i);
  }
}

/** The path queue found no way for a walker. */
function routeFailed(ctx: SimContext, i: number, status: number, goal: number): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const b = state.buildings;
  const task = walkers.state[i] as number;
  const owner = resolveId(b, walkerOwner(walkers, i));
  const report = status === ROUTE_FLOODED ? REPORT_ROUTE_FLOODED : REPORT_ROUTE_NONE;
  switch (task) {
    case WALKER_CART:
    case WALKER_CART_BACK:
    case WALKER_BUY_BACK:
      // The load goes back into its building's stock: nothing is lost on the way.
      if (owner >= 0) {
        handOver(ctx, i, owner);
        if (task === WALKER_CART && kindOf(ctx.content, b, owner).plot !== null) b.report[owner] = report;
      } else {
        giveUpLoad(ctx, i);
      }
      despawnWalker(ctx, i);
      return;
    case WALKER_HAUL:
      // The block is not left on the road: the nearest yard takes it.
      carryOn(ctx, i);
      return;
    case WALKER_BUY:
      if (owner >= 0) b.report[owner] = report;
      despawnWalker(ctx, i);
      return;
    case WALKER_MIGRATE: {
      const target = resolveId(b, (walkers.targetPlusOne[i] as number) - 1);
      if (target >= 0) {
        // The road beside the lot is under water or cut off: over open ground to the lot itself.
        const lot = (b.y[target] as number) * state.grid.width + (b.x[target] as number);
        if (goal !== lot) {
          sendOnRoute(ctx, i, lot, MODE_LAND);
          return;
        }
        const people = walkers.amount[i] as number;
        const waiting = b.arriving[target] as number;
        b.arriving[target] = waiting > people ? waiting - people : 0;
        b.report[target] = report;
      }
      despawnWalker(ctx, i);
      return;
    }
    case WALKER_FEAST:
      // It was paid for: the feast is held where the way ends.
      feastReached(ctx, i, false);
      return;
    default:
      despawnWalker(ctx, i);
  }
}

// ----------------------------------------------------------------------------- moving

function takeAnswers(ctx: SimContext): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const results = ctx.pathResults;
  for (let r = 0; r < results.length; r++) {
    const result = results[r];
    if (result === undefined) continue;
    const i = resolveId(walkers, result.walker);
    if (i < 0 || walkers.waiting[i] !== 1 || walkers.fromTile[i] !== result.from) continue;
    walkers.waiting[i] = 0;
    if (result.status !== ROUTE_FOUND) {
      routeFailed(ctx, i, result.status, result.to);
      continue;
    }
    listSet(state.routes, i, result.tiles, result.tiles.length);
    walkers.routePos[i] = 0;
    for (let k = 0; k < result.tiles.length; k++) noteRoadUse(state, result.tiles[k] as number);
  }
}

/**
 * The roads on which walkers make a step more in this tick, as bits by the values of the `road`
 * layer. A better surface (`RoadKindDef.paving`) with a bonus of 20 percent gives 20 steps more
 * in every 100 ticks, spread evenly over them, so that a walker gains without a jump and nothing has
 * to be remembered. The tile it walks onto counts. A road that is no better surface gives none.
 */
function fastRoads(ctx: SimContext): number {
  const roads = ctx.content.roads;
  const at = ctx.state.tick % 100;
  let bits = 0;
  for (let k = 0; k < roads.length; k++) {
    const road = roads[k];
    if (road === undefined || road.paving === null) continue;
    if ((((at + 1) * road.speedBonusPercent) / 100 | 0) > ((at * road.speedBonusPercent) / 100 | 0)) bits |= 1 << (k + 1);
  }
  return bits;
}

function moveWalkers(ctx: SimContext): void {
  takeAnswers(ctx);
  const state = ctx.state;
  const walkers = state.walkers;
  const grid = state.grid;
  const { region, occupant, flood } = grid.layers;
  const ticksPerTile = ctx.content.walkers.ticksPerTile;
  const fast = fastRoads(ctx);
  const roadLayer = grid.layers.road;
  // A sledge makes its share of the steps, spread evenly like the gain of a better road.
  const sledge = ctx.content.works?.sledgePercent ?? 100;
  const at = state.tick % 100;
  const sledgeMoves = (((at + 1) * sledge) / 100 | 0) > ((at * sledge) / 100 | 0);
  for (let i = 0; i < walkers.highWater; i++) {
    if (walkers.alive[i] !== 1 || walkers.waiting[i] === 1) continue;
    const task = walkers.state[i] as number;
    if (task === WALKER_STAND || task === WALKER_WORK || (task === WALKER_HAUL && !sledgeMoves)) continue;
    const from = walkers.fromTile[i] as number;
    const to = walkers.toTile[i] as number;
    let here = from;
    let cameFrom = -1;
    let stepped = false;
    if (from !== to) {
      const progress = (walkers.progress[i] as number) + 1 + (fast === 0 ? 0 : (fast >> (roadLayer[to] as number)) & 1);
      if (progress < ticksPerTile) {
        walkers.progress[i] = progress;
        continue;
      }
      here = to;
      cameFrom = from;
      stepped = true;
      walkers.fromTile[i] = here;
      walkers.progress[i] = 0;
    }
    if (task === WALKER_PATROL) {
      // Arrived on the next tile: one step of the budget is spent.
      if (stepped) walkers.stepsLeft[i] = (walkers.stepsLeft[i] as number) - 1;
      patrolChoose(ctx, i, here, cameFrom);
      continue;
    }
    const road = modeOf(task) === MODE_ROAD;
    if (stepped) {
      walkers.routePos[i] = (walkers.routePos[i] as number) + 1;
      if (task === WALKER_RETURN) visit(ctx, i, here, cameFrom);
      else noteRoadUse(state, here);
    }
    const length = listLength(state.routes, i);
    const pos = walkers.routePos[i] as number;
    if (pos >= length - 1) {
      listClear(state.routes, i);
      arrive(ctx, i);
      continue;
    }
    const next = listAt(state.routes, i, pos + 1);
    const open = onWater(task) || (road
      ? usableRoad(grid, next)
      // Flooded ground is entered only by a family that the flood has caught, one step for each
      // way it is told: every step on, the way out of the water is asked for anew.
      : (region[next] !== 0 || (flood[here] !== 0 && pos === 0)) && (occupant[next] === NO_ENTITY || pos + 1 === length - 1));
    if (!open) {
      // The way is cut: a new one from here to the same goal.
      sendOnRoute(ctx, i, listAt(state.routes, i, length - 1), road ? MODE_ROAD : MODE_LAND);
      continue;
    }
    walkers.toTile[i] = next;
  }
}

export const patrolSendSystem: SystemDef<SimContext> = {
  id: "patrol.send",
  cadence: "daily",
  staggered: true,
  run: sendPatrols,
};

export const walkerMoveSystem: SystemDef<SimContext> = {
  id: "walkers.move",
  cadence: "tick",
  staggered: false,
  run: moveWalkers,
};
