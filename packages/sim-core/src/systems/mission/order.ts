// Naveth's order for household ware (PRD FR-TRAD-09; decision D_m2_streets_and_crown).
//
// ONCE A YEAR, on the first day of the year, from the mission's `fromYear` on, Naveth asks for
// an amount of household ware, which any mix of the mission's goods can fill. The card stands
// open until the last day of the order's month (Dust), and so does the time to send:
//   "answerWareOrder"  all of it, half of it (rounded up) or none. The answer is given once a year.
//   "sendWareOrder"    sends what lies in the stores, as often as one likes, up to what was
//                      taken on. It leaves at once: Naveth's boat waits at the landing.
// ON THE LAST DAY what is still owed goes out by itself as far as the stores hold it. Whoever
// took an order and has the ware wants it sent, and half is the answer of a steward who keeps
// the other half for the houses.
//
// THE PRICE is `pricePercent` of a good's base price a unit. A basket is 8 rings and a pot 9.6: the
// hundredths of a whole order are added up and only whole rings are paid out, so it makes no
// difference in how many pieces it goes.
//
// THE NEXT ORDER follows from what was sent of what Naveth ASKED FOR. Everything: `stepUnits`
// more, up to `mostUnits`. Less: as much as was sent, at least `leastUnits`; that holds for half
// an order too. Refused, or never answered: Naveth asks for the same again. So silence costs the
// rings one could have earned and nothing else, and no promise is made or broken.
//
// It ends as soon as everything taken on is sent, else on the day after the last. A town that is
// lost, or that the steward leaves, has no order any more.
import type { ContentDb, MissionDef } from "@rc/content";
import type { AnswerWareOrderCommand, SendWareOrderCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { dateAtTick, daysPerYear } from "../../kernel/calendar";
import { SimLoadError } from "../../kernel/errors";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { dayOfTick, kindOf } from "../city/rules";
import { BOOK_SOLD, enter } from "../goods/book";
import { LEDGER_ORDERS, MISSION_LOST, MISSION_MOVED_ON, bookIncome, unitsInStores } from "./mission";

export const ORDER_NONE = 0;
/** The card lies open. */
export const ORDER_ASKED = 1;
/** Taken on, all or half of it. */
export const ORDER_TAKEN = 2;

/** Numbers stored of the terms, in this order. */
export const ORDER_TERMS = 6;
/** The first calendar year (from 1) with an order, and the index of the month on whose last day it ends. */
const FROM_YEAR = 0;
const UNTIL_MONTH = 1;
const STEP = 2;
const MOST = 3;
const LEAST = 4;
const PRICE_PERCENT = 5;

/** A ring in the parts the worth of an order is counted in. */
const RING_PARTS = 100;

export interface OrderStart { terms: Int32Array; goods: Uint8Array; next: number }

/** True for the terms of an order this content can hold, or for none. */
export function orderTermsFit(content: ContentDb, terms: Int32Array): boolean {
  if (terms.length === 0) return true;
  if (terms.length !== ORDER_TERMS) return false;
  for (let i = 0; i < ORDER_TERMS; i++) if ((terms[i] as number) < 0 || (terms[i] as number) > 1000000) return false;
  return (terms[FROM_YEAR] as number) >= 1 && (terms[UNTIL_MONTH] as number) < content.calendar.months.length
    && (terms[LEAST] as number) >= 1 && (terms[MOST] as number) >= (terms[LEAST] as number) && (terms[PRICE_PERCENT] as number) >= 1;
}

/** The order of a mission as the state keeps it. None when the mission has none or is not held to a purse. */
export function readWareOrder(content: ContentDb, mission: MissionDef): OrderStart {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly startYear?: unknown; readonly wareOrder?: unknown };
  const none: OrderStart = { terms: new Int32Array(0), goods: new Uint8Array(content.goods.length), next: 0 };
  const given = spec.wareOrder as Record<string, unknown> | null | undefined;
  if (given === undefined || given === null) return none;
  const bad = (): never => { throw new SimLoadError("load.badShape", "mission wareOrder"); };
  const whole = (name: string): number => {
    const value = given[name];
    return typeof value === "number" && (value | 0) === value && value >= 0 ? value : bad();
  };
  const startYear = typeof spec.startYear === "number" ? spec.startYear : 1;
  const terms = Int32Array.of(startYear - 1 + whole("fromYear"), whole("untilMonth"), whole("stepUnits"), whole("mostUnits"), whole("leastUnits"), whole("pricePercent"));
  const first = whole("firstUnits");
  const list = given["goods"];
  if (!orderTermsFit(content, terms) || first < 1 || !Array.isArray(list) || list.length === 0) return bad();
  const goods = new Uint8Array(content.goods.length);
  for (let i = 0; i < list.length; i++) {
    const good: unknown = list[i];
    if (typeof good !== "number" || (good | 0) !== good || good < 0 || good >= goods.length) return bad();
    goods[good] = 1;
  }
  return typeof spec.startFunds === "number" ? { terms, goods, next: first } : none;
}

/** Units in the stores that could go out for an order now. */
export function wareInStores(ctx: SimContext): number {
  let units = 0;
  for (let g = 0; g < ctx.state.orderGoods.length; g++) if (ctx.state.orderGoods[g] === 1) units += unitsInStores(ctx, g);
  return units;
}

/** What Naveth would ask for next if the open order ended now. */
export function orderAfter(state: SimState): number {
  if (state.orderStage !== ORDER_TAKEN) return state.orderNext;
  const { orderAsked: asked, orderSent: sent, orderTerms: terms } = state;
  if (sent >= asked) {
    const more = asked + (terms[STEP] as number);
    const most = terms[MOST] as number;
    return more > most ? most : more;
  }
  const least = terms[LEAST] as number;
  return sent < least ? least : sent;
}

/** Whole rings in the worth of what was sent. */
export function ringsOf(value: number): number {
  return (value / RING_PARTS) | 0;
}

/** Rings the open order has brought so far. */
export function orderRings(state: SimState): number {
  return ringsOf(state.orderValue);
}

/** Hundredths of a ring paid for one unit of a good. */
export function orderPrice(ctx: SimContext, good: number): number {
  return (ctx.content.goods[good]?.basePrice ?? 0) * (ctx.state.orderTerms[PRICE_PERCENT] as number);
}

/** The answer "half": rounded up, so that half of one piece is not nothing. */
export function halfOfOrder(asked: number): number {
  return (asked + 1) >> 1;
}

/** What "sendWareOrder" with everything would send now, and the rings it would bring: the page writes it on the button. */
export function sendingNow(ctx: SimContext): { units: number; rings: number } {
  const { state } = ctx;
  let left = state.orderStage === ORDER_TAKEN ? state.orderTaken - state.orderSent : 0;
  let units = 0;
  let value = state.orderValue;
  for (let g = 0; g < state.orderGoods.length && left > 0; g++) {
    if (state.orderGoods[g] !== 1) continue;
    const held = unitsInStores(ctx, g);
    const gone = held < left ? held : left;
    left -= gone;
    units += gone;
    value += gone * orderPrice(ctx, g);
  }
  return { units, rings: ((value / RING_PARTS) | 0) - orderRings(state) };
}

function clear(state: SimState): void {
  state.orderStage = ORDER_NONE;
  state.orderAsked = 0;
  state.orderTaken = 0;
  state.orderSent = 0;
  state.orderValue = 0;
  state.orderLastDay = 0;
}

/** The order is over: what comes next follows from what was sent. */
function close(ctx: SimContext): void {
  const state = ctx.state;
  if (state.orderStage === ORDER_TAKEN) {
    state.orderNext = orderAfter(state);
    ctx.events.push({ kind: "wareOrderClosed", asked: state.orderAsked, taken: state.orderTaken, sent: state.orderSent, amount: orderRings(state), next: state.orderNext });
  } else {
    ctx.events.push({ kind: "wareOrderAnswered", answer: "none", asked: state.orderAsked, taken: 0, late: true });
  }
  clear(state);
}

/** Sends up to `most` units of a good (of every good of the order for -1) out of the stores, slot by slot. */
function send(ctx: SimContext, good: number, most: number, automatic: boolean): void {
  const { state, content } = ctx;
  const { buildings: b, stock } = state;
  const owed = state.orderTaken - state.orderSent;
  let left = most < owed ? most : owed;
  let units = 0;
  let value = 0;
  for (let g = 0; g < content.goods.length && left > 0; g++) {
    if (state.orderGoods[g] !== 1 || (good >= 0 && g !== good)) continue;
    let gone = 0;
    for (let i = 0; i < b.highWater && left > 0; i++) {
      // What lies under rubble is not stored: `unitsInStores` does not offer it either.
      if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).storage === null) continue;
      const cell = i * stock.width + g;
      const held = stock.data[cell] as number;
      const taken = held < left ? held : left;
      stock.data[cell] = held - taken;
      left -= taken;
      gone += taken;
    }
    enter(ctx, BOOK_SOLD, g, gone);
    units += gone;
    value += gone * orderPrice(ctx, g);
  }
  if (units === 0) return;
  const before = orderRings(state);
  state.orderSent += units;
  state.orderValue += value;
  const amount = orderRings(state) - before;
  bookIncome(state, LEDGER_ORDERS, amount);
  ctx.events.push({ kind: "wareOrderSent", units, amount, sent: state.orderSent, taken: state.orderTaken, automatic, funds: state.funds });
  if (state.orderSent >= state.orderTaken) close(ctx);
}

/** "order.wares": see the header. */
function orderDay(ctx: SimContext): void {
  const { state, content } = ctx;
  const terms = state.orderTerms;
  if (terms.length === 0) return;
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) {
    clear(state);
    return;
  }
  const today = dayOfTick(content, state.tick);
  if (state.orderStage === ORDER_TAKEN && today === state.orderLastDay) send(ctx, -1, state.orderTaken, true);
  if (state.orderStage !== ORDER_NONE && today > state.orderLastDay) close(ctx);
  const date = dateAtTick(content.calendar, state.tick);
  if (date.dayOfYear !== 0 || date.yearIndex + 1 < (terms[FROM_YEAR] as number)) return;
  state.orderStage = ORDER_ASKED;
  state.orderAsked = state.orderNext;
  state.orderLastDay = date.yearIndex * daysPerYear(content.calendar) + ((terms[UNTIL_MONTH] as number) + 1) * content.calendar.daysPerMonth - 1;
  ctx.events.push({ kind: "wareOrderAsked", asked: state.orderAsked, lastDay: state.orderLastDay });
}

export const orderWaresSystem: SystemDef<SimContext> = { id: "order.wares", cadence: "daily", staggered: false, run: orderDay };

// ------------------------------------------------------------------------------ commands

/** Null when an answer can be given now. Shared with the view. */
export function checkAnswerOrder(state: SimState): Failure | null {
  return state.orderStage === ORDER_ASKED ? null : fail("reject.order.none", -1, -1);
}

export function answerWareOrder(ctx: SimContext, cmd: AnswerWareOrderCommand): Failure | null {
  const state = ctx.state;
  const refused = checkAnswerOrder(state);
  if (refused !== null) return refused;
  const asked = state.orderAsked;
  const taken = cmd.answer === "all" ? asked : cmd.answer === "half" ? halfOfOrder(asked) : 0;
  ctx.events.push({ kind: "wareOrderAnswered", answer: cmd.answer, asked, taken, late: false });
  if (taken === 0) {
    clear(state);
    return null;
  }
  state.orderStage = ORDER_TAKEN;
  state.orderTaken = taken;
  return null;
}

function goodIndex(content: ContentDb, id: string): number {
  for (let g = 0; g < content.goods.length; g++) if (content.goods[g]?.id === id) return g;
  return -1;
}

/** Null when `good` (an id, "" for any) could be sent now. Shared with the view. */
export function checkSendOrder(ctx: SimContext, good: string): Failure | null {
  const state = ctx.state;
  if (state.orderStage !== ORDER_TAKEN) return fail("reject.order.none", -1, -1);
  const index = good === "" ? -1 : goodIndex(ctx.content, good);
  if (good !== "" && (index < 0 || state.orderGoods[index] !== 1)) return fail("reject.order.notAsked", -1, -1);
  return (index < 0 ? wareInStores(ctx) : unitsInStores(ctx, index)) > 0 ? null : fail("reject.order.nothingInStore", -1, -1);
}

export function sendWareOrder(ctx: SimContext, cmd: SendWareOrderCommand): Failure | null {
  const refused = checkSendOrder(ctx, cmd.good);
  if (refused !== null) return refused;
  send(ctx, cmd.good === "" ? -1 : goodIndex(ctx.content, cmd.good), cmd.units < 1 ? ctx.state.orderTaken : cmd.units, false);
  return null;
}
