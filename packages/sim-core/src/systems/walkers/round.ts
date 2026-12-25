// Read-only answers about the round of a building that sends a patrol walker (a watch post's
// watchman, a stall's vendor): how often it leaves, what holds it at home, and which road
// tiles it can stand on at all. Nothing here is a rule and nothing here writes state: the
// rules are `sendPatrols` and `patrolChoose` (walkers.ts), and these answers say what follows
// from them, for the inspector and the Almanac (FR-TUTR-04, FR-WALK-04).
//
// What follows from the rules:
//   - A walker starts on the building's road tile with `stepBudget` steps. It never turns
//     back while another road tile is open, so every road tile within `stepBudget` road steps
//     can be stood on, and no tile farther away can (the way home is the shortest way).
//   - On each tile it stands on it serves what lies within `serviceRadius` tiles, diagonals
//     counting as one.
//   - A flooded road tile is no road while the water stands on it.
import { RUIN_RUBBLE, buildingWalker } from "../../entities/buildings";
import { idOfSlot, resolveId } from "../../entities/stores";
import { listAt, listLength, wideRowSum } from "../../entities/tables";
import type { SimContext, SimState } from "../../kernel/state";
import { accessTileOf, isWorking, kindOf, staffOf, workersNeededBy } from "../city/rules";
import { onRound } from "./tasks";

/** What keeps a patrol building from sending its walker, in the order the rule asks. */
export type PatrolBlock = "none" | "rubble" | "road" | "hands" | "goods";

export interface PatrolAnswer {
  /** Index into ContentDb.walkers.kinds. */
  readonly walkerKind: number;
  /** Road steps the walker takes before it turns home. */
  readonly stepBudget: number;
  /** Days between two rounds with every hand at work, as the data has it. */
  readonly intervalDays: number;
  /** Days between two rounds with the hands it has now; 0 while it sends nobody. */
  readonly intervalNow: number;
  /** Day changes until the next round may leave; 0 = as soon as the walker is home and nothing blocks it. */
  readonly daysToNext: number;
  /** True while its walker is on the streets. */
  readonly out: boolean;
  readonly block: PatrolBlock;
  /** The road tile the walker starts from, or -1. */
  readonly accessTile: number;
}

/** Patrol walkers of a building that are on the streets now, on the way out or home. */
export function roundsOut(state: SimState, slot: number): number {
  const { buildings, walkers } = state;
  const owner = idOfSlot(buildings, slot) + 1;
  let out = 0;
  for (let w = 0; w < walkers.highWater; w++) if (walkers.alive[w] === 1 && walkers.ownerPlusOne[w] === owner && onRound(walkers, w)) out++;
  return out;
}

/** Days between two rounds of a building that may have several walkers out: the kind's interval shared among them. */
export function sendingInterval(intervalDays: number, places: number): number {
  return places < 2 ? intervalDays : ((intervalDays + places - 1) / places) | 0;
}

/** The interval `sendPatrols` sets after a walker left: longer by the share of hands that is missing. */
export function patrolIntervalWith(intervalDays: number, needed: number, staff: number): number {
  if (needed === 0 || staff >= needed) return intervalDays;
  if (staff <= 0) return 0;
  return ((intervalDays * needed + staff - 1) / staff) | 0;
}

/** The round of the building in a live slot, or null for a kind that sends no patrol walker. */
export function patrolOf(ctx: SimContext, slot: number): PatrolAnswer | null {
  const state = ctx.state;
  const b = state.buildings;
  const kind = kindOf(ctx.content, b, slot);
  const patrol = kind.patrol;
  if (patrol === null) return null;
  const accessTile = accessTileOf(ctx, slot);
  const needed = workersNeededBy(ctx, slot);
  const staff = staffOf(ctx, slot);
  const intervalDays = sendingInterval(patrol.intervalDays, kind.patrolWalkers);
  let block: PatrolBlock = "none";
  if (b.ruin[slot] === RUIN_RUBBLE) block = "rubble";
  else if (accessTile < 0) block = "road";
  else if (!isWorking(ctx, slot)) block = "hands";
  else if (kind.vendor !== null && kind.service < 0 && wideRowSum(state.stock, slot) === 0) block = "goods";
  return {
    walkerKind: patrol.walkerKind,
    stepBudget: patrol.stepBudget,
    intervalDays,
    intervalNow: block === "none" || block === "goods" ? patrolIntervalWith(intervalDays, needed, staff) : 0,
    daysToNext: b.timer[slot] as number,
    out: resolveId(state.walkers, buildingWalker(b, slot)) >= 0 || (kind.patrolWalkers > 1 && roundsOut(state, slot) > 0),
    block,
    accessTile,
  };
}

/**
 * Road steps from a tile along roads a walker can use now (a road that is not under water),
 * for every tile of the map: 0 on the tile itself, -1 where no such road leads. `out` has one
 * entry per tile and `queue` room for as many; returns the number of road tiles reached.
 */
export function roadStepsFrom(ctx: SimContext, from: number, out: Int16Array, queue: Int32Array): number {
  const grid = ctx.state.grid;
  const road = grid.layers.road;
  const flood = grid.layers.flood;
  const width = grid.width;
  const height = grid.height;
  out.fill(-1);
  if (from < 0 || from >= width * height || road[from] === 0 || flood[from] !== 0) return 0;
  let head = 0;
  let tail = 0;
  out[from] = 0;
  queue[tail++] = from;
  while (head < tail) {
    const here = queue[head++] as number;
    const steps = (out[here] as number) + 1;
    // A map is far smaller than 32767 road steps across; the guard keeps the field sound on any map.
    if (steps > 32766) continue;
    const x = here % width;
    const y = (here / width) | 0;
    // North, east, south, west: the order a patrol walker looks around in.
    if (y > 0 && out[here - width] === -1 && road[here - width] !== 0 && flood[here - width] === 0) {
      out[here - width] = steps;
      queue[tail++] = here - width;
    }
    if (x + 1 < width && out[here + 1] === -1 && road[here + 1] !== 0 && flood[here + 1] === 0) {
      out[here + 1] = steps;
      queue[tail++] = here + 1;
    }
    if (y + 1 < height && out[here + width] === -1 && road[here + width] !== 0 && flood[here + width] === 0) {
      out[here + width] = steps;
      queue[tail++] = here + width;
    }
    if (x > 0 && out[here - 1] === -1 && road[here - 1] !== 0 && flood[here - 1] === 0) {
      out[here - 1] = steps;
      queue[tail++] = here - 1;
    }
  }
  return tail;
}

/**
 * The fewest road steps at which a walker of a field of steps stands within `radius` tiles
 * of a footprint (diagonals count as one), or -1 when no reached road tile lies that near.
 */
export function stepsToFootprint(steps: Int16Array, width: number, height: number, x: number, y: number, w: number, h: number, radius: number): number {
  const x0 = x - radius < 0 ? 0 : x - radius;
  const y0 = y - radius < 0 ? 0 : y - radius;
  const x1 = x + w - 1 + radius >= width ? width - 1 : x + w - 1 + radius;
  const y1 = y + h - 1 + radius >= height ? height - 1 : y + h - 1 + radius;
  let best = -1;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const at = steps[ty * width + tx] as number;
      if (at >= 0 && (best < 0 || at < best)) best = at;
    }
  }
  return best;
}

/** One lived-in house, as the rounds of a building meet it (`housesOnRounds`). */
export interface RoundHouse {
  readonly building: number;
  /**
   * How many of the rounds kept in the building's trace (the one under way included) came within
   * the service radius of the house, and the latest of them, counted back from the newest: 0 is
   * the newest, -1 none.
   */
  readonly passed: number;
  readonly latest: number;
  /** Fewest road steps from the building's road tile at which its walker serves the house; -1 when no road leads that near. */
  readonly steps: number;
  /** True when the step budget reaches that far: the walker can come by, though a draw at a crossing decides when. */
  readonly inReach: boolean;
}

/**
 * Every lived-in house of the town as the rounds of the building in a live slot meet it, from the
 * tiles its walkers really stood on (`state.traces`) and the roads as they are now; empty for a
 * kind that sends no patrol walker. `steps` is the field of `roadStepsFrom` for its road tile.
 */
export function housesOnRounds(ctx: SimContext, slot: number, steps: Int16Array): RoundHouse[] {
  const { buildings: b, traces, grid } = ctx.state;
  const patrol = kindOf(ctx.content, b, slot).patrol;
  if (patrol === null) return [];
  const radius = ctx.content.walkers.serviceRadius;
  const length = listLength(traces, slot);
  let rounds = 0;
  for (let k = 0; k < length; k++) if (listAt(traces, slot, k) === -1) rounds++;
  const out: RoundHouse[] = [];
  for (let house = 0; house < b.highWater; house++) {
    if (b.alive[house] !== 1 || b.ruin[house] === RUIN_RUBBLE || b.residents[house] === 0 || kindOf(ctx.content, b, house).role !== "house") continue;
    const x0 = (b.x[house] as number) - radius;
    const y0 = (b.y[house] as number) - radius;
    const x1 = (b.x[house] as number) + (b.w[house] as number) - 1 + radius;
    const y1 = (b.y[house] as number) + (b.h[house] as number) - 1 + radius;
    let round = -1;
    let passed = 0;
    let last = -1;
    for (let k = 0; k < length; k++) {
      const tile = listAt(traces, slot, k);
      if (tile === -1) {
        round++;
        continue;
      }
      if (last === round) continue;
      const x = tile % grid.width;
      const y = (tile / grid.width) | 0;
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      last = round;
      passed++;
    }
    const near = stepsToFootprint(
      steps, grid.width, grid.height, b.x[house] as number, b.y[house] as number, b.w[house] as number, b.h[house] as number, radius,
    );
    out.push({ building: idOfSlot(b, house), passed, latest: last < 0 ? -1 : rounds - 1 - last, steps: near, inReach: near >= 0 && near <= patrol.stepBudget });
  }
  return out;
}
