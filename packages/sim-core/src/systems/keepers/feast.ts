// The third of a Keeper's three questions (PRD 7.7, FR-RELG-07 and 08; decisions D_keepers, D_keepers_feast; docs/planning/keepers.md,
// 2.6): was there a feast?
//
// THE ORDER ("holdFeast") is paid at once and whole: rings and food for every started hundred residents, `leastHundreds` at least. The
// food leaves the stores, the most plentiful kind first. The purse has to hold the price: no feast is paid from debt. It asks for
// no hands, and the shrine needs none, so that a feast can answer for a shrine that stands empty in a year of hard work.
// One feast at a time, whoever it is for. Everything that could forbid it is looked at before anything is taken, by one function that the page
// asks as well (`checkHoldFeast`).
//
// THE WAY. After `prepDays` days the procession, one walker of the rules, sets out at the shrine that is nearest by road to a feast place of the
// Keeper: a road tile by the water, or the door of a building of a kind. By the water is near the river or near ground under flood: in the
// months of the flood the bank is where the water ends. The place is looked for when it sets out, because roads and water have changed since. It stands
// there `standDays` days, the day of arriving counted, and goes home to the nearest shrine.
//
// WHAT COUNTS. The feast is held in the tick in which the procession arrives. IT WAS PAID FOR, SO IT ALWAYS COUNTS: where the road is cut, no
// place is left or the shrine is gone by then, it is held where the way ends, or in the town on the day it would have set out.
// `feasted` then answers the Keeper's next day, whether there is a shrine or not.
//
// THE MOOD is higher by `mood` for `moodDays` days from the last feast on. A second one begins the days anew and adds nothing on top.
//
// THE RINGS are kept in the Keeper's row and not in the ledger: its lines are hashed in every town, those without Keepers too. The view puts them
// beside the others (`feastRings` in feasts-past.ts, with all that is read of feasts gone by).
//
// A town that is lost, or that the steward leaves, holds no feast any more. Nothing here is drawn by lot.
import type { FeastDef, KeeperDef } from "@rc/content";
import type { HoldFeastCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { neighbour } from "../../routing/roadgraph";
import { MODE_ROAD } from "../../routing/route";
import { fail } from "../build/build";
import type { Failure } from "../build/build";
import { despawnWalker, spawnWalker } from "../city/entities";
import { accessTileOf, dayOfTick, kindOf } from "../city/rules";
import { BOOK_USED } from "../goods/book";
import { MISSION_LOST, MISSION_MOVED_ON, residentsOf, unitsInStores } from "../mission/mission";
import { takeFromStores } from "../mission/visitors";
import { WALKER_FEAST, WALKER_FEAST_BACK, WALKER_STAND, sendOnRoute } from "../walkers/tasks";
import { FEAST_HOMEWARD, FEAST_NONE, FEAST_PREPARING, FEAST_STANDING, FEAST_WALKING } from "./keeper-state";
import type { KeeperRow } from "./keeper-state";
import { arrivedAs, keeperOfShrine } from "./offering";
import { keeperOf } from "./tended";

const rulesOf = (ctx: SimContext): FeastDef => (ctx.content.keepers as NonNullable<SimContext["content"]["keepers"]>).feast;

// ----------------------------------------------------------------------------- the price

export interface FeastPrice { readonly rings: number; readonly food: number }

/** What a feast costs a town of so many residents. */
export function priceFor(def: FeastDef, residents: number): FeastPrice {
  const started = ((residents + 99) / 100) | 0;
  const hundreds = started < def.leastHundreds ? def.leastHundreds : started;
  return { rings: hundreds * def.ringsPerHundred, food: hundreds * def.foodPerHundred };
}

export const feastPrice = (ctx: SimContext): FeastPrice => priceFor(rulesOf(ctx), residentsOf(ctx.state));

/** Takes so many units of food out of the stores, the most plentiful kind first. The caller has made sure that they are there. */
function takeFood(ctx: SimContext, units: number): void {
  const { goods } = ctx.content;
  let left = units;
  while (left > 0) {
    let good = -1;
    let most = 0;
    for (let g = 0; g < goods.length; g++) {
      const held = goods[g]?.category === "food" ? unitsInStores(ctx, g) : 0;
      if (held > most) {
        most = held;
        good = g;
      }
    }
    if (good < 0) return;
    const taken = most < left ? most : left;
    takeFromStores(ctx, good, taken, BOOK_USED);
    left -= taken;
  }
}

// ------------------------------------------------------------------------------- the way

/** Scratch of `nearest`: the tiles in the order in which they were reached, and for each how it was. */
let queue = new Int32Array(0);
let steps = new Int32Array(0);
let origin = new Int32Array(0);

export interface FeastWay {
  /** The road tile where it begins and the one where it ends, and the steps between them. */
  readonly from: number;
  readonly to: number;
  readonly steps: number;
}

/** The shortest way over usable roads from any of some tiles to a tile that will do, or null. Among equals the one from the earlier start wins. */
function nearest(ctx: SimContext, starts: readonly number[], isGoal: (tile: number) => boolean): FeastWay | null {
  const { grid } = ctx.state;
  const { road, flood } = grid.layers;
  const tiles = grid.width * grid.height;
  if (queue.length < tiles) {
    queue = new Int32Array(tiles);
    steps = new Int32Array(tiles);
    origin = new Int32Array(tiles);
  }
  steps.fill(-1);
  let tail = 0;
  const reach = (tile: number, count: number, from: number): void => {
    if (tile < 0 || steps[tile] !== -1 || road[tile] === 0 || flood[tile] !== 0) return;
    steps[tile] = count;
    origin[tile] = from;
    queue[tail++] = tile;
  };
  for (let i = 0; i < starts.length; i++) reach(starts[i] as number, 0, starts[i] as number);
  for (let head = 0; head < tail; head++) {
    const tile = queue[head] as number;
    if (isGoal(tile)) return { from: origin[tile] as number, to: tile, steps: steps[tile] as number };
    for (let d = 0; d < 4; d++) reach(neighbour(grid.width, grid.height, tile, d), (steps[tile] as number) + 1, origin[tile] as number);
  }
  return null;
}

/** The doors of the shrines of a Keeper, those with a usable road. `standing` counts all of them. */
function shrineDoors(ctx: SimContext, row: KeeperRow): { doors: number[]; standing: number } {
  const doors: number[] = [];
  let standing = 0;
  for (let i = 0; i < ctx.state.buildings.highWater; i++) {
    if (keeperOfShrine(ctx, i) !== row) continue;
    standing++;
    const door = accessTileOf(ctx, i);
    if (door >= 0) doors.push(door);
  }
  return { doors, standing };
}

/** True for a usable road tile with the river or ground under flood within `reach` tiles. */
function byTheWater(ctx: SimContext, tile: number, river: number, reach: number): boolean {
  const { width, height, layers } = ctx.state.grid;
  if (layers.road[tile] === 0 || layers.flood[tile] !== 0) return false;
  const x = tile % width;
  const y = (tile / width) | 0;
  for (let ty = y < reach ? 0 : y - reach; ty <= y + reach && ty < height; ty++) {
    for (let tx = x < reach ? 0 : x - reach; tx <= x + reach && tx < width; tx++) {
      const t = ty * width + tx;
      if (layers.terrain[t] === river || layers.flood[t] !== 0) return true;
    }
  }
  return false;
}

/** The test for a feast place of a Keeper, and whether the town has one at all, reached or not. */
function placesOf(ctx: SimContext, { feastPlace: place }: KeeperDef): { isPlace: (tile: number) => boolean; any: boolean } {
  const { state, content } = ctx;
  if (place.at === "water") {
    const isPlace = (tile: number): boolean => byTheWater(ctx, tile, place.terrain, place.reach);
    let any = false;
    for (let t = 0; t < state.grid.width * state.grid.height && !any; t++) any = isPlace(t);
    return { isPlace, any };
  }
  const b = state.buildings;
  const doors: number[] = [];
  let any = false;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i) !== content.buildings[place.building]) continue;
    any = true;
    const door = accessTileOf(ctx, i);
    if (door >= 0) doors.push(door);
  }
  return { isPlace: (tile) => doors.includes(tile), any };
}

/** The way a procession of a Keeper would take now, or null. */
export function feastWay(ctx: SimContext, row: KeeperRow): FeastWay | null {
  return nearest(ctx, shrineDoors(ctx, row).doors, placesOf(ctx, keeperOf(ctx, row)).isPlace);
}

/**
 * The last day on which a feast can be ordered so that it is held before the first tick of `day`, by the way as it is now. An answer to the way
 * is given in the tick after it was asked for, and one more is left over.
 */
export function lastDayFor(ctx: SimContext, way: FeastWay, day: number): number {
  const { calendar, walkers } = ctx.content;
  const walked = way.steps * walkers.ticksPerTile + 2;
  return day - rulesOf(ctx).prepDays - (((walked + calendar.ticksPerDay - 1) / calendar.ticksPerDay) | 0);
}

// ------------------------------------------------------------------------------ the order

/** The Keeper whose feast is being prepared or held, or null. */
export function feastRunning(rows: readonly KeeperRow[]): KeeperRow | null {
  for (let i = 0; i < rows.length; i++) if (rows[i]?.feastStage !== FEAST_NONE) return rows[i] as KeeperRow;
  return null;
}

/** Why "holdFeast" for a Keeper would be refused, or null. The view asks the same. */
export function checkHoldFeast(ctx: SimContext, keeper: string): Failure | null {
  const { state } = ctx;
  const row = arrivedAs(ctx, keeper);
  if (row === null || state.missionStatus === MISSION_MOVED_ON) return fail("reject.keepers.notHere", -1, -1);
  if (feastRunning(state.keepers) !== null) return fail("reject.feast.running", -1, -1);
  const { doors, standing } = shrineDoors(ctx, row);
  if (standing === 0) return fail("reject.feast.noShrine", -1, -1);
  const { isPlace, any } = placesOf(ctx, keeperOf(ctx, row));
  if (!any) return fail("reject.feast.noPlace", -1, -1);
  if (nearest(ctx, doors, isPlace) === null) return fail("reject.feast.noRoute", -1, -1);
  const price = feastPrice(ctx);
  if (state.funds < price.rings) return fail("reject.funds.short", -1, -1);
  return unitsInStores(ctx, -1) < price.food ? fail("reject.feast.food", -1, -1) : null;
}

/** "holdFeast": see THE ORDER. */
export function holdFeast(ctx: SimContext, cmd: HoldFeastCommand): Failure | null {
  const refused = checkHoldFeast(ctx, cmd.keeper);
  if (refused !== null) return refused;
  const { state, content } = ctx;
  const row = arrivedAs(ctx, cmd.keeper) as KeeperRow;
  const { rings, food } = feastPrice(ctx);
  state.funds -= rings;
  row.feastRings += rings;
  takeFood(ctx, food);
  const day = dayOfTick(content, state.tick) + rulesOf(ctx).prepDays;
  row.feastStage = FEAST_PREPARING;
  row.feastDay = day + 1;
  ctx.events.push({ kind: "feastSet", keeper: row.keeper, rings, food, day });
  return null;
}

// ----------------------------------------------------------------------------- the feast

function over(row: KeeperRow): void {
  row.feastStage = FEAST_NONE;
  row.feastDay = 0;
  row.feastWalker = 0;
  row.feastPlace = 0;
}

/** From now on the feast counts (WHAT COUNTS). */
function held(ctx: SimContext, row: KeeperRow, reached: boolean, tile: number): void {
  row.feasted = 1;
  row.heldBefore = row.heldDay;
  row.heldDay = dayOfTick(ctx.content, ctx.state.tick) + 1;
  ctx.events.push({ kind: "feastHeld", keeper: row.keeper, reached, tile });
}

/** The procession turns for the nearest shrine; with none in reach it goes its separate ways. */
function goHome(ctx: SimContext, row: KeeperRow, walker: number): void {
  const { walkers } = ctx.state;
  const { doors } = shrineDoors(ctx, row);
  const way = nearest(ctx, [walkers.fromTile[walker] as number], (tile) => doors.includes(tile));
  row.feastDay = 0;
  row.feastPlace = 0;
  if (way === null) {
    despawnWalker(ctx, walker);
    over(row);
    return;
  }
  row.feastStage = FEAST_HOMEWARD;
  walkers.state[walker] = WALKER_FEAST_BACK;
  sendOnRoute(ctx, walker, way.to, MODE_ROAD);
}

/** The way of a procession has ended: at its place, or, with `reached` false, where the road is cut. */
export function feastReached(ctx: SimContext, walker: number, reached: boolean): void {
  const { state, content } = ctx;
  const row = feastRunning(state.keepers);
  if (row === null || row.feastWalker !== idOfSlot(state.walkers, walker) + 1) {
    despawnWalker(ctx, walker);
    return;
  }
  held(ctx, row, reached, state.walkers.fromTile[walker] as number);
  if (!reached) {
    goHome(ctx, row, walker);
    return;
  }
  row.feastStage = FEAST_STANDING;
  row.feastDay = dayOfTick(content, state.tick) + rulesOf(ctx).standDays + 1;
  state.walkers.state[walker] = WALKER_STAND;
  state.walkers.routePos[walker] = 0;
}

function setOut(ctx: SimContext, row: KeeperRow): void {
  const { state } = ctx;
  const way = feastWay(ctx, row);
  const walker = way === null ? -1 : spawnWalker(ctx, rulesOf(ctx).walker, NO_ENTITY, way.from, 0);
  if (way === null || walker < 0) {
    // Nowhere to go: the town feasts at the shrine, or in the streets.
    held(ctx, row, false, shrineDoors(ctx, row).doors[0] ?? -1);
    over(row);
    return;
  }
  row.feastStage = FEAST_WALKING;
  row.feastDay = 0;
  row.feastWalker = idOfSlot(state.walkers, walker) + 1;
  row.feastPlace = way.to + 1;
  state.walkers.state[walker] = WALKER_FEAST;
  sendOnRoute(ctx, walker, way.to, MODE_ROAD);
  ctx.events.push({ kind: "feastSetOut", keeper: row.keeper, id: row.feastWalker - 1 });
}

/** "keepers.day": see the header. */
function feastDay(ctx: SimContext): void {
  const { state, content } = ctx;
  const row = feastRunning(state.keepers);
  if (row === null) return;
  const walker = row.feastWalker === 0 ? -1 : resolveId(state.walkers, row.feastWalker - 1);
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) {
    if (walker >= 0) despawnWalker(ctx, walker);
    over(row);
    return;
  }
  const due = row.feastDay > 0 && dayOfTick(content, state.tick) + 1 >= row.feastDay;
  if (row.feastStage === FEAST_PREPARING) {
    if (due) setOut(ctx, row);
  } else if (walker < 0) {
    over(row);
  } else if (row.feastStage === FEAST_STANDING && due) {
    goHome(ctx, row, walker);
  }
}

export const keepersDaySystem: SystemDef<SimContext> = { id: "keepers.day", cadence: "daily", staggered: false, run: feastDay };
