// Trade routes (PRD FR-TRAD-02 to 06, 08; decision D_trade_routes).
//
// A PARTNER sells some goods and buys others at fixed prices, each up to a quota for the calendar year. OPENING its
// route costs rings once and needs a building that receives its kind: a caravan rest for the land, a dock for the river
// (`storage.trades`). An opened route moves nothing by itself: every good starts at "do not trade".
//
// THE RULE OF A GOOD is one for the whole town and all partners, so that it can be set and forgotten:
//   import up to N   while the stores hold fewer than N, visits bring what is missing;
//   export above N   what lies in the stores above N may go. UNITS PROMISED TO A NEIGHBOUR (systems/mission/requests.ts) are counted
//                    out: a word must not be broken by a rule that was set two years ago.
// N is compared with all that lies in the stores, never with what is on carts.
//
// A VISIT falls due on the first day of each of the route's months. A caravan then sets out from the map's entry to the oldest building of
// its kind that works, or else to the oldest on a road; a boat comes over the edge of the open water (sailing.ts). It stands there for
// `stayDays` days and trades once: on the first of those days on which a building of its kind works, that is has a road and hands. With none it
// leaves as it came. With no building to go to it waits outside for as many days, and is dropped then. When the next falls due
// while one is still on its way, it follows as soon as that one has left. In a building whose data name no `caller`, and in a map without an entry for
// caravans, nobody is seen, and the visit stands there on its day.
//
// It sells first and then buys, each within its load, the year's quota and the rule of the good; the first row of the
// mission's file goes first. Several visits of one day are served in the order of the file.
//
// WHAT THE TOWN BUYS is paid at once and lies in the building it was brought to, as far as there is room; its own carters take it
// to the workshops and stores (systems/goods/cartage.ts), and buyers of stalls fetch it there. Rings never go below zero for it: a visit
// sells what the purse can pay, and nothing to a purse in debt.
//
// WHAT THE TOWN SELLS leaves the stores in the tick of the trade, slot by slot, as an order's wares do. It is not
// carried to the building first. So "above N" is exact, and what was meant for sale never waits where the homes cannot reach it.
//
// CLOSED MONTHS. A mission may say that one kind of route rests for some months of a year, and it is foretold. No visit falls due in them. One
// that is on its way or in the town already ends as any other. Quotas, rules and the other kind of route are not touched.
//
// PRICES are the mission's and change only on dates it names, each foretold some months ahead. A change holds from the first day of its month, before
// that day's visits, for all that is traded from then on; a visit that still stands there and has not traded yet asks the new price.
//
// Trade goes on after the victory for a steward who stays; a town that is lost or left has no visits.
//
// Nothing is drawn from the random streams.
import type { OpenRouteCommand, SetTradePolicyCommand } from "../../api/commands";
import type { RejectReason } from "../../api/commands";
import type { TradeLine } from "../../api/events";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { idOfSlot, resolveId } from "../../entities/stores";
import { dateAtTick } from "../../kernel/calendar";
import { mulDiv } from "../../kernel/fixed";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import { MODE_LAND } from "../../routing/route";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { despawnWalker, spawnWalker } from "../city/entities";
import { acceptsCategory, accessTileOf, dayOfTick, hasRoadAccess, isWorking, kindOf, storageRoom } from "../city/rules";
import { BOOK_BROUGHT, enter } from "../goods/book";
import { boonNow } from "../keepers/boons";
import { LEDGER_TRADE, MISSION_LOST, MISSION_MOVED_ON, book, bookIncome, takeFromStores, unitsInStores } from "../mission/mission";
import { promisedUnits } from "../mission/requests";
import { WALKER_PART, WALKER_STAND, WALKER_VISIT, sendOnRoute } from "../walkers/tasks";
import { sellsOf } from "../works/thin-pair";
import { sail, wayOut, wayToDock } from "./sailing";
import { TRADE_EXPORT, TRADE_IMPORT, TRADE_POLICIES } from "./trade-state";
import type { Closure, PriceChange, RouteState, TradeGood } from "./trade-state";

const least = (a: number, b: number): number => (a < b ? a : b);

/** The oldest building that receives a kind of route (ties to the lower slot), or -1. `working`: only one with a road and hands. */
export function postOf(ctx: SimContext, kind: RouteState["kind"], working: boolean): number {
  const b = ctx.state.buildings;
  let post = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(ctx.content, b, i).storage?.trades !== kind) continue;
    if (working ? !isWorking(ctx, i) : !hasRoadAccess(ctx, i)) continue;
    if (post < 0 || (b.builtDay[i] as number) < (b.builtDay[post] as number)) post = i;
  }
  return post;
}

/** True when a kind of route rests in a month of a calendar year (from 1). */
export function isClosed(state: SimState, kind: RouteState["kind"], year: number, month: number): boolean {
  const { closures } = state.trade;
  for (let i = 0; i < closures.length; i++) {
    const row = closures[i] as Closure;
    if (row.kind === kind && row.year === year && row.months.includes(month)) return true;
  }
  return false;
}

/** Units of a good that may leave the town now. */
export function unitsToSell(ctx: SimContext, good: number): number {
  const { trade } = ctx.state;
  if (trade.policy[good] !== TRADE_EXPORT) return 0;
  const over = unitsInStores(ctx, good) - (trade.units[good] as number) - promisedUnits(ctx.state, good);
  return over > 0 ? over : 0;
}

/** Units of a good the town still wants to buy. */
export function unitsToBuy(ctx: SimContext, good: number): number {
  const { trade } = ctx.state;
  if (trade.policy[good] !== TRADE_IMPORT) return 0;
  const missing = (trade.units[good] as number) - unitsInStores(ctx, good);
  return missing > 0 ? missing : 0;
}

function buyFrom(ctx: SimContext, route: RouteState, post: number): TradeLine[] {
  const { state, content } = ctx;
  const accepts = kindOf(content, state.buildings, post).storage?.accepts ?? [];
  const lines: TradeLine[] = [];
  let left = route.load;
  for (let i = 0; i < route.sells.length && left > 0; i++) {
    const row = route.sells[i] as TradeGood;
    if (!acceptsCategory(accepts, content.goods[row.good]?.category)) continue;
    const affordable = state.funds > 0 ? (state.funds / row.price) | 0 : 0;
    const units = least(least(unitsToBuy(ctx, row.good), least(sellsOf(ctx, route.partner, row.quota, 0) - row.used, left)), least(affordable, storageRoom(ctx, post)));
    if (units <= 0) continue;
    const cell = post * state.stock.width + row.good;
    state.stock.data[cell] = (state.stock.data[cell] as number) + units;
    row.used += units;
    row.rings += units * row.price;
    left -= units;
    book(state, LEDGER_TRADE, -(units * row.price));
    enter(ctx, BOOK_BROUGHT, row.good, units);
    lines.push({ good: row.good, units, rings: units * row.price });
  }
  return lines;
}

function sellTo(ctx: SimContext, route: RouteState): TradeLine[] {
  const lines: TradeLine[] = [];
  let left = route.load;
  for (let i = 0; i < route.buys.length && left > 0; i++) {
    const row = route.buys[i] as TradeGood;
    const units = takeFromStores(ctx, row.good, least(unitsToSell(ctx, row.good), least(row.quota - row.used, left)));
    if (units <= 0) continue;
    // A Keeper's gift is reckoned over the whole load and rounded down: on one unit of a cheap good it would be lost.
    const rings = mulDiv(units * row.price, 100 + boonNow(ctx, "prices"), 100);
    row.used += units;
    row.rings += rings;
    left -= units;
    bookIncome(ctx.state, LEDGER_TRADE, rings);
    lines.push({ good: row.good, units, rings });
  }
  return lines;
}

type MissedReason = "noPost" | "noHands" | "noWay";

/** The walker that came with a visit, or -1: there is none, or it is gone. */
const callerOf = (ctx: SimContext, route: RouteState): number => (route.callerPlusOne === 0 ? -1 : resolveId(ctx.state.walkers, route.callerPlusOne - 1));

/** Nobody of the partner's is in the town or on the way to it any more. */
function over(route: RouteState): void {
  route.here = 0;
  route.arrived = 0;
  route.traded = 0;
  route.lastDay = 0;
  route.dueDay = 0;
  route.callerPlusOne = 0;
}

/** The visit has ended, or never came to be one; whoever stands there turns for home. */
function leave(ctx: SimContext, route: RouteState, missed: MissedReason | null): void {
  const { state } = ctx;
  if (missed !== null) ctx.events.push({ kind: "routeMissed", partner: route.partner, reason: missed });
  const caller = callerOf(ctx, route);
  if (caller >= 0) {
    if (route.kind === "river") {
      // Out by the way it came: the berth is the last tile of it, whatever has become of the dock.
      sail(ctx, caller, wayOut(ctx, state.walkers.fromTile[caller] as number), true);
    } else {
      state.walkers.state[caller] = WALKER_PART;
      sendOnRoute(ctx, caller, state.entryPlusOne - 1, MODE_LAND);
    }
  }
  over(route);
}

/** They stand in the town from today on. */
function arrive(ctx: SimContext, route: RouteState, today: number): void {
  route.arrived = 1;
  route.lastDay = today + route.stayDays - 1;
  ctx.events.push({ kind: "routeArrived", partner: route.partner, route: route.kind, id: route.callerPlusOne - 1, lastDay: route.lastDay });
}

/** A visit has fallen due and nobody has set out yet. */
function setOut(ctx: SimContext, route: RouteState, today: number): void {
  const { state, content } = ctx;
  const working = postOf(ctx, route.kind, true);
  const post = working >= 0 ? working : postOf(ctx, route.kind, false);
  if (post < 0) {
    if (today - route.dueDay >= route.stayDays) leave(ctx, route, "noPost");
    return;
  }
  const kind = kindOf(content, state.buildings, post).storage?.callerWalker ?? -1;
  const way = kind >= 0 && route.kind === "river" ? wayToDock(ctx, post) : [];
  const from = route.kind === "river" ? (way[0] ?? -1) : state.entryPlusOne - 1;
  const caller = kind < 0 || from < 0 ? -1 : spawnWalker(ctx, kind, -1, from, 0);
  if (caller < 0) {
    arrive(ctx, route, today);
    return;
  }
  route.callerPlusOne = idOfSlot(state.walkers, caller) + 1;
  if (route.kind === "river") {
    sail(ctx, caller, way, false);
    return;
  }
  state.walkers.state[caller] = WALKER_VISIT;
  sendOnRoute(ctx, caller, accessTileOf(ctx, post), MODE_LAND);
}

/** One day of a visit: setting out, on the way, or standing in the town, where it trades once and leaves when its days are over. */
function visit(ctx: SimContext, route: RouteState, today: number): void {
  const { state } = ctx;
  if (route.arrived === 0) {
    if (route.callerPlusOne === 0) setOut(ctx, route, today);
    else {
      const caller = callerOf(ctx, route);
      if (caller < 0) leave(ctx, route, "noWay");
      else if (state.walkers.state[caller] === WALKER_STAND) arrive(ctx, route, today);
    }
    if (route.arrived === 0) return;
  }
  if (today > route.lastDay) {
    leave(ctx, route, route.traded === 1 ? null : postOf(ctx, route.kind, false) < 0 ? "noPost" : "noHands");
    return;
  }
  if (route.traded === 1) return;
  const post = postOf(ctx, route.kind, true);
  if (post < 0) return;
  const bought = buyFrom(ctx, route, post);
  const sold = sellTo(ctx, route);
  route.traded = 1;
  route.visits += 1;
  if (bought.length + sold.length > 0) route.lastTradeDay = today + 1;
  ctx.events.push({ kind: "routeTraded", partner: route.partner, id: idOfSlot(state.buildings, post), bought, sold, funds: state.funds });
}

/** A year is over: its quotas are free again. */
function turnQuotas(rows: TradeGood[]): void {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as TradeGood;
    row.usedLast = row.used;
    row.used = 0;
    row.ringsLast = row.rings;
    row.rings = 0;
  }
}

/** What a partner pays or asks for a good, as the state keeps it. */
const rowOf = (state: SimState, change: PriceChange): TradeGood | undefined =>
  state.trade.routes.find((route) => route.partner === change.partner)?.[change.side].find((row) => row.good === change.good);

/** The first day of a month, `now` counted in months from the first year: what is foretold today, and what holds from today on. */
function turnPrices(ctx: SimContext, now: number): void {
  const { changes } = ctx.state.trade;
  const months = ctx.content.calendar.months.length;
  for (let i = 0; i < changes.length; i++) {
    const change = changes[i] as PriceChange;
    const row = rowOf(ctx.state, change);
    const first = (change.year - 1) * months + change.month;
    if (row === undefined || change.done === 1 || now < first - change.noticeMonths) continue;
    const { partner, side, good, why, price, year, month } = change;
    if (change.told === 0) {
      change.told = 1;
      if (now < first) ctx.events.push({ kind: "priceForetold", partner, side, good, why, from: row.price, price, year, month });
    }
    if (now < first) continue;
    change.done = 1;
    if (row.price === price) continue;
    ctx.events.push({ kind: "priceChanged", partner, side, good, why, from: row.price, price });
    row.price = price;
  }
}

/** "trade.routes": see the header. */
function routesDay(ctx: SimContext): void {
  const { state, content } = ctx;
  const { routes, closures } = state.trade;
  if (routes.length === 0) return;
  const gone = state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON;
  const today = dayOfTick(content, state.tick);
  const { yearIndex, monthIndex, dayIndex, dayOfYear } = dateAtTick(content.calendar, state.tick);
  const months = content.calendar.months.length;
  for (let i = 0; i < closures.length && dayIndex === 0 && !gone; i++) {
    const row = closures[i] as Closure;
    const first = (row.year - 1) * months + (row.months[0] as number);
    const now = yearIndex * months + monthIndex;
    if (row.told === 1 || now < first - row.noticeMonths || now > first) continue;
    row.told = 1;
    ctx.events.push({ kind: "routesClosing", route: row.kind, year: row.year, months: row.months.slice() });
  }
  if (dayIndex === 0 && !gone) turnPrices(ctx, yearIndex * months + monthIndex);
  for (let i = 0; i < routes.length; i++) {
    const route = routes[i] as RouteState;
    if (dayOfYear === 0 && state.tick !== state.startTick) {
      turnQuotas(route.sells);
      turnQuotas(route.buys);
    }
    if (gone) {
      const caller = callerOf(ctx, route);
      if (caller >= 0) despawnWalker(ctx, caller);
      over(route);
      route.waiting = 0;
      continue;
    }
    if (route.here === 1) visit(ctx, route, today);
    const due = route.open === 1 && dayIndex === 0 && route.months.includes(monthIndex) && !isClosed(state, route.kind, yearIndex + 1, monthIndex);
    if (route.here === 1) {
      if (due) route.waiting = 1;
    } else if (due || route.waiting === 1) {
      route.waiting = 0;
      route.here = 1;
      route.dueDay = today;
      visit(ctx, route, today);
    }
  }
}

export const tradeRoutesSystem: SystemDef<SimContext> = { id: "trade.routes", cadence: "daily", staggered: false, run: routesDay };

/** Days the route that was opened first will have been open on a day; -1 while none is open. */
export function oldestRouteDays(state: SimState, day: number): number {
  let days = -1;
  for (let i = 0; i < state.trade.routes.length; i++) {
    const route = state.trade.routes[i] as RouteState;
    if (route.open === 1 && day - route.openedDay > days) days = day - route.openedDay;
  }
  return days;
}

/** The nearest change of a price that has been foretold and does not hold yet. */
export function nextPrice(state: SimState, partner: string, side: PriceChange["side"], good: number): PriceChange | null {
  return state.trade.changes.find((row) => row.partner === partner && row.side === side && row.good === good && row.told === 1 && row.done === 0) ?? null;
}

// ------------------------------------------------------------------------------ commands

const NO_POST: Readonly<Record<RouteState["kind"], RejectReason>> = { land: "reject.route.noRest", river: "reject.route.noDock" };

/** Null when the route to a partner could be opened now. Shared with the view. */
export function checkOpenRoute(ctx: SimContext, partner: string): Failure | null {
  const { state } = ctx;
  const route = state.trade.routes.find((row) => row.partner === partner);
  if (route === undefined || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return fail("reject.route.unknown", -1, -1);
  if (route.open === 1) return fail("reject.route.open", -1, -1);
  if (postOf(ctx, route.kind, false) < 0) return fail(NO_POST[route.kind], -1, -1);
  // Never on credit: debt is for water and food.
  return state.funds < route.cost ? fail("reject.funds.short", -1, -1) : null;
}

export function openRoute(ctx: SimContext, cmd: OpenRouteCommand): Failure | null {
  const refused = checkOpenRoute(ctx, cmd.partner);
  if (refused !== null) return refused;
  const { state } = ctx;
  const route = state.trade.routes.find((row) => row.partner === cmd.partner) as RouteState;
  route.open = 1;
  route.openedDay = dayOfTick(ctx.content, state.tick);
  book(state, LEDGER_TRADE, -route.cost);
  ctx.events.push({ kind: "routeOpened", partner: route.partner, route: route.kind, cost: route.cost, funds: state.funds });
  return null;
}

/** True when some partner, open or not, sells (`TRADE_IMPORT`) or buys (`TRADE_EXPORT`) a good. */
export function isTraded(state: SimState, good: number, way: number): boolean {
  return state.trade.routes.some((route) => (way === TRADE_IMPORT ? route.sells : route.buys).some((row) => row.good === good));
}

/** A rule may be set before any route is open. */
export function setTradePolicy(ctx: SimContext, cmd: SetTradePolicyCommand): Failure | null {
  const { state, content } = ctx;
  const good = content.goods.findIndex((entry) => entry.id === cmd.good);
  const way = TRADE_POLICIES.indexOf(cmd.policy);
  if (good < 0 || state.trade.routes.length === 0 || (way > 0 && !isTraded(state, good, way))) return fail("reject.trade.nobody", -1, -1);
  state.trade.policy[good] = way;
  state.trade.units[good] = way > 0 ? cmd.units : 0;
  ctx.events.push({ kind: "tradePolicySet", good, policy: cmd.policy, units: state.trade.units[good] as number });
  return null;
}
