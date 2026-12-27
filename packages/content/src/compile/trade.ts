// The block `trade` of a mission file (PRD FR-TRAD-01 to 08).
import { ROUTE_KINDS } from "../schema/trade";
import type { PriceChangeDef, RouteClosureDef, TradeDef, TradeGoodDef, TradeRouteDef } from "../schema/trade";
import type { BuildingKindDef, CalendarDef, FloodDef, GoodDef } from "../schema/types";
import { ContentError, asArray, asEnum, asId, asInt, asObject, refIndex, refIndices, rejectUnknownKeys, requireUniqueIds } from "../schema/validate";

// Typing-slip guards, not gameplay rules.
const MAX_AMOUNT = 1000000;
const MAX_PRICE = 10000;
const MAX_UNITS = 10000;
const MAX_YEAR = 100000;
const MAX_ROUTES = 30;

export interface TradeRefs {
  readonly calendar: CalendarDef;
  readonly goods: readonly GoodDef[];
  readonly flood: FloodDef;
}

function monthsOf(raw: unknown, path: string, calendar: CalendarDef): number[] {
  return refIndices(calendar.months, raw, path, "month", 1).sort((a, b) => a - b);
}

function compileGoods(raw: unknown, path: string, goods: readonly GoodDef[]): TradeGoodDef[] {
  const rows = asArray(raw, path, 0).map((entry, i): TradeGoodDef => {
    const at = `${path}[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["good", "price", "quota"]);
    return { good: refIndex(goods, row["good"], `${at}.good`, "good"), price: asInt(row["price"], `${at}.price`, 1, MAX_PRICE), quota: asInt(row["quota"], `${at}.quota`, 1, MAX_UNITS) };
  });
  if (new Set(rows.map((row) => row.good)).size !== rows.length) throw new ContentError(path, "a good stands here twice");
  return rows;
}

function compileRoute(raw: unknown, path: string, refs: TradeRefs, allowed: readonly BuildingKindDef[]): TradeRouteDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["partner", "kind", "cost", "months", "load", "stayDays", "sells", "buys"]);
  const kind = asEnum(doc["kind"], `${path}.kind`, ROUTE_KINDS);
  if (!allowed.some((entry) => entry.storage?.trades === kind)) throw new ContentError(`${path}.kind`, `the mission allows no building that receives a ${kind} route`);
  const months = monthsOf(doc["months"], `${path}.months`, refs.calendar);
  // No boat travels while the water stands at its highest (PRD FR-TRAD-03).
  if (kind === "river" && refs.flood.curve.some((point) => point.percentOfPeak === 100 && months.includes((point.dayOfYear / refs.calendar.daysPerMonth) | 0))) {
    throw new ContentError(`${path}.months`, "no boat travels in a month of the highest water");
  }
  const [sells, buys] = [compileGoods(doc["sells"], `${path}.sells`, refs.goods), compileGoods(doc["buys"], `${path}.buys`, refs.goods)];
  if (sells.length + buys.length === 0) throw new ContentError(path, "a partner who neither sells nor buys");
  return {
    partner: asId(doc["partner"], `${path}.partner`), kind, months, sells, buys, cost: asInt(doc["cost"], `${path}.cost`, 0, MAX_AMOUNT),
    load: asInt(doc["load"], `${path}.load`, 1, MAX_UNITS), stayDays: asInt(doc["stayDays"], `${path}.stayDays`, 1, refs.calendar.daysPerMonth),
  };
}

function compilePriceChanges(raw: unknown, path: string, { calendar, goods }: TradeRefs, routes: readonly TradeRouteDef[], startYear: number): PriceChangeDef[] {
  const rows = asArray(raw, path, 0).map((entry, i): PriceChangeDef => {
    const at = `${path}[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["partner", "side", "good", "year", "month", "price", "noticeMonths", "why"]);
    const partner = asId(row["partner"], `${at}.partner`);
    const side = asEnum(row["side"], `${at}.side`, ["buys", "sells"] as const);
    const good = refIndex(goods, row["good"], `${at}.good`, "good");
    if (routes.find((route) => route.partner === partner)?.[side].some((one) => one.good === good) !== true) throw new ContentError(at, `${partner} does not trade this good that way`);
    return {
      partner, side, good, price: asInt(row["price"], `${at}.price`, 1, MAX_PRICE), why: asId(row["why"], `${at}.why`),
      // As for a closure: a change in the year of the founding could not be foretold.
      year: asInt(row["year"], `${at}.year`, startYear + 1, MAX_YEAR), month: refIndex(calendar.months, row["month"], `${at}.month`, "month"),
      noticeMonths: asInt(row["noticeMonths"], `${at}.noticeMonths`, 1, calendar.months.length),
    };
  });
  requireUniqueIds(rows.map((row) => [row.partner, row.side, row.good, row.year, row.month].join(" ")), path);
  return rows.sort((a, b) => a.year - b.year || a.month - b.month);
}

/** `dearer`: percent by which partners may come to pay more than their prices say. */
export function compileTrade(raw: unknown, path: string, refs: TradeRefs, allowed: readonly BuildingKindDef[], startYear: number, dearer = 0): TradeDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["routes", "closures", "priceChanges"]);
  const list = asArray(doc["routes"], `${path}.routes`, 1);
  if (list.length > MAX_ROUTES) throw new ContentError(`${path}.routes`, `more than ${String(MAX_ROUTES)} routes`);
  const routes = list.map((entry, i) => compileRoute(entry, `${path}.routes[${String(i)}]`, refs, allowed));
  requireUniqueIds(routes.map((route) => route.partner), `${path}.routes`);
  const priceChanges = compilePriceChanges(doc["priceChanges"] ?? [], `${path}.priceChanges`, refs, routes, startYear);
  // Buying is dearer than selling for one good, whoever the partner is (PRD FR-TRAD-06): else rings could be made by carrying it through.
  // Every price a good ever has is held against every other: which of them meet depends on the dates alone, and dates are easily moved.
  const pricesOf = (route: TradeRouteDef, side: PriceChangeDef["side"], good: number): number[] =>
    [...route[side], ...priceChanges.filter((row) => row.partner === route.partner && row.side === side)].filter((row) => row.good === good).map((row) => row.price);
  for (const route of routes) {
    for (const { good } of route.sells) {
      const least = Math.min(...pricesOf(route, "sells", good));
      const dear = routes.find((other) => pricesOf(other, "buys", good).some((price) => price * (100 + dearer) >= least * 100));
      if (dear !== undefined) throw new ContentError(`${path}.routes`, `${route.partner} sells ${refs.goods[good]?.id ?? ""} for no more than ${dear.partner} pays`);
    }
  }
  const closures = asArray(doc["closures"] ?? [], `${path}.closures`, 0).map((entry, i): RouteClosureDef => {
    const at = `${path}.closures[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["kind", "year", "months", "noticeMonths"]);
    const kind = asEnum(row["kind"], `${at}.kind`, ROUTE_KINDS);
    if (!routes.some((route) => route.kind === kind)) throw new ContentError(`${at}.kind`, "no partner comes this way");
    return {
      // Not in the year a town is founded in: nothing could be foretold.
      kind, year: asInt(row["year"], `${at}.year`, startYear + 1, MAX_YEAR), months: monthsOf(row["months"], `${at}.months`, refs.calendar),
      noticeMonths: asInt(row["noticeMonths"], `${at}.noticeMonths`, 1, refs.calendar.months.length),
    };
  });
  return { routes, closures, priceChanges };
}
