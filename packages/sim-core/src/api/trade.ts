// What the view says of the trade routes (systems/trade/routes.ts). Nothing here is a rule.
import type { RouteKind } from "@rc/content";
import { dateAtTick } from "../kernel/calendar";
import type { SimContext } from "../kernel/state";
import { emptyCensus, takeCensus } from "../systems/city/census";
import { dayOfTick } from "../systems/city/rules";
import { boonNow } from "../systems/keepers/boons";
import { keeperOf } from "../systems/keepers/tended";
import { unitsInStores } from "../systems/mission/mission";
import { promisedUnits } from "../systems/mission/requests";
import { foodLacked } from "../systems/mission/visitors";
import { checkOpenRoute, isClosed, isTraded, nextPrice, postOf, unitsToBuy, unitsToSell } from "../systems/trade/routes";
import { TRADE_EXPORT, TRADE_IMPORT, TRADE_POLICIES } from "../systems/trade/trade-state";
import type { RouteState, TradePolicy } from "../systems/trade/trade-state";
import { sellsOf } from "../systems/works/thin-pair";
import type { RejectReason } from "./commands";

export interface TradeGoodAnswer {
  /** Index into `content.goods`. */
  readonly good: number;
  readonly price: number;
  /** The next change of it that has been foretold, with the calendar year (from 1) and the month (index) it begins with. */
  readonly next: { readonly price: number; readonly year: number; readonly month: number } | null;
  /** Units of the next calendar year, when it is known that they will be others; null otherwise. */
  readonly nextQuota: number | null;
  /** Units a year, and units and rings of this calendar year and the last. */
  readonly quota: number;
  readonly used: number;
  readonly rings: number;
  readonly usedLast: number;
  readonly ringsLast: number;
}

export interface TradeRouteAnswer {
  /** Plain id of the partner. */
  readonly partner: string;
  readonly kind: RouteKind;
  readonly cost: number;
  readonly open: boolean;
  /** Null while "openRoute" would be accepted, else the reason. */
  readonly refused: RejectReason | null;
  /** The building that receives it: none on a road, one without hands, or one that works. */
  readonly post: "none" | "idle" | "works";
  /** Months in which it comes, as indices, and the most units one visit brings and takes. */
  readonly months: readonly number[];
  readonly load: number;
  /** The visit that has fallen due waits for a building to go to, or is on its way. Then its walker's id, or -1. */
  readonly coming: boolean;
  readonly caller: number;
  /** A visit stands in the town, and the days it stays, today counted. */
  readonly here: boolean;
  readonly daysLeft: number;
  /** Days until the next visit falls due, closed months left out; -1 while the route is not open. */
  readonly nextInDays: number;
  readonly visits: number;
  /** What the town can buy there, and sell. */
  readonly sells: readonly TradeGoodAnswer[];
  readonly buys: readonly TradeGoodAnswer[];
}

export interface TradePolicyAnswer {
  /** Index into `content.goods`. */
  readonly good: number;
  /** Whether some partner sells it, and whether some partner buys it. */
  readonly canImport: boolean;
  readonly canExport: boolean;
  readonly policy: TradePolicy;
  readonly units: number;
  readonly stored: number;
  /** Units promised to a neighbour and not sent yet: they are not sold. */
  readonly promised: number;
  /** Units the rule would let come in, or go out, if a visit were here now and nothing else stood in the way. */
  readonly wanted: number;
  readonly spare: number;
}

export interface TradeAnswer {
  readonly routes: readonly TradeRouteAnswer[];
  /** Every good some partner trades, by index. */
  readonly policies: readonly TradePolicyAnswer[];
  /**
   * Units of food the residents would lack until the next harvest is in, if everything went that the rules and the open routes let go of any food this
   * year; 0 when it would last, and when no food is for sale.
   */
  readonly foodShort: number;
  /** Percent by which a Keeper's gift raises what partners pay (`prices`), and the Keeper, as an index into `content.keepers.keepers`; null without one. */
  readonly dearer: { readonly percent: number; readonly keeper: number } | null;
}

/** Scratch, filled before every use. */
const census = emptyCensus();

function goodsAnswer(ctx: SimContext, { partner, ...route }: RouteState, side: "sells" | "buys"): TradeGoodAnswer[] {
  const { state } = ctx;
  return route[side].map(({ good, price, quota: agreed, used, usedLast, rings, ringsLast }) => {
    const next = nextPrice(state, partner, side, good);
    const [quota, later] = side === "buys" ? [agreed, agreed] : [sellsOf(ctx, partner, agreed, 0), sellsOf(ctx, partner, agreed, 1)];
    return { good, price, next: next === null ? null : { price: next.price, year: next.year, month: next.month }, quota, nextQuota: later === quota ? null : later, used, rings, usedLast, ringsLast };
  });
}

function dearer(ctx: SimContext): TradeAnswer["dearer"] {
  const percent = boonNow(ctx, "prices");
  const giver = ctx.state.keepers.find((row) => keeperOf(ctx, row).boons.some((boon) => boon.what === "prices" && boon.amount === percent && row.bond >= boon.cords));
  return percent === 0 || giver === undefined ? null : { percent, keeper: giver.keeper };
}

function foodShort(ctx: SimContext): number {
  const { state, content } = ctx;
  let leaving = 0;
  for (let good = 0; good < content.goods.length; good++) {
    if (content.goods[good]?.category !== "food") continue;
    const spare = unitsToSell(ctx, good);
    if (spare === 0) continue;
    const taken = state.trade.routes.reduce((all, route) => all + (route.open === 1 ? route.buys.reduce((sum, row) => sum + (row.good === good ? row.quota - row.used : 0), 0) : 0), 0);
    leaving += Math.min(spare, taken);
  }
  return leaving === 0 ? 0 : foodLacked(ctx, takeCensus(ctx, census).residents, leaving);
}

/** Looks at most two years ahead: every route has a month, and a closure is one year's. */
function nextInDays(ctx: SimContext, route: RouteState): number {
  const { state, content } = ctx;
  if (route.open === 0) return -1;
  const { months, daysPerMonth } = content.calendar;
  const { yearIndex, monthIndex, dayIndex } = dateAtTick(content.calendar, state.tick);
  for (let ahead = 1; ahead <= 3 * months.length; ahead++) {
    const month = monthIndex + ahead;
    const year = yearIndex + ((month / months.length) | 0);
    if (route.months.includes(month % months.length) && !isClosed(state, route.kind, year + 1, month % months.length)) return ahead * daysPerMonth - dayIndex;
  }
  return -1;
}

/** Null in a mission without routes. */
export function tradeAnswer(ctx: SimContext): TradeAnswer | null {
  const { state, content } = ctx;
  const { routes, policy, units } = state.trade;
  if (routes.length === 0) return null;
  const today = dayOfTick(content, state.tick);
  return {
    routes: routes.map((route) => ({
      partner: route.partner, kind: route.kind, cost: route.cost, open: route.open === 1, refused: checkOpenRoute(ctx, route.partner)?.reason ?? null,
      post: postOf(ctx, route.kind, true) >= 0 ? "works" : postOf(ctx, route.kind, false) >= 0 ? "idle" : "none",
      months: route.months.slice(), load: route.load, coming: route.here === 1 && route.arrived === 0, caller: route.callerPlusOne - 1,
      here: route.arrived === 1, daysLeft: route.arrived === 1 ? route.lastDay - today + 1 : 0,
      nextInDays: nextInDays(ctx, route), visits: route.visits, sells: goodsAnswer(ctx, route, "sells"), buys: goodsAnswer(ctx, route, "buys"),
    })),
    policies: content.goods.flatMap((_, good) => {
      const [canImport, canExport] = [isTraded(state, good, TRADE_IMPORT), isTraded(state, good, TRADE_EXPORT)];
      if (!canImport && !canExport) return [];
      return [{
        good, canImport, canExport, policy: TRADE_POLICIES[policy[good] as number] as TradePolicy, units: units[good] as number, stored: unitsInStores(ctx, good),
        promised: promisedUnits(state, good), wanted: unitsToBuy(ctx, good), spare: unitsToSell(ctx, good),
      }];
    }),
    foodShort: foodShort(ctx),
    dearer: dearer(ctx),
  };
}
