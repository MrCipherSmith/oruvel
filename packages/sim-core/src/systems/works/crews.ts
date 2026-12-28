// Work crews (PRD FR-MONU-02 to 05, 10; decision D_works). "works.day" runs once a day, right after the hands were shared out.
//
// A LODGE has a crew for every `crew.size` hands it was given, its own crews first and the seasonal ones behind them
// (seasonal.ts). A crew walks to the open site and works there shift by shift: `shiftDays` of work give one unit of labour, and
// `wayDays` later the next shift begins. It is one walker on the streets; its number in the lodge stands in `stepsLeft`, the days
// of its shift in the lodge's row. A crew whose hands were taken away ends its shift and goes home.
//
// TRADES. Only a crew of the stage's trade adds labour. A crew follows the site, or has the trade the steward named; to learn
// another takes it `retrainDays` in the lodge. The first trade costs nothing. Field hands do what the stage needs, under the lodge's people.
//
// BLOCKS. A Lift crew works while the site has blocks to raise, and fetches one from the nearest block yard while the
// share of blocks there and on the way is no more than the share of labour done. One block a haul, at `sledgePercent` of a walker's
// pace. A block that finds no site any more is carried to the nearest yard like any other load.
//
// A STAGE is done when material and labour are both whole: the material is used up, the next stage begins.
import type { StageDef, Trade, WorksDef } from "@rc/content";
import { TRADES } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { idOfSlot, resolveId } from "../../entities/stores";
import { mulDiv } from "../../kernel/fixed";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { routeOnRoads } from "../../routing/roadroute";
import { MODE_ROAD, ROUTE_FOUND } from "../../routing/route";
import { despawnWalker, spawnWalker } from "../city/entities";
import { accessTileOf, dayOfTick, hasRoadAccess, isSwitchedOff, isWorking, kindOf, openSite, staffOf } from "../city/rules";
import { stampDesirability } from "../desirability/desirability";
import { BOOK_USED, enter } from "../goods/book";
import { anyWay, homeDoor, lastSearchTile, nearestBuilding, nearestDoor, underWayTo } from "../goods/cartage";
import { unitsHeld } from "../goods/production";
import { WALKER_CREW, WALKER_CREW_BACK, WALKER_FETCH, WALKER_HAUL, WALKER_WORK, sendOnRoute } from "../walkers/tasks";
import { fieldsCall, ownCrews } from "./seasonal";
import { labourAllowed, materialsAt, siteRoom, stageOf } from "./site";
import { forgetSilt } from "./silt";
import { reservesDay } from "./reserve";
import { lowYearDay } from "./low-year";
import { boonNow } from "../keepers/boons";
import { thinPairDay } from "./thin-pair";
import { tellOfFieldHands } from "./notices";
import {
  COL_EXTRA, COL_FIELDS_LAST, COL_LABOUR, COL_LEARN, COL_ORDER, COL_PAUSED, COL_SHIFT, COL_STAGE, COL_TRADE, COL_TRADES, rowOf, setRow,
} from "./works-state";

const rulesOf = (ctx: SimContext): WorksDef => ctx.content.works as WorksDef;
const codeOf = (trade: Trade): number => TRADES.indexOf(trade) + 1;

/** True when a crew has all its hands today. */
export function crewReady(ctx: SimContext, slot: number, crew: number): boolean {
  const { crewSize } = rulesOf(ctx);
  const staff = staffOf(ctx, slot);
  const own = ownCrews(ctx, slot);
  const led = rowOf(ctx.state.works, slot, COL_EXTRA) * crewSize;
  if (crew >= own) return (crew - own + 1) * crewSize <= (led < staff ? led : staff);
  return (crew + 1) * crewSize <= staff - led;
}

/** True when a crew has the trade of a stage and is not learning. */
export function knowsTrade(ctx: SimContext, slot: number, crew: number, stage: StageDef): boolean {
  const { works } = ctx.state;
  if (crew >= ownCrews(ctx, slot)) return stage.trade !== "finish";
  return rowOf(works, slot, COL_LEARN + crew) === 0 && rowOf(works, slot, COL_TRADE + crew) === codeOf(stage.trade);
}

/** Walkers that do one of two tasks for a building they are sent to (-1: for any). `except`: a walker that is not counted. */
function sentTo(ctx: SimContext, slot: number, taskA: number, taskB: number, except: number): number {
  const { walkers, buildings } = ctx.state;
  const target = slot < 0 ? 0 : idOfSlot(buildings, slot) + 1;
  let count = 0;
  for (let w = 0; w < walkers.highWater; w++) {
    if (w === except || walkers.alive[w] !== 1 || (walkers.state[w] !== taskA && walkers.state[w] !== taskB)) continue;
    if (slot < 0 || walkers.targetPlusOne[w] === target) count += 1;
  }
  return count;
}

/** The block the running stage still needs brought, as a good index, or -1; `coming` are the crews already on the way to a yard for one. */
function blockNeeded(ctx: SimContext, site: number, stage: StageDef, except: number): number {
  for (let i = 0; i < stage.materials.length; i++) {
    const { good } = stage.materials[i] as StageDef["materials"][number];
    if (ctx.content.goods[good]?.category !== "block") continue;
    if (siteRoom(ctx, site, good) - underWayTo(ctx, site, good) - sentTo(ctx, -1, WALKER_FETCH, WALKER_FETCH, except) > 0) return good;
  }
  return -1;
}

/** The nearest block yard with a block nobody is on the way for, however far it is, or -1. */
function yardWith(ctx: SimContext, from: number, good: number): number {
  return nearestBuilding(ctx, from, -1, (slot, kind) => kind.storage !== null && unitsHeld(ctx, slot, good) > sentTo(ctx, slot, WALKER_FETCH, WALKER_FETCH, -1), isWorking, anyWay(ctx));
}

/** What a crew that stands on a road tile should do for the site next: work (WALKER_WORK), fetch a block (WALKER_FETCH, with the yard in `yard` and its road tile in `door`), or nothing (0). */
const next = { yard: -1, door: -1 };
function nextTask(ctx: SimContext, site: number, stage: StageDef, from: number, walker: number): number {
  const labour = rowOf(ctx.state.works, site, COL_LABOUR);
  const busy = sentTo(ctx, site, WALKER_CREW, WALKER_WORK, walker);
  const canWork = labourAllowed(ctx, site, stage) - labour - busy > 0;
  const good = stage.trade === "lift" ? blockNeeded(ctx, site, stage, walker) : -1;
  if (good < 0) return canWork ? WALKER_WORK : 0;
  const { held, needed } = materialsAt(ctx, site, stage);
  const coming = held + underWayTo(ctx, site, good) + sentTo(ctx, -1, WALKER_FETCH, WALKER_FETCH, walker);
  if (canWork && coming * stage.labour > (labour + busy) * needed) return WALKER_WORK;
  const yard = yardWith(ctx, from, good);
  if (yard < 0) return canWork ? WALKER_WORK : 0;
  next.yard = yard;
  next.door = lastSearchTile();
  return WALKER_FETCH;
}

function sendHome(ctx: SimContext, walker: number): void {
  const { walkers, buildings } = ctx.state;
  const owner = resolveId(buildings, (walkers.ownerPlusOne[walker] as number) - 1);
  const home = owner < 0 ? -1 : homeDoor(ctx, owner, walkers.fromTile[walker] as number);
  if (home < 0) {
    despawnWalker(ctx, walker);
    return;
  }
  walkers.state[walker] = WALKER_CREW_BACK;
  walkers.targetPlusOne[walker] = 0;
  sendOnRoute(ctx, walker, home, MODE_ROAD);
}

function sendTo(ctx: SimContext, walker: number, task: number, building: number, door: number): void {
  const { walkers, buildings } = ctx.state;
  walkers.state[walker] = task;
  walkers.targetPlusOne[walker] = idOfSlot(buildings, building) + 1;
  sendOnRoute(ctx, walker, door, MODE_ROAD);
}

/** Puts a block on the sledge of a crew at a building that holds one, and sends it to the site. */
function haul(ctx: SimContext, walker: number, from: number, good: number, site: number): void {
  const { walkers, stock } = ctx.state;
  const cell = from * stock.width + good;
  stock.data[cell] = (stock.data[cell] as number) - 1;
  walkers.goodPlusOne[walker] = good + 1;
  walkers.amount[walker] = 1;
  sendTo(ctx, walker, WALKER_HAUL, site, nearestDoor(ctx, site, walkers.fromTile[walker] as number));
}

/** A crew reached the end of its way (systems/walkers/walkers.ts). False when it has a block and no site for it: the walker's own rules then find a place. */
export function crewArrives(ctx: SimContext, walker: number): boolean {
  const { walkers, buildings, works, stock } = ctx.state;
  const owner = resolveId(buildings, (walkers.ownerPlusOne[walker] as number) - 1);
  const target = resolveId(buildings, (walkers.targetPlusOne[walker] as number) - 1);
  if (walkers.state[walker] === WALKER_FETCH) {
    const site = openSite(ctx);
    const stage = site < 0 ? null : stageOf(ctx, site);
    const good = stage === null ? -1 : blockNeeded(ctx, site, stage, walker);
    if (owner >= 0 && target >= 0 && good >= 0 && isWorking(ctx, target) && unitsHeld(ctx, target, good) > 0) haul(ctx, walker, target, good, site);
    else sendHome(ctx, walker);
    return true;
  }
  if (walkers.state[walker] === WALKER_HAUL) {
    const good = (walkers.goodPlusOne[walker] as number) - 1;
    const amount = walkers.amount[walker] as number;
    if (target < 0 || siteRoom(ctx, target, good) < amount) return false;
    const cell = target * stock.width + good;
    stock.data[cell] = (stock.data[cell] as number) + amount;
    walkers.goodPlusOne[walker] = 0;
    walkers.amount[walker] = 0;
  }
  if (owner < 0 || target < 0 || stageOf(ctx, target) === null) {
    sendHome(ctx, walker);
    return true;
  }
  walkers.state[walker] = WALKER_WORK;
  walkers.routePos[walker] = 0;
  setRow(works, owner, COL_SHIFT + (walkers.stepsLeft[walker] as number), 0);
  return true;
}

/** One day of a crew that stands at a site. */
function workDay(ctx: SimContext, walker: number, site: number, calling: boolean): void {
  const { walkers, buildings, works } = ctx.state;
  const rules = rulesOf(ctx);
  const owner = resolveId(buildings, (walkers.ownerPlusOne[walker] as number) - 1);
  if (owner < 0) {
    despawnWalker(ctx, walker);
    return;
  }
  const crew = walkers.stepsLeft[walker] as number;
  const column = COL_SHIFT + crew;
  const target = resolveId(buildings, (walkers.targetPlusOne[walker] as number) - 1);
  const stage = target < 0 ? null : stageOf(ctx, target);
  const shift = rowOf(works, owner, column);
  if (stage !== null && shift > 0 && shift < rules.shiftDays && rowOf(works, target, COL_PAUSED) === 0) {
    setRow(works, owner, column, shift + 1);
    if (shift + 1 === rules.shiftDays) addLabour(ctx, target, stage, owner, crew);
    return;
  }
  if (stage !== null && shift >= rules.shiftDays && shift < rules.shiftDays + rules.wayDays) {
    setRow(works, owner, column, shift + 1);
    return;
  }
  setRow(works, owner, column, 0);
  const recalled = crew >= ownCrews(ctx, owner) && calling && rowOf(works, owner, COL_FIELDS_LAST) === 0;
  if (stage === null || target !== site || recalled || !crewReady(ctx, owner, crew) || !knowsTrade(ctx, owner, crew, stage)) {
    sendHome(ctx, walker);
    return;
  }
  const task = nextTask(ctx, site, stage, walkers.fromTile[walker] as number, walker);
  if (task === WALKER_WORK) {
    setRow(works, owner, column, 1);
    if (rules.shiftDays === 1) addLabour(ctx, target, stage, owner, crew);
  } else if (task === WALKER_FETCH) sendTo(ctx, walker, WALKER_FETCH, next.yard, next.door);
  else sendHome(ctx, walker);
}

/** A crew ended a shift. One that began it in a stage that is done by now, of another trade, adds nothing. */
function addLabour(ctx: SimContext, site: number, stage: StageDef, lodge: number, crew: number): void {
  const { works } = ctx.state;
  const labour = rowOf(works, site, COL_LABOUR);
  if (labour >= labourAllowed(ctx, site, stage) || !knowsTrade(ctx, lodge, crew, stage)) return;
  // A Keeper's share of the crews' labour (D_nehiru): of every 100 + p units of a stage p come as a gift, with the shift before them, so
  // that nothing has to be remembered. The material still bounds what is done.
  const percent = boonNow(ctx, "crews");
  const gift = percent > 0 && labour + 2 <= labourAllowed(ctx, site, stage) && mulDiv(labour + 2, percent, 100 + percent) > mulDiv(labour + 1, percent, 100 + percent);
  setRow(works, site, COL_LABOUR, labour + (gift ? 2 : 1));
}

/** The crews of a lodge that are at home learn a trade. */
function learn(ctx: SimContext, slot: number, stage: StageDef | null, out: number): void {
  const { works } = ctx.state;
  const named = rowOf(works, slot, COL_TRADES) === 1;
  for (let crew = 0; crew < ownCrews(ctx, slot); crew++) {
    const left = rowOf(works, slot, COL_LEARN + crew);
    if (left > 0) setRow(works, slot, COL_LEARN + crew, left - 1);
    const has = rowOf(works, slot, COL_TRADE + crew);
    const wanted = named ? rowOf(works, slot, COL_ORDER + crew) : stage === null ? has : codeOf(stage.trade);
    if (wanted === has || wanted === 0 || ((out >> crew) & 1) === 1) continue;
    setRow(works, slot, COL_TRADE + crew, wanted);
    setRow(works, slot, COL_LEARN + crew, has === 0 ? 0 : rulesOf(ctx).retrainDays);
  }
}

/** The crews of a lodge that are out, as bits by their numbers. */
export function crewsOut(ctx: SimContext, slot: number): number {
  const { walkers, buildings } = ctx.state;
  const owner = idOfSlot(buildings, slot) + 1;
  let out = 0;
  for (let w = 0; w < walkers.highWater; w++) if (walkers.alive[w] === 1 && walkers.ownerPlusOne[w] === owner) out |= 1 << (walkers.stepsLeft[w] as number);
  return out;
}

function sendCrews(ctx: SimContext, slot: number, site: number, stage: StageDef, out: number, calling: boolean): void {
  const { state, derived } = ctx;
  const { buildings: b, works } = state;
  const rules = rulesOf(ctx);
  const from = accessTileOf(ctx, slot);
  if (from < 0) return;
  const own = ownCrews(ctx, slot);
  const kept = rowOf(works, slot, COL_FIELDS_LAST) === 1;
  const crews = own + rowOf(works, slot, COL_EXTRA);
  for (let crew = 0; crew < crews; crew++) {
    if (((out >> crew) & 1) === 1 || !crewReady(ctx, slot, crew) || !knowsTrade(ctx, slot, crew, stage) || (crew >= own && calling && !kept)) continue;
    const door = nearestDoor(ctx, site, from);
    if (routeOnRoads(derived.roads, state.grid, from, door, derived.route, false) !== ROUTE_FOUND) return;
    // A block that came to the lodge because it had nowhere else to go.
    const block = stage.trade === "lift" ? blockNeeded(ctx, site, stage, -1) : -1;
    const here = block >= 0 && unitsHeld(ctx, slot, block) > 0;
    const task = here ? WALKER_HAUL : nextTask(ctx, site, stage, from, -1);
    if (task === 0) return;
    const walker = spawnWalker(ctx, rules.crewWalker, idOfSlot(b, slot), from, crew);
    if (walker < 0) return;
    b.walkersOut[slot] = (b.walkersOut[slot] as number) + 1;
    setRow(works, slot, COL_SHIFT + crew, 0);
    if (here) haul(ctx, walker, slot, block, site);
    else if (task === WALKER_FETCH) sendTo(ctx, walker, WALKER_FETCH, next.yard, next.door);
    else sendTo(ctx, walker, WALKER_CREW, site, door);
  }
}

/** Ends the stage of every site that has all it needs. */
function closeStages(ctx: SimContext): void {
  const { state, content } = ctx;
  const { buildings: b, works, stock } = state;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const stage = stageOf(ctx, i);
    if (stage === null || rowOf(works, i, COL_LABOUR) < stage.labour) continue;
    const { held, needed } = materialsAt(ctx, i, stage);
    if (held < needed) continue;
    for (let k = 0; k < stage.materials.length; k++) {
      const { good, units } = stage.materials[k] as StageDef["materials"][number];
      const cell = i * stock.width + good;
      stock.data[cell] = (stock.data[cell] as number) - units;
      enter(ctx, BOOK_USED, good, units);
    }
    const done = rowOf(works, i, COL_STAGE) + 1;
    setRow(works, i, COL_STAGE, done);
    setRow(works, i, COL_LABOUR, 0);
    const kind = kindOf(content, b, i);
    const complete = done === kind.monument?.stages.length;
    if (complete) stampDesirability(state.grid, state.grid.layers.desirability, kind, b.x[i] as number, b.y[i] as number, b.w[i] as number, b.h[i] as number, 1);
    const first = works.firstStageDay === 0;
    works.lastStageDay = dayOfTick(content, state.tick) + 1;
    if (first) works.firstStageDay = works.lastStageDay;
    ctx.events.push({ kind: "monumentStageDone", id: idOfSlot(b, i), building: b.kind[i] as number, stage: done - 1, complete, first });
  }
}

function runDay(ctx: SimContext): void {
  const { state, content } = ctx;
  const { buildings: b, walkers, works } = state;
  if (works.on === 0) return;
  if (dayOfTick(content, state.tick) % (content.calendar.daysPerMonth * content.calendar.months.length) === 0) forgetSilt(ctx);
  const site = openSite(ctx);
  const stage = site < 0 ? null : stageOf(ctx, site);
  const calling = fieldsCall(ctx);
  for (let w = 0; w < walkers.highWater; w++) if (walkers.alive[w] === 1 && walkers.state[w] === WALKER_WORK) workDay(ctx, w, site, calling);
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || kindOf(content, b, i).role !== "lodge" || b.ruin[i] === RUIN_RUBBLE) continue;
    const out = crewsOut(ctx, i);
    learn(ctx, i, stage, out);
    if (stage !== null && !isSwitchedOff(ctx, i) && hasRoadAccess(ctx, i)) sendCrews(ctx, i, site, stage, out, calling);
  }
  closeStages(ctx);
  tellOfFieldHands(ctx);
  lowYearDay(ctx);
  thinPairDay(ctx);
  reservesDay(ctx);
}

export const worksDaySystem: SystemDef<SimContext> = { id: "works.day", cadence: "daily", staggered: false, run: runDay };
