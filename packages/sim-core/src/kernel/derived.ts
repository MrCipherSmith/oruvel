// Derived data: everything the core keeps for speed that can be rebuilt from the state.
// It lives OUTSIDE SimState, is never saved and never hashed, and is rebuilt from scratch
// when a Sim is created or loaded. The derived grid layers (`flood`, `desirability`,
// `region`) sit in the grid next to the stored layers but follow the same rule.
//
// `checkDerived` is the debug check of SIM-M14: it rebuilds each derived layer from
// scratch and compares it with what incremental updates left behind. Scenario tests run
// it after every step; a difference means some change of state forgot its derived data.
import type { ContentDb, MissionDef } from "@rc/content";
import { BUILDING_COLUMN_NAMES } from "../entities/buildings";
import { resolveId } from "../entities/stores";
import type { SlotStore } from "../entities/stores";
import { wideRowSum } from "../entities/tables";
import { WALKER_COLUMN_NAMES, walkerOwner } from "../entities/walkers";
import { DERIVED_LAYER_NAMES, emptyLayerLike } from "../grid/grid";
import type { DerivedLayerName } from "../grid/grid";
import { buildRegions, walkableTerrain } from "../grid/regions";
import { createLandRouter } from "../routing/landroute";
import type { LandRouter } from "../routing/landroute";
import { pathQueueInOrder } from "../routing/queue";
import { buildRoadGraph, createRoadGraph, sameRoadGraph } from "../routing/roadgraph";
import { createRoadRouter } from "../routing/roadroute";
import type { RoadRouter } from "../routing/roadroute";
import { createRouteOut } from "../routing/route";
import type { RouteOut } from "../routing/route";
import { createFamilyRouter } from "../routing/familyroute";
import type { FamilyRouter } from "../routing/familyroute";
import { createTakerSearch } from "../routing/takers";
import type { TakerSearch } from "../routing/takers";
import { stampTrees } from "../systems/mission/trees";
import { buildDesirability } from "../systems/desirability/desirability";
import { buildFloodLayer, restingLevelSteps } from "../systems/flood/flood";
import { floodRulesFor } from "../systems/flood/params";
import type { FloodRules } from "../systems/flood/params";
import { familyProblems } from "../systems/families/family-state";
import { worksProblems } from "../systems/works/works-state";
import { openWaterOf } from "../systems/trade/open-water";
import { WALKER_MIGRATE, onRound } from "../systems/walkers/tasks";
import type { IntArray } from "./hash";
import type { SimState } from "./state";

/**
 * Path requests served per tick, in units: a road request costs 1 unit, a land request
 * DEFAULT_LAND_REQUEST_UNITS. Starting values from a measurement in the development
 * sandbox (not the target Mac) on a 160 x 160 map with a street every fourth row and
 * column (11,200 road tiles, 1,760 junctions): a road request took 0.03 ms on average,
 * a rebuild of the graph about 1 ms, a land request 0.04 ms on open ground and, through a
 * maze of walls, 1.3 ms on average and 9 ms at worst. 16 units keep a tick of road
 * requests near half a millisecond; 12 units for a land request mean at most one of them
 * per tick, with four road requests beside it. With 300 walkers asking at once the last
 * one waits 19 ticks, about two seconds at normal speed.
 * JOIN NOTE: these are rule numbers and belong in content; they are read from
 * `walkers.pathBudgetPerTick` and `walkers.pathLandRequestUnits` when content has them.
 */
export const DEFAULT_PATH_BUDGET = 16;
export const DEFAULT_LAND_REQUEST_UNITS = 12;

export interface Derived {
  /** Flood rules of this content, or null when it carries no flood data. */
  readonly flood: FloodRules | null;
  /** The level step the `flood` layer shows. */
  floodLevelSteps: number;
  /** 1 per terrain index that can be walked on. */
  readonly walkable: Uint8Array;
  /** 1 per tile of water that reaches the edge of the map, or null when nothing here receives boats (systems/trade/open-water.ts). */
  readonly openWater: Uint8Array | null;
  /** Number of regions in the `region` layer. */
  regionCount: number;
  /** Road graph, road version and route cache. */
  readonly roads: RoadRouter;
  readonly land: LandRouter;
  readonly families: FamilyRouter;
  readonly takers: TakerSearch;
  /** Units of path requests served per tick, and the units one land request costs. */
  readonly pathBudget: number;
  readonly landRequestUnits: number;
  /** Units spent by "paths.serve" in the tick it last ran. */
  pathUnitsSpent: number;
  /** Reused output of single searches. */
  readonly route: RouteOut;
  /** Working memory of one entry per tile. */
  readonly stack: Int32Array;
  /** Working memory of one mark per tile; all zero between uses. */
  readonly mark: Uint8Array;
  /** Counts the searches for a taker, so that each builds its field afresh (routing/takers.ts). */
  takerSearches: number;
  /** Lists reused by the searches for a taker. */
  takerTiles: Int32Array;
  takerIds: Int32Array;
}

function positiveInt(value: unknown, fallback: number): number {
  return typeof value === "number" && (value | 0) === value && value >= 1 && value <= 100000 ? value : fallback;
}

/**
 * Builds the derived data of a state from scratch, including the derived grid layers.
 * `mission` is given for a new city and null for a loaded one.
 */
export function createDerived(state: SimState, content: ContentDb, mission: MissionDef | null): Derived {
  const tiles = state.grid.width * state.grid.height;
  const tuning = content.walkers as typeof content.walkers & {
    readonly pathBudgetPerTick?: unknown;
    readonly pathLandRequestUnits?: unknown;
  };
  const pathBudget = positiveInt(tuning.pathBudgetPerTick, DEFAULT_PATH_BUDGET);
  const landUnits = positiveInt(tuning.pathLandRequestUnits, DEFAULT_LAND_REQUEST_UNITS);
  const derived: Derived = {
    flood: floodRulesFor(content, mission, state.lowWaterLevel),
    floodLevelSteps: 0,
    walkable: walkableTerrain(content),
    openWater: openWaterOf(state.grid, content),
    regionCount: 0,
    roads: createRoadRouter(tiles),
    land: createLandRouter(tiles),
    families: createFamilyRouter(tiles),
    takers: createTakerSearch(tiles),
    pathBudget,
    // A request that costs more than the whole budget could never be served.
    landRequestUnits: landUnits > pathBudget ? pathBudget : landUnits,
    pathUnitsSpent: 0,
    route: createRouteOut(),
    stack: new Int32Array(tiles),
    mark: new Uint8Array(tiles),
    takerSearches: 0,
    takerTiles: new Int32Array(64),
    takerIds: new Int32Array(64),
  };
  return derived;
}

/** Rebuilds every derived grid layer of the state from scratch. */
export function rebuildDerivedLayers(state: SimState, derived: Derived, content: ContentDb): void {
  const layers = state.grid.layers;
  derived.floodLevelSteps = restingLevelSteps(state, derived.flood, content.calendar);
  buildFloodLayer(state.grid, derived.flood, derived.floodLevelSteps, layers.flood);
  derived.regionCount = buildRegions(state.grid, derived.walkable, layers.region, derived.stack);
  buildDesirability(state.grid, state.buildings, content, state.works, layers.desirability);
  stampTrees(state, state.grid, layers.desirability);
  derived.roads.roadVersion += 1;
}

function firstDifference(a: IntArray, b: IntArray): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i;
  return -1;
}

function checkStore(store: SlotStore, columnNames: readonly string[], what: string, problems: string[]): void {
  let count = 0;
  let firstFree = store.highWater;
  const bag = store as unknown as Record<string, IntArray>;
  for (let i = 0; i < store.highWater; i++) {
    if (store.alive[i] === 1) {
      count++;
      continue;
    }
    if (i < firstFree) firstFree = i;
    for (let c = 0; c < columnNames.length; c++) {
      const name = columnNames[c] as string;
      if (name !== "gen" && (bag[name] as IntArray)[i] !== 0) problems.push(`${what}: free slot ${String(i)} is not zero in column ${name}`);
    }
  }
  if (count !== store.count) problems.push(`${what}: count is ${String(store.count)}, a recount gives ${String(count)}`);
  if (store.firstFree > firstFree) problems.push(`${what}: a free slot lies below firstFree`);
}

/**
 * The counters a building keeps of walkers that are out for it, and what the side stores
 * hold for slots nobody uses, against a count of the walkers themselves.
 */
function checkCounters(state: SimState, problems: string[]): void {
  const b = state.buildings;
  const w = state.walkers;
  const out = new Int32Array(b.highWater);
  const arriving = new Int32Array(b.highWater);
  for (let i = 0; i < w.highWater; i++) {
    if (w.alive[i] !== 1) {
      if (i < state.routes.keys && (state.routes.length[i] as number) !== 0) problems.push(`routes: free walker slot ${String(i)} has a route`);
      continue;
    }
    const owner = resolveId(b, walkerOwner(w, i));
    if (owner >= 0 && !onRound(w, i)) out[owner] = (out[owner] as number) + 1;
    if (w.state[i] === WALKER_MIGRATE) {
      const target = resolveId(b, (w.targetPlusOne[i] as number) - 1);
      if (target >= 0) arriving[target] = (arriving[target] as number) + (w.amount[i] as number);
    }
  }
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) {
      if (i < state.stock.rows && wideRowSum(state.stock, i) !== 0) problems.push(`stock: free building slot ${String(i)} holds goods`);
      if (i < state.policy.rows && wideRowSum(state.policy, i) !== 0) problems.push(`policy: free building slot ${String(i)} has a policy`);
      if (i < state.serviceUntil.rows && wideRowSum(state.serviceUntil, i) !== 0) problems.push(`serviceUntil: free building slot ${String(i)} has a timer`);
      if (i < state.traces.keys && (state.traces.length[i] as number) !== 0) problems.push(`traces: free building slot ${String(i)} has a trace`);
      continue;
    }
    if (b.walkersOut[i] !== out[i]) problems.push(`buildings: slot ${String(i)} counts ${String(b.walkersOut[i])} walkers out, ${String(out[i])} are`);
    if (b.arriving[i] !== arriving[i]) problems.push(`buildings: slot ${String(i)} expects ${String(b.arriving[i])} people, ${String(arriving[i])} are on the way`);
  }
}

/**
 * The debug check (SIM-M14). Returns one line per problem found; an empty list means that
 * every derived layer equals its rebuild from scratch and the other derived data agrees
 * with the state. It changes nothing.
 */
export function checkDerived(state: SimState, derived: Derived, content: ContentDb): string[] {
  const problems: string[] = [];
  const grid = state.grid;
  const layers = grid.layers;

  const levelSteps = restingLevelSteps(state, derived.flood, content.calendar);
  if (derived.floodLevelSteps !== levelSteps) {
    problems.push(`flood: the layer was made for level step ${String(derived.floodLevelSteps)}, the state gives ${String(levelSteps)}`);
  }
  for (let i = 0; i < DERIVED_LAYER_NAMES.length; i++) {
    const name: DerivedLayerName = DERIVED_LAYER_NAMES[i] as DerivedLayerName;
    const live = layers[name];
    const fresh = emptyLayerLike(live);
    switch (name) {
      case "flood": buildFloodLayer(grid, derived.flood, levelSteps, fresh as Uint8Array); break;
      case "desirability": {
        buildDesirability(grid, state.buildings, content, state.works, fresh as Int16Array);
        stampTrees(state, grid, fresh as Int16Array);
        break;
      }
      case "region": {
        const count = buildRegions(grid, derived.walkable, fresh as Uint16Array, new Int32Array(live.length));
        if (count !== derived.regionCount) problems.push(`region: ${String(derived.regionCount)} regions counted, a rebuild gives ${String(count)}`);
        break;
      }
    }
    const at = firstDifference(live, fresh);
    if (at >= 0) problems.push(`${name}: tile ${String(at)} holds ${String(live[at])}, a rebuild gives ${String(fresh[at])}`);
  }

  // The road graph, if it claims to be current, must equal a fresh build.
  const graph = derived.roads.graph;
  if (graph.version === derived.roads.roadVersion) {
    const fresh = createRoadGraph(layers.road.length);
    buildRoadGraph(fresh, grid, graph.version);
    if (!sameRoadGraph(graph, fresh)) problems.push("roadGraph: the cached graph differs from a rebuild (a change forgot to raise the road version)");
  }

  checkStore(state.buildings, BUILDING_COLUMN_NAMES, "buildings", problems);
  checkStore(state.walkers, WALKER_COLUMN_NAMES, "walkers", problems);
  checkCounters(state, problems);
  problems.push(...familyProblems(state.families, state.buildings));
  problems.push(...worksProblems(state.works, content, state.buildings));
  if (!pathQueueInOrder(state.pathQueue)) problems.push("pathQueue: not in (tick, walker id) order, or a walker asks twice");
  return problems;
}
