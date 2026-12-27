// What a town keeps of its trade routes (decision D_trade_routes; the rules: routes.ts), and how it starts, is saved, read back and
// hashed. One section of the state and of the save document (`systems.trade`).
//
// Numbers are saved with their names, as the valley's are (systems/mission/valley-state.ts): one a save does not have reads
// as 0. The terms are copied from the mission when the town is founded, so a change of the data leaves a running town alone.
// A town without routes adds nothing to the hash.
import { ROUTE_KINDS } from "@rc/content";
import type { ContentDb, MissionDef, PriceChangeDef, RouteKind, TradeDef } from "@rc/content";
import { SimLoadError } from "../../kernel/errors";
import { hashInt, hashString } from "../../kernel/hash";
import { readNumbers } from "../mission/valley-state";

/** What the steward says of a good, for all partners together. */
export const TRADE_POLICIES = ["none", "import", "export"] as const;
export type TradePolicy = (typeof TRADE_POLICIES)[number];
export const TRADE_NONE = 0;
export const TRADE_IMPORT = 1;
export const TRADE_EXPORT = 2;

/**
 * `cost` to `stayDays`: the terms. `open`: 1 once opened, on day `openedDay`. `here`: 1 from the day a visit falls due
 * (`dueDay`) until it leaves; `arrived`: 1 once it stands in the town, until its `lastDay` is over; `callerPlusOne`: the walker that comes with it, as id + 1;
 * `waiting`: 1 when the next fell due meanwhile; `traded`: 1 once it has done its trade. `visits`: visits that traded. `lastTradeDay`: the day of
 * the last one that moved any goods, plus one. Days count from tick 0.
 */
export const ROUTE_NUMBERS = ["cost", "load", "stayDays", "open", "openedDay", "here", "lastDay", "traded", "visits", "lastTradeDay", "dueDay", "callerPlusOne", "arrived", "waiting"] as const;
type RouteNumber = (typeof ROUTE_NUMBERS)[number];

/**
 * `price`: rings for one unit as of today. `quota`: units a year. `used`, `usedLast`: units this calendar year and the last. `rings`, `ringsLast`:
 * what they came to, kept because the price can change within a year.
 */
export const TRADE_GOOD_NUMBERS = ["price", "quota", "used", "usedLast", "rings", "ringsLast"] as const;
type TradeGoodNumber = (typeof TRADE_GOOD_NUMBERS)[number];
/** `good`: index into `content.goods`. */
export type TradeGood = Record<TradeGoodNumber, number> & { good: number };

export type RouteState = Record<RouteNumber, number> & {
  partner: string;
  kind: RouteKind;
  months: number[];
  sells: TradeGood[];
  buys: TradeGood[];
};

/** `told`: 1 once it was foretold. */
export interface Closure { kind: RouteKind; year: number; months: number[]; noticeMonths: number; told: number }

/** A partner trades a good at another price from the first day of a month on. `told`: 1 once it was foretold. `done`: 1 once the price is what it says. */
export const PRICE_CHANGE_NUMBERS = ["year", "month", "price", "noticeMonths", "told", "done"] as const;
export type PriceChange = Record<(typeof PRICE_CHANGE_NUMBERS)[number], number> & { partner: string; side: PriceChangeDef["side"]; good: number; why: string };

export interface TradeState {
  routes: RouteState[];
  closures: Closure[];
  /** In the order of their dates. */
  changes: PriceChange[];
  /** For each good a value of TRADE_* and the units it speaks of; empty in a town without routes. */
  policy: Uint8Array;
  units: Int32Array;
}

export interface SavedTradeGood { good: string; numbers: Int32Array }
export interface SavedTrade {
  names: string[];
  goodNames: string[];
  routes: { partner: string; kind: string; months: Int32Array; numbers: Int32Array; sells: SavedTradeGood[]; buys: SavedTradeGood[] }[];
  closures: { kind: string; months: Int32Array; numbers: Int32Array }[];
  changeNames: string[];
  changes: { partner: string; side: string; good: string; why: string; numbers: Int32Array }[];
  /** Goods with a rule other than "none". */
  policies: { good: string; policy: string; units: number }[];
}

/** Guards the tables of a save. */
const MAX_ROWS = 100;

export function noTrade(): TradeState {
  return { routes: [], closures: [], changes: [], policy: new Uint8Array(0), units: new Int32Array(0) };
}

const isCount = (value: unknown): value is number => typeof value === "number" && (value | 0) === value && value >= 0;

/** What must hold between the numbers, for a mission as for a save. */
function fits(content: ContentDb, t: TradeState): boolean {
  if (t.routes.length > MAX_ROWS || t.closures.length > MAX_ROWS || t.changes.length > MAX_ROWS || (t.routes.length === 0 && t.closures.length + t.changes.length > 0)) return false;
  const monthsFit = (months: readonly number[]): boolean => months.length > 0 && months.every((month, i) => isCount(month) && month < content.calendar.months.length && (i === 0 || month > (months[i - 1] as number)));
  for (const [i, route] of t.routes.entries()) {
    if (!monthsFit(route.months) || !ROUTE_KINDS.includes(route.kind) || t.routes.findIndex((other) => other.partner === route.partner) !== i) return false;
    if (!ROUTE_NUMBERS.every((name) => isCount(route[name])) || route.load < 1 || route.stayDays < 1) return false;
    if (route.open > 1 || route.here > 1 || route.traded > 1 || route.here > route.open || route.arrived > route.here || route.traded > route.arrived || route.waiting > route.here) return false;
    for (const row of [...route.sells, ...route.buys]) {
      if (!TRADE_GOOD_NUMBERS.every((name) => isCount(row[name])) || !isCount(row.good) || row.good >= content.goods.length || row.price < 1 || row.used > row.quota) return false;
    }
  }
  for (const row of t.changes) {
    if (!PRICE_CHANGE_NUMBERS.every((name) => isCount(row[name])) || row.month >= content.calendar.months.length || row.price < 1 || row.told > 1 || row.done > 1) return false;
    if ((row.side !== "buys" && row.side !== "sells") || t.routes.find((route) => route.partner === row.partner)?.[row.side].some((one) => one.good === row.good) !== true) return false;
  }
  return t.closures.every((row) => monthsFit(row.months) && ROUTE_KINDS.includes(row.kind) && [row.year, row.noticeMonths, row.told].every(isCount) && row.told <= 1);
}

/** The routes of a mission, all closed. A town that is not held to a purse has none. */
export function readTrade(content: ContentDb, mission: MissionDef): TradeState {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly trade?: TradeDef | null };
  const given = spec.trade ?? null;
  if (given === null || typeof spec.startFunds !== "number") return noTrade();
  const goods = (rows: TradeDef["routes"][number]["sells"]): TradeGood[] => rows.map(({ good, price, quota }) => ({ good, price, quota, used: 0, usedLast: 0, rings: 0, ringsLast: 0 }));
  const t: TradeState = {
    routes: given.routes.map((route) => ({
      partner: route.partner, kind: route.kind, months: [...route.months], sells: goods(route.sells), buys: goods(route.buys),
      cost: route.cost, load: route.load, stayDays: route.stayDays, open: 0, openedDay: 0, here: 0, lastDay: 0, traded: 0, visits: 0, lastTradeDay: 0, dueDay: 0, callerPlusOne: 0, arrived: 0, waiting: 0,
    })),
    closures: given.closures.map((row) => ({ kind: row.kind, year: row.year, months: [...row.months], noticeMonths: row.noticeMonths, told: 0 })),
    changes: given.priceChanges.map(({ partner, side, good, why, year, month, price, noticeMonths }) => ({ partner, side, good, why, year, month, price, noticeMonths, told: 0, done: 0 })),
    policy: new Uint8Array(content.goods.length), units: new Int32Array(content.goods.length),
  };
  if (!fits(content, t)) throw new SimLoadError("load.badShape", "mission trade");
  return t;
}

const CLOSURE_NUMBERS = ["year", "noticeMonths", "told"] as const;

export function encodeTrade(content: ContentDb, t: TradeState): SavedTrade {
  const id = (good: number): string => content.goods[good]?.id ?? "";
  const goods = (rows: readonly TradeGood[]): SavedTradeGood[] => rows.map((row) => ({ good: id(row.good), numbers: Int32Array.from(TRADE_GOOD_NUMBERS, (name) => row[name]) }));
  const policies: SavedTrade["policies"] = [];
  for (let g = 0; g < t.policy.length; g++) if (t.policy[g] !== TRADE_NONE) policies.push({ good: id(g), policy: TRADE_POLICIES[t.policy[g] as number] as string, units: t.units[g] as number });
  return {
    names: [...ROUTE_NUMBERS], goodNames: [...TRADE_GOOD_NUMBERS],
    routes: t.routes.map((route) => ({
      partner: route.partner, kind: route.kind, months: Int32Array.from(route.months), numbers: Int32Array.from(ROUTE_NUMBERS, (name) => route[name]), sells: goods(route.sells), buys: goods(route.buys),
    })),
    closures: t.closures.map((row) => ({ kind: row.kind, months: Int32Array.from(row.months), numbers: Int32Array.from(CLOSURE_NUMBERS, (name) => row[name]) })),
    changeNames: [...PRICE_CHANGE_NUMBERS],
    changes: t.changes.map((row) => ({ partner: row.partner, side: row.side, good: id(row.good), why: row.why, numbers: Int32Array.from(PRICE_CHANGE_NUMBERS, (name) => row[name]) })),
    policies,
  };
}

export function decodeTrade(given: unknown, content: ContentDb): TradeState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.trade${what}`); };
  const listOf = (value: unknown, what: string): Record<string, unknown>[] =>
    Array.isArray(value) && value.every((entry) => typeof entry === "object" && entry !== null) ? (value as Record<string, unknown>[]) : bad(what);
  const monthsOf = (value: unknown): number[] => (value instanceof Int32Array ? Array.from(value) : bad(".months"));
  const goodOf = (value: unknown): number => {
    const index = content.goods.findIndex((good) => good.id === value);
    if (index < 0) throw new SimLoadError("load.unknownContentId", `good "${String(value)}"`);
    return index;
  };
  const doc = (given ?? {}) as Record<string, unknown>;
  const goodsOf = (value: unknown): TradeGood[] => listOf(value, ".goods").map((saved) => {
    const row: TradeGood = { good: goodOf(saved["good"]), price: 0, quota: 0, used: 0, usedLast: 0, rings: 0, ringsLast: 0 };
    readNumbers("systems.trade", row, TRADE_GOOD_NUMBERS, doc["goodNames"], saved["numbers"]);
    return row;
  });
  const t = noTrade();
  for (const saved of listOf(doc["routes"], ".routes")) {
    if (typeof saved["partner"] !== "string") return bad(".partner");
    const route: RouteState = {
      partner: saved["partner"], kind: saved["kind"] as RouteKind, months: monthsOf(saved["months"]), sells: goodsOf(saved["sells"]), buys: goodsOf(saved["buys"]),
      cost: 0, load: 0, stayDays: 0, open: 0, openedDay: 0, here: 0, lastDay: 0, traded: 0, visits: 0, lastTradeDay: 0, dueDay: 0, callerPlusOne: 0, arrived: 0, waiting: 0,
    };
    readNumbers("systems.trade", route, ROUTE_NUMBERS, doc["names"], saved["numbers"]);
    t.routes.push(route);
  }
  for (const saved of listOf(doc["closures"], ".closures")) {
    const row: Closure = { kind: saved["kind"] as RouteKind, months: monthsOf(saved["months"]), year: 0, noticeMonths: 0, told: 0 };
    readNumbers("systems.trade", row, CLOSURE_NUMBERS, CLOSURE_NUMBERS, saved["numbers"]);
    t.closures.push(row);
  }
  for (const saved of listOf(doc["changes"], ".changes")) {
    const { partner, side, why } = saved;
    if (typeof partner !== "string" || typeof why !== "string") return bad(".changes");
    const row: PriceChange = { partner, side: side as PriceChange["side"], good: goodOf(saved["good"]), why, year: 0, month: 0, price: 0, noticeMonths: 0, told: 0, done: 0 };
    readNumbers("systems.trade", row, PRICE_CHANGE_NUMBERS, doc["changeNames"], saved["numbers"]);
    t.changes.push(row);
  }
  if (t.routes.length > 0) {
    t.policy = new Uint8Array(content.goods.length);
    t.units = new Int32Array(content.goods.length);
  }
  for (const { good, policy, units } of listOf(doc["policies"], ".policies")) {
    const code = TRADE_POLICIES.indexOf(policy as TradePolicy);
    if (code < 1 || !isCount(units) || t.routes.length === 0) return bad(".policies");
    const index = goodOf(good);
    t.policy[index] = code;
    t.units[index] = units;
  }
  if (!fits(content, t)) throw new SimLoadError("load.inconsistent", "the numbers of the trade routes do not fit one another");
  return t;
}

/** See the header: a town without routes adds nothing. */
export function hashTrade(h: number, t: TradeState): number {
  if (t.routes.length === 0) return h;
  const list = (from: number, values: ArrayLike<number>): number => {
    let sum = hashInt(from, values.length);
    for (let i = 0; i < values.length; i++) sum = hashInt(sum, values[i] as number);
    return sum;
  };
  h = hashInt(h, t.routes.length);
  for (let i = 0; i < t.routes.length; i++) {
    const route = t.routes[i] as RouteState;
    h = list(hashString(hashString(h, route.partner), route.kind), route.months);
    for (let k = 0; k < ROUTE_NUMBERS.length; k++) h = hashInt(h, route[ROUTE_NUMBERS[k] as RouteNumber]);
    for (const rows of [route.sells, route.buys]) {
      h = hashInt(h, rows.length);
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r] as TradeGood;
        h = hashInt(h, row.good);
        for (let k = 0; k < TRADE_GOOD_NUMBERS.length; k++) h = hashInt(h, row[TRADE_GOOD_NUMBERS[k] as TradeGoodNumber]);
      }
    }
  }
  h = hashInt(h, t.closures.length);
  for (let i = 0; i < t.closures.length; i++) {
    const row = t.closures[i] as Closure;
    h = hashInt(hashInt(hashInt(list(hashString(h, row.kind), row.months), row.year), row.noticeMonths), row.told);
  }
  h = hashInt(h, t.changes.length);
  for (let i = 0; i < t.changes.length; i++) {
    const row = t.changes[i] as PriceChange;
    h = hashInt(hashString(hashString(hashString(h, row.partner), row.side), row.why), row.good);
    for (let k = 0; k < PRICE_CHANGE_NUMBERS.length; k++) h = hashInt(h, row[PRICE_CHANGE_NUMBERS[k] as (typeof PRICE_CHANGE_NUMBERS)[number]]);
  }
  return list(list(h, t.policy), t.units);
}
