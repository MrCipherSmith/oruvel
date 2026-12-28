// Rules every system asks about a building: does it have road access, where do its
// walkers meet the road, how many workers does it need and have, is it at work. They are
// pure functions of the state, written once here (PRD FR-ROAD-03, FR-LABR-02, FR-LABR-04).
//
// DISTANCE. "Within d tiles of a footprint" counts diagonals as one step, like the
// desirability stamps: a tile that touches the footprint, also by a corner, is at distance
// 1, and a tile with one free tile between it and the footprint is at distance 2.
import type { BuildingKindDef, ContentDb, GoodCategory, PlotDef, ProducerDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { BuildingStore } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import { wideRowSum } from "../../entities/tables";
import type { Grid } from "../../grid/grid";
import { SimInvariantError } from "../../kernel/errors";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext, SimState } from "../../kernel/state";
import { groveAge } from "../goods/groveage";
import { COL_EXTRA, COL_PAUSED, COL_SPENT, COL_STAGE, rowOf } from "../works/works-state";

/** Plot states (the building column `state` of a plot). */
export const PLOT_IDLE = 0;
/** Sown: the crop grows while the plot is staffed. */
export const PLOT_SOWN = 1;
/** Cut: the harvest lies on the plot until it is carted away. */
export const PLOT_CUT = 2;

/**
 * What a building reports about itself (text keys). The first three are answered from the
 * state each time they are asked; the others are written by the system that met the problem
 * and stay until that system succeeds.
 */
export const BUILDING_REPORTS = [
  "report.noRoad",
  "report.noWorkers",
  "report.idle",
  "report.cart.nowhere",
  "report.route.flooded",
  "report.route.none",
  "report.store.nothing",
  "report.fire.burning",
  "report.fire.rubble",
  "report.plot.underWater",
  "report.switchedOff",
  "report.producer.noInput",
  "report.producer.outputFull",
  "report.yard.nowhere",
  "report.wear.rubble",
  "report.season.out",
  "report.season.done",
  "report.plot.handsAtSite",
  "report.store.held",
] as const;
export type BuildingReport = (typeof BUILDING_REPORTS)[number];
export const REPORT_NONE = 0;
/** The stores a buyer can reach keep their food back for a lean year (systems/works/reserve.ts). */
export const REPORT_STORE_HELD = 19;
export const REPORT_NO_ROAD = 1;
export const REPORT_NO_WORKERS = 2;
export const REPORT_IDLE = 3;
export const REPORT_CART_NOWHERE = 4;
export const REPORT_ROUTE_FLOODED = 5;
export const REPORT_ROUTE_NONE = 6;
export const REPORT_STORE_NOTHING = 7;
export const REPORT_BURNING = 8;
export const REPORT_RUBBLE = 9;
/** A plot that holds cut crop stands under water: the crop waits, nothing is lost. */
export const REPORT_PLOT_UNDER_WATER = 10;
/** The steward keeps the building, or its whole sector, switched off. Answered from the state like the first three. */
export const REPORT_SWITCHED_OFF = 11;
/** A workshop lacks an input / has no room for what it makes. Answered from the state like the first three (systems/goods/production.ts). */
export const REPORT_NO_INPUT = 12;
export const REPORT_OUTPUT_FULL = 13;
/** A goods yard is told to send a good away and no other store takes it. */
export const REPORT_YARD_NOWHERE = 14;
/** Said by rubble left by a collapse; `REPORT_RUBBLE` is what a fire leaves. */
export const REPORT_RUBBLE_WORN = 15;
/** A building with a working season stands outside it, or has gathered all there was this year (FR-PROD-06, FR-FARM-08). Answered from the state. */
export const REPORT_OUT_OF_SEASON = 16;
export const REPORT_SEASON_DONE = 17;
/** A sown plot lacks hands because a works lodge was told to keep them (systems/works/seasonal.ts). Answered from the state. */
export const REPORT_HANDS_AT_SITE = 18;

/** What a store does with a good (the side store `policy`); 0 = it takes it. */
export const POLICY_TAKE = 0;
export const POLICY_REFUSE = 1;
/** It takes no more and sends what it holds to other stores. */
export const POLICY_EMPTY = 2;
/** From here on: it keeps at most the rest of the number. */
export const POLICY_LIMIT = 3;

export function kindOf(content: ContentDb, buildings: BuildingStore, slot: number): BuildingKindDef {
  const kind = content.buildings[buildings.kind[slot] as number];
  if (kind === undefined) throw new SimInvariantError(`building ${String(slot)} has no kind`);
  return kind;
}

function usableRoad(grid: Grid, t: number): boolean {
  return grid.layers.road[t] !== 0 && grid.layers.flood[t] === 0;
}

/**
 * The first road tile touching a footprint by an edge, searching clockwise from the tile
 * above the north-west corner: north side west to east, east side north to south, south
 * side east to west, west side south to north. Returns a tile index or -1. With
 * `usableOnly` a road tile under water is no road (FR-ROAD-04).
 */
function edgeRoadTile(grid: Grid, x: number, y: number, w: number, h: number, usableOnly: boolean): number {
  const width = grid.width;
  const road = grid.layers.road;
  if (y > 0) {
    for (let i = 0; i < w; i++) {
      const t = (y - 1) * width + x + i;
      if (usableOnly ? usableRoad(grid, t) : road[t] !== 0) return t;
    }
  }
  if (x + w < width) {
    for (let i = 0; i < h; i++) {
      const t = (y + i) * width + x + w;
      if (usableOnly ? usableRoad(grid, t) : road[t] !== 0) return t;
    }
  }
  if (y + h < grid.height) {
    for (let i = w - 1; i >= 0; i--) {
      const t = (y + h) * width + x + i;
      if (usableOnly ? usableRoad(grid, t) : road[t] !== 0) return t;
    }
  }
  if (x > 0) {
    for (let i = h - 1; i >= 0; i--) {
      const t = (y + i) * width + x - 1;
      if (usableOnly ? usableRoad(grid, t) : road[t] !== 0) return t;
    }
  }
  return -1;
}

/** The first usable road tile touching a footprint by an edge (see `edgeRoadTile`), or -1. */
export function adjacentRoadTile(grid: Grid, x: number, y: number, w: number, h: number): number {
  return edgeRoadTile(grid, x, y, w, h, true);
}

/**
 * What a place lacks for a building of a kind to WORK there, although it may be built there
 * (text keys). The preview shows it before the click (FR-UI-03); the placement is accepted
 * all the same (PRD 7.1: "a workshop that only has a road two tiles away shows no road"),
 * because a road may be laid after the building.
 */
export const PLACEMENT_WARNINGS = ["warn.building.noRoadBeside"] as const;
export type PlacementWarning = (typeof PLACEMENT_WARNINGS)[number];

/**
 * The warning for a footprint of a kind, or null when the building would have the road
 * access its kind needs (FR-ROAD-03). ONE RULE, THREE PLACES: the placement rule
 * (`checkPlaceRect`), this warning and the working rule (`hasRoadAccess`) read the same
 * `roadAccess` of the kind:
 *   "none"      no road is asked for anywhere;
 *   "within"    a place farther than `roadDistance` is REFUSED, so what stands has a road;
 *   "adjacent"  a place no road touches is ACCEPTED WITH THIS WARNING and does not work
 *               until a road touches it.
 * A road under water counts here as it does for the placement rule: the building stands
 * idle only until the water leaves, and its own report says so.
 */
export function placementWarningAt(grid: Grid, kind: BuildingKindDef, x: number, y: number, w: number, h: number): PlacementWarning | null {
  if (kind.roadAccess === "adjacent" && edgeRoadTile(grid, x, y, w, h, false) < 0) return "warn.building.noRoadBeside";
  return null;
}

/**
 * The nearest road tile within `distance` tiles of a footprint, or -1: first a tile that
 * touches it by an edge (as `adjacentRoadTile`), then ring by ring outward, each ring row
 * by row from its north-west corner. With `usableOnly` a road tile under water does not count.
 */
export function roadTileWithin(grid: Grid, x: number, y: number, w: number, h: number, distance: number, usableOnly: boolean): number {
  const { road, flood } = grid.layers;
  if (usableOnly) {
    const touching = adjacentRoadTile(grid, x, y, w, h);
    if (touching >= 0) return touching;
  }
  for (let d = 1; d <= distance; d++) {
    const x0 = x - d;
    const y0 = y - d;
    const x1 = x + w - 1 + d;
    const y1 = y + h - 1 + d;
    for (let ty = y0; ty <= y1; ty++) {
      if (ty < 0 || ty >= grid.height) continue;
      const edgeRow = ty === y0 || ty === y1;
      for (let tx = x0; tx <= x1; tx += edgeRow ? 1 : x1 - x0) {
        if (tx < 0 || tx >= grid.width) continue;
        const t = ty * grid.width + tx;
        if (road[t] !== 0 && (!usableOnly || flood[t] === 0)) return t;
      }
    }
  }
  return -1;
}

/**
 * The road tile at which the walkers of a building leave and arrive, or -1 when it has none
 * now. A kind that needs no road has no such tile.
 */
export function accessTile(grid: Grid, kind: BuildingKindDef, x: number, y: number, w: number, h: number): number {
  switch (kind.roadAccess) {
    case "adjacent": return adjacentRoadTile(grid, x, y, w, h);
    case "within": return roadTileWithin(grid, x, y, w, h, kind.roadDistance, true);
    case "none": return -1;
  }
}

export function accessTileOf(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  // Rubble sends nobody out and takes nobody in.
  if (b.ruin[slot] === RUIN_RUBBLE) return -1;
  return accessTile(ctx.state.grid, kindOf(ctx.content, b, slot), b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number);
}

/**
 * Every usable road tile at which walkers can come and go at a building (into `out`; returns
 * how many): the road tiles its road access counts, not only the first one `accessTileOf`
 * names. A building between two streets has two doors: a granary that touched a dead end on
 * its north side took nothing from the street on its south side, and said that no road led
 * to it (D_round_3_first_player).
 */
export function doorTilesOf(ctx: SimContext, slot: number, out: number[]): number {
  out.length = 0;
  const first = accessTileOf(ctx, slot);
  if (first < 0) return 0;
  out.push(first);
  const grid = ctx.state.grid;
  const b = ctx.state.buildings;
  const kind = kindOf(ctx.content, b, slot);
  const adjacent = kind.roadAccess === "adjacent";
  const d = adjacent ? 1 : kind.roadDistance;
  const x0 = b.x[slot] as number;
  const y0 = b.y[slot] as number;
  const x1 = x0 + (b.w[slot] as number) - 1;
  const y1 = y0 + (b.h[slot] as number) - 1;
  for (let ty = y0 - d < 0 ? 0 : y0 - d; ty <= y1 + d && ty < grid.height; ty++) {
    for (let tx = x0 - d < 0 ? 0 : x0 - d; tx <= x1 + d && tx < grid.width; tx++) {
      const corner = (tx < x0 || tx > x1) && (ty < y0 || ty > y1);
      if (adjacent && corner) continue;
      const t = ty * grid.width + tx;
      if (t !== first && usableRoad(grid, t)) out.push(t);
    }
  }
  return out.length;
}

/** Road access as FR-ROAD-03 defines it for the building's kind. */
export function hasRoadAccess(ctx: SimContext, slot: number): boolean {
  if (ctx.state.buildings.ruin[slot] === RUIN_RUBBLE) return false;
  const kind = kindOf(ctx.content, ctx.state.buildings, slot);
  return kind.roadAccess === "none" || accessTileOf(ctx, slot) >= 0;
}

/**
 * Workers a building needs by its kind and plot state alone. A plot needs its field hands
 * from sowing until its harvest is carted away (FR-FARM-03). What an idle plot needs to
 * cart a crop that was left on it is added by `workersNeededBy`.
 */
export function workersNeeded(kind: BuildingKindDef, w: number, h: number, plotState: number): number {
  const plot = kind.plot;
  if (plot === null) return kind.workers;
  if (plotState === PLOT_IDLE) return 0;
  return ((w * h + plot.tilesPerWorker - 1) / plot.tilesPerWorker) | 0;
}

/** True when a storage kind's list of categories holds the category of a good. */
export function acceptsCategory(list: readonly GoodCategory[], category: GoodCategory | undefined): boolean {
  for (let i = 0; i < list.length; i++) if (list[i] === category) return true;
  return false;
}

/** What a walker does with a load on the way to a taker and on the way back (systems/walkers/tasks.ts): it may yet bring it home. */
const TASK_CART = 2;
const TASK_CART_BACK = 3;

/** Units of a good (of every good for -1) that a store's own carters have on the road: a load without a taker comes back, so its room is kept. */
function ownLoadsOut(ctx: SimContext, slot: number, good: number): number {
  const { buildings, walkers } = ctx.state;
  if ((buildings.walkersOut[slot] as number) === 0) return 0;
  const owner = idOfSlot(buildings, slot) + 1;
  let units = 0;
  for (let w = 0; w < walkers.highWater; w++) {
    if (walkers.alive[w] !== 1 || walkers.ownerPlusOne[w] !== owner) continue;
    const task = walkers.state[w] as number;
    if (task !== TASK_CART && task !== TASK_CART_BACK) continue;
    if (good < 0 || walkers.goodPlusOne[w] === good + 1) units += walkers.amount[w] as number;
  }
  return units;
}

/** Units a storage building can still take. */
export function storageRoom(ctx: SimContext, slot: number): number {
  const storage = kindOf(ctx.content, ctx.state.buildings, slot).storage;
  if (storage === null) return 0;
  const room = storage.capacity - wideRowSum(ctx.state.stock, slot) - ownLoadsOut(ctx, slot, -1);
  return room > 0 ? room : 0;
}

/** The steward's rule for a good in a store or a court: one of POLICY_*, or POLICY_LIMIT plus the most units it keeps. */
export function policyOf(state: SimState, slot: number, good: number): number {
  return state.policy.data[slot * state.policy.width + good] as number;
}

/** Units of a good a storage building can still take: its room, its kind and the steward's rule for the good (PRD FR-STOR-01, FR-STOR-02). None in one that receives a trade route: only a visit fills it. */
export function roomFor(ctx: SimContext, slot: number, good: number): number {
  const storage = kindOf(ctx.content, ctx.state.buildings, slot).storage;
  if (storage === null || storage.trades !== null || !acceptsCategory(storage.accepts, ctx.content.goods[good]?.category)) return 0;
  const policy = policyOf(ctx.state, slot, good);
  if (policy === POLICY_REFUSE || policy === POLICY_EMPTY) return 0;
  const room = storageRoom(ctx, slot);
  if (policy === POLICY_TAKE) return room;
  const held = ctx.state.stock.data[slot * ctx.state.stock.width + good] as number;
  const left = policy - POLICY_LIMIT - held - ownLoadsOut(ctx, slot, good);
  return left <= 0 ? 0 : left < room ? left : room;
}

/** Units of a good a store holds against the steward's rule: all of it when it is to be emptied, else what lies over its limit. */
export function surplusOf(state: SimState, slot: number, good: number): number {
  const policy = policyOf(state, slot, good);
  if (policy < POLICY_EMPTY) return 0;
  const over = (state.stock.data[slot * state.stock.width + good] as number) - (policy === POLICY_EMPTY ? 0 : policy - POLICY_LIMIT);
  return over > 0 ? over : 0;
}

/** Units of a good a store's own carters should take to another one: what lies against the steward's rule; in a building that receives a trade route, everything. */
export function outboundOf(ctx: SimContext, slot: number, good: number): number {
  const { buildings, stock } = ctx.state;
  return (kindOf(ctx.content, buildings, slot).storage?.trades ?? null) === null ? surplusOf(ctx.state, slot, good) : (stock.data[slot * stock.width + good] as number);
}

/** True when any tile of a building's footprint is under water. A plot under water is idle (FR-FARM-02). */
export function footprintUnderWater(state: SimState, slot: number): boolean {
  const b = state.buildings;
  const grid = state.grid;
  const flood = grid.layers.flood;
  const x = b.x[slot] as number;
  const y = b.y[slot] as number;
  for (let ty = y; ty < y + (b.h[slot] as number); ty++) {
    for (let tx = x; tx < x + (b.w[slot] as number); tx++) if (flood[ty * grid.width + tx] !== 0) return true;
  }
  return false;
}

/** Carters a plot may have out at once: one per `tilesPerCarter` tiles, rounded up. */
export function plotCarterLimit(plot: PlotDef, w: number, h: number): number {
  return ((w * h + plot.tilesPerCarter - 1) / plot.tilesPerCarter) | 0;
}

/** The first good a building holds, or -1. */
export function firstGoodHeld(state: SimState, slot: number): number {
  const stock = state.stock;
  const row = slot * stock.width;
  for (let g = 0; g < stock.width; g++) if ((stock.data[row + g] as number) > 0) return g;
  return -1;
}

/**
 * True when some store with road access accepts a good and has room for it. Its hands are
 * not asked about: while a crop waits, such a store is given hands first (systems/city/labour.ts).
 */
export function storeCouldTake(ctx: SimContext, good: number): boolean {
  const b = ctx.state.buildings;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    if (roomFor(ctx, i, good) > 0 && hasRoadAccess(ctx, i)) return true;
  }
  return false;
}

/**
 * Hands an IDLE plot needs to bring in a crop that was left on it (the harvest could not be
 * carted in its season): one per load that lies there, never more than the plot's carters.
 * None while the plot is under water, and none while no store could take the crop: hands
 * are not held where they can do nothing.
 */
function leftoverCarters(ctx: SimContext, slot: number, plot: PlotDef): number {
  const state = ctx.state;
  const held = wideRowSum(state.stock, slot);
  if (held === 0 || footprintUnderWater(state, slot)) return 0;
  if (!storeCouldTake(ctx, firstGoodHeld(state, slot))) return 0;
  const b = state.buildings;
  const carry = ctx.content.walkers.kinds[plot.carterWalker]?.carry ?? 0;
  if (carry <= 0) return 0;
  const loads = ((held + carry - 1) / carry) | 0;
  const limit = plotCarterLimit(plot, b.w[slot] as number, b.h[slot] as number);
  return loads < limit ? loads : limit;
}

/**
 * True while the steward keeps the building or its whole sector switched off (PRD FR-LABR-05;
 * systems/economy/orders.ts). Such a building asks for no hands, has none and does not work;
 * nothing it holds is lost.
 */
export function isSwitchedOff(ctx: SimContext, slot: number): boolean {
  const state = ctx.state;
  if (state.buildings.off[slot] === 1) return true;
  const sector = kindOf(ctx.content, state.buildings, slot).sector;
  return sector >= 0 && state.sectorsOff[sector] === 1;
}

/** Workers a building needs now (FR-LABR-02, FR-FARM-03): none while it is switched off. */
export function workersNeededBy(ctx: SimContext, slot: number): number {
  return isSwitchedOff(ctx, slot) ? 0 : workersAskedBy(ctx, slot);
}

const today: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** True in the working season of a producer (PRD FR-PROD-06); always for one that works all year. */
export function inSeason(ctx: SimContext, producer: ProducerDef): boolean {
  if (producer.months.length === 0) return true;
  dateAtTickInto(ctx.content.calendar, ctx.state.tick, today);
  return producer.months.includes(today.monthIndex);
}

/** True while a building with a working season rests: outside it, or with nothing left to gather this year. It needs nobody then. */
export function restsForSeason(ctx: SimContext, slot: number, producer: ProducerDef): boolean {
  return producer.months.length > 0 && (rowOf(ctx.state.works, slot, COL_SPENT) === 1 || !inSeason(ctx, producer));
}

/** The site the crews of every lodge work for (systems/works/crews.ts): the oldest one with a road that is neither complete nor paused; -1 for none. */
export function openSite(ctx: SimContext): number {
  const { works, buildings: b } = ctx.state;
  if (works.on === 0) return -1;
  let best = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) continue;
    const { monument } = kindOf(ctx.content, b, i);
    if (monument === null || rowOf(works, i, COL_STAGE) >= monument.stages.length || rowOf(works, i, COL_PAUSED) === 1) continue;
    if ((best < 0 || (b.builtDay[i] as number) < (b.builtDay[best] as number)) && hasRoadAccess(ctx, i)) best = i;
  }
  return best;
}

/** Workers a building would need now if nothing were switched off. */
export function workersAskedBy(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  if (b.ruin[slot] === RUIN_RUBBLE) return 0;
  const kind = kindOf(ctx.content, b, slot);
  // Young palms ask for fewer hands than palms that bear.
  const grove = kind.producer?.grove ?? null;
  if (grove !== null && groveAge(ctx.content, grove, b.builtDay[slot] as number, ctx.state.tick) < grove.bearsFromAge) return grove.youngWorkers;
  const needed = workersNeeded(kind, b.w[slot] as number, b.h[slot] as number, b.state[slot] as number);
  // A lodge has work while a site is open; the field hands it leads come on top (systems/works/seasonal.ts).
  if (kind.role === "lodge") return (openSite(ctx) < 0 ? 0 : needed) + rowOf(ctx.state.works, slot, COL_EXTRA) * (ctx.content.works?.crewSize ?? 0);
  if (kind.producer !== null && restsForSeason(ctx, slot, kind.producer)) return 0;
  // A pack animal in the yard of a store carries what some of its hands would (systems/mission/visitors.ts).
  if (b.packAnimal[slot] === 1 && kind.storage !== null) return needed - kind.storage.packAnimalHands;
  if (needed !== 0 || kind.plot === null) return needed;
  return leftoverCarters(ctx, slot, kind.plot);
}

/** The smallest crew with which a building that needs `needed` workers works at all (FR-LABR-04). */
export function workingCrew(content: ContentDb, needed: number): number {
  if (needed <= 0) return 0;
  const crew = ((needed * content.labour.minEfficiencyPercent + 99) / 100) | 0;
  return crew < 1 ? 1 : crew > needed ? needed : crew;
}

/**
 * Workers a building has now. In a sandbox city labour is not counted: a building with
 * road access has all it needs. Without road access it has none (FR-LABR-02).
 */
export function staffOf(ctx: SimContext, slot: number): number {
  if (!hasRoadAccess(ctx, slot)) return 0;
  const needed = workersNeededBy(ctx, slot);
  if (ctx.state.sandbox === 1) return needed;
  const staff = ctx.state.buildings.staff[slot] as number;
  return staff < needed ? staff : needed;
}

/** Staffed / needed in percent (FR-LABR-04); 100 for a building that needs nobody, 0 for one that is switched off. */
export function efficiencyPercent(ctx: SimContext, slot: number): number {
  if (isSwitchedOff(ctx, slot)) return 0;
  const needed = workersNeededBy(ctx, slot);
  if (needed === 0) return hasRoadAccess(ctx, slot) ? 100 : 0;
  return ((staffOf(ctx, slot) * 100) / needed) | 0;
}

/** True when the building has road access and enough hands to work at all, and is not switched off. */
export function isWorking(ctx: SimContext, slot: number): boolean {
  if (isSwitchedOff(ctx, slot) || !hasRoadAccess(ctx, slot)) return false;
  const needed = workersNeededBy(ctx, slot);
  if (needed === 0) return true;
  const percent = ((staffOf(ctx, slot) * 100) / needed) | 0;
  return percent > 0 && percent >= ctx.content.labour.minEfficiencyPercent;
}

/** True when a tile lies within the groundwater distance of river, floodplain or marsh (FR-WATR-01). */
export function hasGroundwater(grid: Grid, content: ContentDb, x: number, y: number): boolean {
  const flood = content.flood as ContentDb["flood"] | null | undefined;
  if (flood === null || flood === undefined) return true;
  const reach = flood.groundwaterDistance;
  const wet = flood.groundwaterTerrain;
  const terrain = grid.layers.terrain;
  const x0 = x - reach < 0 ? 0 : x - reach;
  const y0 = y - reach < 0 ? 0 : y - reach;
  const x1 = x + reach >= grid.width ? grid.width - 1 : x + reach;
  const y1 = y + reach >= grid.height ? grid.height - 1 : y + reach;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const kind = terrain[ty * grid.width + tx] as number;
      for (let i = 0; i < wet.length; i++) if (wet[i] === kind) return true;
    }
  }
  return false;
}

/** The best water level any water source gives a footprint: a well reaches `radius` tiles from its own edge. */
export function waterLevelAt(state: SimState, content: ContentDb, x: number, y: number, w: number, h: number, maxRadius: number): number {
  const grid = state.grid;
  const occupant = grid.layers.occupant;
  const b = state.buildings;
  const x0 = x - maxRadius < 0 ? 0 : x - maxRadius;
  const y0 = y - maxRadius < 0 ? 0 : y - maxRadius;
  const x1 = x + w - 1 + maxRadius >= grid.width ? grid.width - 1 : x + w - 1 + maxRadius;
  const y1 = y + h - 1 + maxRadius >= grid.height ? grid.height - 1 : y + h - 1 + maxRadius;
  let best = 0;
  for (let ty = y0; ty <= y1; ty++) {
    const dy = ty < y ? y - ty : ty >= y + h ? ty - (y + h - 1) : 0;
    for (let tx = x0; tx <= x1; tx++) {
      const id = occupant[ty * grid.width + tx] as number;
      if (id === NO_ENTITY) continue;
      const slot = resolveId(b, id);
      if (slot < 0 || b.ruin[slot] === RUIN_RUBBLE) continue;
      const water = content.buildings[b.kind[slot] as number]?.water;
      if (water === undefined || water === null || water.level <= best) continue;
      const dx = tx < x ? x - tx : tx >= x + w ? tx - (x + w - 1) : 0;
      if ((dx > dy ? dx : dy) <= water.radius) best = water.level;
    }
  }
  return best;
}

/**
 * The water level a house has: the best of what a well gives by its reach and of what carriers
 * bring, which a kind names as `carriedWaterLevel` and which lasts as long as its service does
 * (PRD FR-WATR-02). A lot nobody lives in is brought nothing, unless the kind
 * says `watersEmptyLots`.
 */
export function houseWater(ctx: SimContext, slot: number): number {
  const { state, content } = ctx;
  const b = state.buildings;
  let level = waterLevelAt(state, content, b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number, maxWaterRadius(content));
  const timers = state.serviceUntil;
  for (let k = 0; k < content.buildings.length; k++) {
    const kind = content.buildings[k] as BuildingKindDef;
    if (kind.carriedWaterLevel > level && kind.service >= 0 && (timers.data[slot * timers.width + kind.service] as number) > state.tick) level = kind.carriedWaterLevel;
  }
  return level;
}

/**
 * The distance between two footprints as the water rule counts it (see DISTANCE above): 0
 * when they overlap, 1 when they touch (also by a corner), 2 with one free tile between.
 */
export function footprintDistance(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): number {
  const dx = bx > ax + aw - 1 ? bx - (ax + aw - 1) : ax > bx + bw - 1 ? ax - (bx + bw - 1) : 0;
  const dy = by > ay + ah - 1 ? by - (ay + ah - 1) : ay > by + bh - 1 ? ay - (by + bh - 1) : 0;
  return dx > dy ? dx : dy;
}

/** A rectangle of tiles: north-west corner and size. */
export interface ReachRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * The ground a water source of a kind reaches from a footprint, cut to the valley, or null
 * for a kind that gives no water: every tile within `water.radius` of the footprint. A house
 * gets the water when any tile of its own footprint lies in this rectangle, which is
 * exactly what `waterLevelAt` finds from the house's side.
 */
export function waterReachRect(grid: Grid, kind: BuildingKindDef, x: number, y: number, w: number, h: number): ReachRect | null {
  const water = kind.water;
  if (water === null) return null;
  const x0 = x - water.radius < 0 ? 0 : x - water.radius;
  const y0 = y - water.radius < 0 ? 0 : y - water.radius;
  const x1 = x + w - 1 + water.radius >= grid.width ? grid.width - 1 : x + w - 1 + water.radius;
  const y1 = y + h - 1 + water.radius >= grid.height ? grid.height - 1 : y + h - 1 + water.radius;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Houses (lived in or not, rubble left out) that the water source in a slot reaches. */
export function housesServedBy(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  const water = kindOf(ctx.content, b, slot).water;
  if (water === null || b.ruin[slot] === RUIN_RUBBLE) return 0;
  let served = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(ctx.content, b, i).role !== "house") continue;
    const distance = footprintDistance(
      b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number,
      b.x[i] as number, b.y[i] as number, b.w[i] as number, b.h[i] as number,
    );
    if (distance <= water.radius) served++;
  }
  return served;
}

/** The widest reach of any water source in the content. */
export function maxWaterRadius(content: ContentDb): number {
  let radius = 0;
  for (let i = 0; i < content.buildings.length; i++) {
    const water = content.buildings[i]?.water;
    if (water !== undefined && water !== null && water.radius > radius) radius = water.radius;
  }
  return radius;
}

/** The day a tick lies in, counted from the city's first day. */
export function dayOfTick(content: ContentDb, tick: number): number {
  return (tick / content.calendar.ticksPerDay) | 0;
}

/**
 * True when the site rule of a kind holds for a footprint (PRD FR-PROD-01): one of the
 * resources or terrains it names lies under it or within its distance, diagonals as one step.
 * A kind without a rule may stand anywhere its ground allows.
 */
export function siteFits(state: SimState, kind: BuildingKindDef, x: number, y: number, w: number, h: number): boolean {
  const site = kind.site;
  if (site === null) return true;
  const grid = state.grid;
  const { resource, terrain } = grid.layers;
  const d = site.distance;
  const x1 = x + w - 1 + d >= grid.width ? grid.width - 1 : x + w - 1 + d;
  const y1 = y + h - 1 + d >= grid.height ? grid.height - 1 : y + h - 1 + d;
  for (let ty = y - d < 0 ? 0 : y - d; ty <= y1; ty++) {
    for (let tx = x - d < 0 ? 0 : x - d; tx <= x1; tx++) {
      const t = ty * grid.width + tx;
      const lies = resource[t] as number;
      // The map names what a number of its resource layer means.
      if (lies !== 0 && site.resources.length > 0 && site.resources.indexOf(state.resourceIds[lies - 1] ?? "") >= 0) return true;
      for (let k = 0; k < site.terrain.length; k++) if (site.terrain[k] === terrain[t]) return true;
    }
  }
  return false;
}
