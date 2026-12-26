// The block `visitors` of a mission file: the caravan that comes by itself (PRD FR-TRAD-10).
// It may buy (then it brings a purse), sell, or both; one of the two it must. The list
// `laterVisitors` holds the same terms for the caravans of towns the player finishes later
// (D_soku_bend_caravan). Such a one names their mission (`from`) and no first visit: that comes as
// soon as it is admitted. The months it names are taken from the mission's own caravan.
import type { BuildingKindDef, CalendarDef, GoodDef, LaterVisitorsDef, VisitorWareDef, VisitorsDef, WalkersDef } from "../schema/types";
import { ContentError, asArray, asEnum, asId, asInt, asObject, refIndex, refIndices, rejectUnknownKeys, requireNote, requireUniqueIds } from "../schema/validate";

const MAX_AMOUNT = 1000000;
const WARES = ["treat", "pack_animal", "good"] as const;

export interface VisitorRefs {
  readonly calendar: CalendarDef;
  readonly goods: readonly GoodDef[];
  readonly walkers: WalkersDef;
}

type Visits = Pick<VisitorsDef, "months" | "waitDays" | "stayDays">;

/** One caravan at a time: the longest visit is over, the way home included, before the next can fall due. */
function checkCalendar(callers: readonly Visits[], { calendar }: VisitorRefs, path: string): void {
  const year = calendar.months.length;
  const visits = callers.flatMap((caller) => caller.months.map((month) => ({ month, days: caller.waitDays + caller.stayDays })));
  for (const a of visits) {
    for (const b of visits) {
      const between = ((b.month - a.month + year) % year || year) * calendar.daysPerMonth;
      if (between < a.days + calendar.daysPerMonth) throw new ContentError(path, "a visit could fall due before the one before it is over");
    }
  }
}

/**
 * Caravans beside the mission's own, from its founding on (D_imrel_in_mission_2). They share the year, so no month belongs to two.
 * What is asked of their days is less than of one caravan's own visits: whoever comes while another is still there waits
 * outside, and that takes a town that kept the one before waiting. Without such a wait every visit, its way home
 * included, is over before the next falls due.
 */
export function compileMoreVisitors(raw: unknown, path: string, refs: VisitorRefs, allowed: readonly BuildingKindDef[], own: VisitorsDef | null): VisitorsDef[] {
  if (own === null) throw new ContentError(path, "a mission without a caravan of its own has none beside it");
  const more = asArray(raw, path, 1).map((entry, i) => compileVisitors(entry, `${path}[${String(i)}]`, refs, allowed));
  const callers = [own, ...more];
  requireUniqueIds(callers.map((row) => `walker ${String(row.walker)}`), path);
  requireUniqueIds(callers.flatMap((row) => row.months.map((month) => `month ${String(month)}`)), path);
  const year = refs.calendar.months.length;
  const visits = callers.flatMap((row) => row.months.map((month) => ({ month, stayDays: row.stayDays })));
  for (const a of visits) {
    for (const b of visits) {
      const between = ((b.month - a.month + year) % year || year) * refs.calendar.daysPerMonth;
      if (between < a.stayDays) throw new ContentError(path, "a visit could fall due before the one before it has stood its days");
    }
  }
  return more;
}

/** The caravans of later towns, beside the mission's own. */
export function compileLaterVisitors(raw: unknown, path: string, refs: VisitorRefs, allowed: readonly BuildingKindDef[], own: VisitorsDef | null): LaterVisitorsDef[] {
  const later = asArray(raw, path, 0).map((entry, i): LaterVisitorsDef => {
    const at = `${path}[${String(i)}]`;
    const { from, ...terms } = asObject(entry, at);
    return { ...compileTerms(terms, at, refs, allowed), fromYear: 1, fromMonth: 0, from: asId(from, `${at}.from`) };
  });
  requireUniqueIds(later.map((row) => row.from), path);
  requireUniqueIds([...(own === null ? [] : [own]), ...later].map((row) => `walker ${String(row.walker)}`), path);
  let callers: Visits[] = own === null ? [] : [own];
  for (const row of later) {
    callers = [...callers.map((caller) => ({ ...caller, months: caller.months.filter((month) => !row.months.includes(month)) })), row];
    if (callers.some((caller) => caller.months.length === 0)) throw new ContentError(path, "a caravan would have no month left");
    checkCalendar(callers, refs, path);
  }
  return later;
}

/** The caravan of the mission itself. */
export function compileVisitors(raw: unknown, path: string, refs: VisitorRefs, allowed: readonly BuildingKindDef[]): VisitorsDef {
  const { first: given, ...terms } = asObject(raw, path);
  const first = asObject(given, `${path}.first`);
  rejectUnknownKeys(first, `${path}.first`, ["year", "month"]);
  return {
    ...compileTerms(terms, path, refs, allowed),
    fromYear: asInt(first["year"], `${path}.first.year`, 1, 1000), fromMonth: refIndex(refs.calendar.months, first["month"], `${path}.first.month`, "month"),
  };
}

/** All a caravan is known by, but for its first visit. */
function compileTerms(raw: unknown, path: string, refs: VisitorRefs, allowed: readonly BuildingKindDef[]): Omit<VisitorsDef, "fromYear" | "fromMonth"> {
  const doc = asObject(raw, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "months", "waitDays", "stayDays", "residents", "walker", "purse", "buys", "wares"]);
  const { months } = refs.calendar;
  const waitDays = asInt(doc["waitDays"], `${path}.waitDays`, 1, refs.calendar.daysPerMonth * months.length);
  const stayDays = asInt(doc["stayDays"], `${path}.stayDays`, 1, refs.calendar.daysPerMonth * months.length);
  const visits = refIndices(months, doc["months"], `${path}.months`, "month", 1);
  checkCalendar([{ months: visits, waitDays, stayDays }], refs, `${path}.months`);

  const buys = asArray(doc["buys"], `${path}.buys`, 0).map((entry, i) => {
    const at = `${path}.buys[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["good", "price"]);
    const good = refIndex(refs.goods, row["good"], `${at}.good`, "good");
    const category = (refs.goods[good] as GoodDef).category;
    if (!allowed.some((kind) => kind.storage?.accepts.includes(category) === true)) throw new ContentError(`${at}.good`, "no allowed store keeps it");
    return { good, price: asInt(row["price"], `${at}.price`, 1, MAX_AMOUNT) };
  });
  requireUniqueIds(buys.map((row) => String(row.good)), `${path}.buys`);
  if (buys.length === 0 && doc["purse"] !== undefined) throw new ContentError(`${path}.purse`, "a caravan that buys nothing has no use for a purse");
  const purse = buys.length === 0 ? null : asObject(doc["purse"], `${path}.purse`);
  if (purse !== null) rejectUnknownKeys(purse, `${path}.purse`, ["first", "step", "most"]);
  const purseFirst = purse === null ? 0 : asInt(purse["first"], `${path}.purse.first`, 1, MAX_AMOUNT);

  const wares = asArray(doc["wares"], `${path}.wares`, 0).map((entry, i): VisitorWareDef => {
    const at = `${path}.wares[${String(i)}]`;
    const row = asObject(entry, at);
    const kind = asEnum(row["kind"], `${at}.kind`, WARES);
    const price = asInt(row["price"], `${at}.price`, 1, MAX_AMOUNT);
    if (kind === "pack_animal") {
      rejectUnknownKeys(row, at, ["kind", "price"]);
      if (!allowed.some((store) => (store.storage?.packAnimalHands ?? 0) > 0)) throw new ContentError(`${at}.kind`, "no allowed store has a yard for it (storage.packAnimalHands)");
      return { kind, price, good: -1, residents: 0, mood: 0, days: 0, load: 0, gift: 0 };
    }
    rejectUnknownKeys(row, at, kind === "good" ? ["kind", "price", "good", "load", "gift"] : ["kind", "price", "good", "residents", "mood", "days"]);
    const good = refIndex(refs.goods, row["good"], `${at}.good`, "good");
    // Never dearer to buy from us than to sell to us: else a good could be turned round for profit.
    const bought = buys.find((other) => other.good === good);
    if (bought !== undefined && bought.price >= price) throw new ContentError(`${at}.price`, "they must ask more for a good than they pay for it");
    if (kind === "good") {
      const { category } = refs.goods[good] as GoodDef;
      // What a town lacks "until the harvest" is counted for what it eats.
      if (category !== "food") throw new ContentError(`${at}.good`, "expected something to eat");
      if (!allowed.some((store) => store.storage?.accepts.includes(category) === true)) throw new ContentError(`${at}.good`, "no allowed store keeps it");
      const load = asInt(row["load"], `${at}.load`, 1, MAX_AMOUNT);
      return { kind, price, good, residents: 0, mood: 0, days: 0, load, gift: asInt(row["gift"], `${at}.gift`, 0, load) };
    }
    return {
      kind, price, good, residents: asInt(row["residents"], `${at}.residents`, 1, MAX_AMOUNT),
      mood: asInt(row["mood"], `${at}.mood`, 1, 100), days: asInt(row["days"], `${at}.days`, 1, 10000), load: 0, gift: 0,
    };
  });
  requireUniqueIds(wares.map((row) => row.kind), `${path}.wares`);
  if (buys.length + wares.length === 0) throw new ContentError(path, "a caravan that neither buys nor sells");
  const walker = refIndex(refs.walkers.kinds, doc["walker"], `${path}.walker`, "walker");
  if (refs.walkers.kinds[walker]?.behaviour !== "destination" || !refs.walkers.kinds[walker].offRoad) {
    throw new ContentError(`${path}.walker`, "expected a destination walker that may leave the road");
  }

  return {
    months: visits, waitDays, stayDays, residents: asInt(doc["residents"], `${path}.residents`, 1, MAX_AMOUNT), walker,
    purseFirst, purseStep: purse === null ? 0 : asInt(purse["step"], `${path}.purse.step`, 0, MAX_AMOUNT),
    purseMost: purse === null ? 0 : asInt(purse["most"], `${path}.purse.most`, purseFirst, MAX_AMOUNT),
    buys, wares,
  };
}
