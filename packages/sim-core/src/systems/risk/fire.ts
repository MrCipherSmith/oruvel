// Fire and the warden (PRD 7.11; FR-RISK-01, 02, 03, 05).
//
// RISK. Every building that can burn has a fire risk from 0 to `risk.eventAt`. Once a month ("fire.risk",
// staggered by building slot) it rises by its kind's `fireRisePerMonth`. When it reaches
// `risk.markerAt` the building is reported once ("fireRiskMarked") and shows a mark from
// then on. While it stands at `risk.eventAt` each monthly check may start a fire, with the
// chance `risk.eventChancePercentPerMonth`, drawn from the seeded `events` stream.
//
// WHAT NEVER BURNS (FR-RISK-05). A kind whose rate is 0 and every drawn plot: their risk
// stays 0, no fire starts in them and none spreads to them. Roads are not buildings at all.
// Rubble does not burn again.
//
// AN EMPTY LOT (D_empty_lots_do_not_burn). A house nobody lives in is a lot with pegs and a
// cord: there is no hearth and nothing to burn. Its risk is 0, no fire starts in it and none
// spreads to it. The risk goes with the last of the family, at once (systems/housing,
// `emptyHouse`), so that a family that moves in the same month starts from 0 and not from
// its predecessors' risk; the monthly check clears what a town from an older save still
// carries. A house that is already burning burns on, whoever leaves it.
//
// FIRE. A burning building counts down `risk.fire.burnDays` day changes ("fire.burn", first
// tick of a day). On each of them, before its own count goes down, it may set fire to each
// building that touches its footprint by an edge and whose own risk is above
// `risk.fire.spreadAboveRisk`, each with the chance `risk.fire.spreadPercentPerDay`. A
// building that caught fire today starts spreading tomorrow. When the count reaches 0 the
// building burns down.
//
// THE WARDEN. A patrol walker whose building gives the service `risk.fire.wardenService`
// sets the risk of every building within the service radius of each tile it stands on to 0,
// and puts out any of them that burns (systems/walkers calls `wardenPasses`).
//
// RUBBLE. A building that burns down is removed like a cleared one: its goods are lost, its
// people leave as a family on foot, its walkers lose their home. In its place stands rubble:
// a new building row of the same kind and footprint with `ruin` = RUIN_RUBBLE, which has no
// road access for any rule, so it houses, employs, stores and serves nothing. "rebuild"
// turns it back into a working building for `risk.rebuildCostPercent` of its cost; families
// then come back through migration like to any vacant lot. Clearing rubble pays nothing.
import type { BuildingKindDef, ContentDb } from "@rc/content";
import type { RebuildCommand } from "../../api/commands";
import { RUIN_REBUILT, RUIN_RUBBLE } from "../../entities/buildings";
import type { BuildingStore } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import { SimInvariantError } from "../../kernel/errors";
import { chance, rngStreamIndex } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { canAfford, demolishBuilding, fail, forgetGoneBuildings, placementCost, stampOccupant } from "../build/build";
import { newBuilding } from "../city/entities";
import { dayOfTick, kindOf } from "../city/rules";
import { stampDesirability } from "../desirability/desirability";
import { BOOK_BURNT } from "../goods/book";
import { sendAway } from "../housing/housing";
import {
  ANNAL_BURNT_HOUSES, ANNAL_BURNT_OTHERS, ANNAL_BURNT_STORES, ANNAL_FIRES, ANNAL_FIRES_OUT, ANNAL_FIRES_SPREAD, ANNAL_LEFT_FIRE, ANNAL_MARKED,
  ANNAL_REBUILT, tally,
} from "../mission/annals";
import { LEDGER_REPAIRS, book } from "../mission/mission";
import { questionFire } from "../mission/question";

const EVENTS_STREAM = rngStreamIndex("events");

/** True for a kind that can catch fire at all (FR-RISK-05). */
export function canBurn(kind: BuildingKindDef): boolean {
  return kind.fireRisePerMonth > 0 && kind.plot === null;
}

/** True for a building that can catch fire as it stands now: no rubble, and no house without people. */
export function canCatchFire(content: ContentDb, b: BuildingStore, slot: number): boolean {
  const kind = kindOf(content, b, slot);
  return canBurn(kind) && b.ruin[slot] !== RUIN_RUBBLE && (kind.role !== "house" || (b.residents[slot] as number) > 0);
}

function ignite(ctx: SimContext, slot: number, spreadFrom: number): void {
  const b = ctx.state.buildings;
  b.burnDays[slot] = ctx.content.risk.fireBurnDays;
  // The days without a fire are counted anew (systems/mission/steps.ts).
  ctx.state.fireFreeDays = 0;
  questionFire(ctx.state);
  tally(ctx.state, ANNAL_FIRES, 1);
  if (spreadFrom !== NO_ENTITY) tally(ctx.state, ANNAL_FIRES_SPREAD, 1);
  ctx.events.push({
    kind: "fireStarted", id: idOfSlot(b, slot), building: b.kind[slot] as number,
    x: b.x[slot] as number, y: b.y[slot] as number, spreadFrom,
  });
}

function raiseRisk(ctx: SimContext, phase: number, period: number): void {
  const state = ctx.state;
  const b = state.buildings;
  const risk = ctx.content.risk;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || b.burnDays[i] !== 0) continue;
    if (!canCatchFire(ctx.content, b, i)) {
      b.fireRisk[i] = 0;
      continue;
    }
    const kind = kindOf(ctx.content, b, i);
    const before = b.fireRisk[i] as number;
    const now = before + kind.fireRisePerMonth > risk.eventAt ? risk.eventAt : before + kind.fireRisePerMonth;
    b.fireRisk[i] = now;
    if (before < risk.markerAt && now >= risk.markerAt) {
      tally(state, ANNAL_MARKED, 1);
      ctx.events.push({ kind: "fireRiskMarked", id: idOfSlot(b, i), building: b.kind[i] as number, x: b.x[i] as number, y: b.y[i] as number });
    }
    if (now >= risk.eventAt && chance(state.rng, EVENTS_STREAM, risk.eventChancePercentPerMonth, 100)) ignite(ctx, i, NO_ENTITY);
  }
}

/** Ids of the buildings burning when the day began, and of the neighbours one of them was already tried on. */
let burning = new Int32Array(16);
let tried = new Int32Array(16);

/** Tries to spread the fire of `slot` to the building on tile (x, y), once per neighbour. Returns the new count of tried neighbours. */
function trySpread(ctx: SimContext, slot: number, x: number, y: number, count: number): number {
  const state = ctx.state;
  const grid = state.grid;
  if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return count;
  const id = grid.layers.occupant[y * grid.width + x] as number;
  if (id === NO_ENTITY) return count;
  for (let k = 0; k < count; k++) if (tried[k] === id) return count;
  if (count === tried.length) {
    const grown = new Int32Array(count * 2);
    grown.set(tried);
    tried = grown;
  }
  tried[count] = id;
  const b = state.buildings;
  const other = resolveId(b, id);
  if (other < 0) throw new SimInvariantError(`tile ${String(y * grid.width + x)} names a building that does not exist`);
  const risk = ctx.content.risk;
  if (b.burnDays[other] === 0 && canCatchFire(ctx.content, b, other)
    && (b.fireRisk[other] as number) > risk.fireSpreadAboveRisk
    && chance(state.rng, EVENTS_STREAM, risk.fireSpreadPercentPerDay, 100)) {
    ignite(ctx, other, idOfSlot(b, slot));
  }
  return count + 1;
}

/** The building in a slot has burnt down: it goes, and rubble of its kind takes its footprint. */
function burnDown(ctx: SimContext, slot: number): void {
  const state = ctx.state;
  const b = state.buildings;
  const kindIndex = b.kind[slot] as number;
  const kind = kindOf(ctx.content, b, slot);
  const x = b.x[slot] as number;
  const y = b.y[slot] as number;
  const w = b.w[slot] as number;
  const h = b.h[slot] as number;
  const builtDay = b.builtDay[slot] as number;
  const turnPlusOne = b.turnPlusOne[slot] as number;
  const packAnimal = b.packAnimal[slot] as number;
  const previous = idOfSlot(b, slot);
  // The people walk away while the door still stands; the goods burn with the house.
  sendAway(ctx, slot, b.residents[slot] as number, ANNAL_LEFT_FIRE);
  tally(state, kind.role === "house" ? ANNAL_BURNT_HOUSES : kind.storage !== null ? ANNAL_BURNT_STORES : ANNAL_BURNT_OTHERS, 1);
  demolishBuilding(ctx, slot, BOOK_BURNT);
  forgetGoneBuildings(state);
  const rubble = newBuilding(state, kindIndex, x, y, w, h, builtDay);
  if (rubble < 0) throw new SimInvariantError("no slot for rubble after a building was removed");
  b.ruin[rubble] = RUIN_RUBBLE;
  // Rebuilt, it looks where it looked.
  b.turnPlusOne[rubble] = turnPlusOne;
  // The animal ran, and waits for the walls to stand again.
  b.packAnimal[rubble] = packAnimal;
  const id = idOfSlot(b, rubble);
  stampOccupant(state.grid, x, y, w, h, id);
  stampDesirability(state.grid, state.grid.layers.desirability, kind, x, y, w, h, 1);
  ctx.events.push({ kind: "buildingAdded", id, building: kindIndex, x, y });
  ctx.events.push({ kind: "buildingBurnt", id, previous, building: kindIndex, x, y });
}

function burn(ctx: SimContext): void {
  const state = ctx.state;
  const b = state.buildings;
  let count = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.burnDays[i] === 0) continue;
    if (count === burning.length) {
      const grown = new Int32Array(count * 2);
      grown.set(burning);
      burning = grown;
    }
    burning[count++] = idOfSlot(b, i);
  }
  for (let k = 0; k < count; k++) {
    const slot = resolveId(b, burning[k] as number);
    if (slot < 0 || b.burnDays[slot] === 0) continue;
    // Neighbours clockwise from the tile above the north-west corner: north side west to
    // east, east side north to south, south side east to west, west side south to north.
    const x = b.x[slot] as number;
    const y = b.y[slot] as number;
    const w = b.w[slot] as number;
    const h = b.h[slot] as number;
    let seen = 0;
    for (let i = 0; i < w; i++) seen = trySpread(ctx, slot, x + i, y - 1, seen);
    for (let i = 0; i < h; i++) seen = trySpread(ctx, slot, x + w, y + i, seen);
    for (let i = w - 1; i >= 0; i--) seen = trySpread(ctx, slot, x + i, y + h, seen);
    for (let i = h - 1; i >= 0; i--) seen = trySpread(ctx, slot, x - 1, y + i, seen);
    const left = (b.burnDays[slot] as number) - 1;
    b.burnDays[slot] = left;
    if (left === 0) burnDown(ctx, slot);
  }
}

/**
 * A warden stands on a tile: every building within `radius` tiles of it has its fire risk
 * set to 0, and one that burns is put out. `walker` is the warden's slot.
 */
export function wardenPasses(ctx: SimContext, walker: number, here: number, radius: number): void {
  const state = ctx.state;
  const grid = state.grid;
  const occupant = grid.layers.occupant;
  const b = state.buildings;
  const x = here % grid.width;
  const y = (here / grid.width) | 0;
  const x0 = x - radius < 0 ? 0 : x - radius;
  const y0 = y - radius < 0 ? 0 : y - radius;
  const x1 = x + radius >= grid.width ? grid.width - 1 : x + radius;
  const y1 = y + radius >= grid.height ? grid.height - 1 : y + radius;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const id = occupant[ty * grid.width + tx] as number;
      if (id === NO_ENTITY) continue;
      const slot = resolveId(b, id);
      if (slot < 0) continue;
      if (b.fireRisk[slot] !== 0) b.fireRisk[slot] = 0;
      if (b.burnDays[slot] !== 0) {
        b.burnDays[slot] = 0;
        tally(state, ANNAL_FIRES_OUT, 1);
        ctx.events.push({ kind: "fireOut", id, by: idOfSlot(state.walkers, walker) });
      }
    }
  }
}

// ------------------------------------------------------------------------------ rebuild

/** What rebuilding the rubble on a tile would cost, or why it cannot be done. One reused object. */
export interface RebuildCheck {
  failure: Failure | null;
  slot: number;
  cost: number;
}
const rebuildCheck: RebuildCheck = { failure: null, slot: -1, cost: 0 };

/** Shared by the command and by the view's `canRebuild`. */
export function checkRebuild(ctx: SimContext, x: number, y: number): RebuildCheck {
  const state = ctx.state;
  const grid = state.grid;
  rebuildCheck.slot = -1;
  rebuildCheck.cost = 0;
  if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) {
    rebuildCheck.failure = fail("reject.place.outOfBounds", x, y);
    return rebuildCheck;
  }
  const b = state.buildings;
  const id = grid.layers.occupant[y * grid.width + x] as number;
  const slot = id === NO_ENTITY ? -1 : resolveId(b, id);
  if (slot < 0 || b.ruin[slot] !== RUIN_RUBBLE) {
    rebuildCheck.failure = fail("reject.rebuild.nothingThere", x, y);
    return rebuildCheck;
  }
  const price = placementCost(kindOf(ctx.content, b, slot), b.w[slot] as number, b.h[slot] as number);
  const cost = ((price * ctx.content.risk.rebuildCostPercent) / 100) | 0;
  if (!canAfford(state, ctx.content, cost, b.kind[slot] as number)) {
    rebuildCheck.failure = fail("reject.funds.short", x, y);
    return rebuildCheck;
  }
  rebuildCheck.failure = null;
  rebuildCheck.slot = slot;
  rebuildCheck.cost = cost;
  return rebuildCheck;
}

export function rebuild(ctx: SimContext, cmd: RebuildCommand): Failure | null {
  const state = ctx.state;
  const check = checkRebuild(ctx, cmd.x, cmd.y);
  if (check.failure !== null) return check.failure;
  const b = state.buildings;
  const slot = check.slot;
  book(state, LEDGER_REPAIRS, -check.cost);
  b.ruin[slot] = RUIN_REBUILT;
  tally(state, ANNAL_REBUILT, 1);
  // It stands anew from today: the refund window and its place in the order of staffing.
  const today = dayOfTick(ctx.content, state.tick);
  b.builtDay[slot] = today > 0xffff ? 0xffff : today;
  ctx.events.push({
    kind: "buildingRebuilt", id: idOfSlot(b, slot), building: b.kind[slot] as number,
    x: b.x[slot] as number, y: b.y[slot] as number, cost: check.cost,
  });
  return null;
}

export const fireRiskSystem: SystemDef<SimContext> = { id: "fire.risk", cadence: "monthly", staggered: true, run: raiseRisk };
export const fireBurnSystem: SystemDef<SimContext> = { id: "fire.burn", cadence: "daily", staggered: false, run: burn };
