// The state of the caravans that visit a town (systems/mission/visitors.ts; decisions
// D_visiting_caravan, D_naveth_caravan, D_soku_bend_caravan), with everything that keeps it: how it starts,
// how it is saved, read back and hashed (docs/state-field-checklist.md). It is one section of the state and
// of the save document (`systems.visitors`), so that a mission without visitors carries an empty one and
// the shared lists of the city do not grow with it.
//
// CALLERS AND THE VISIT. `callers` holds who calls on the town, each with the terms the mission gave and with
// what is counted from visit to visit (`purseNext`, `giftGiven`). The other numbers are of the ONE visit
// there can be at a time; `turn` says whose it is, or whose the last one was. A new number of the visit is
// added to VISIT_NUMBERS: it is then saved, checked and hashed. The four lists of a caller (`terms`,
// `months`, `buys`, `wares`) are what the mission said; only `months` can change, when a newcomer takes one.
//
// THE HASH of a town with one caller, or none, is the one it had before there could be a second: what a
// second adds is hashed after everything else, and only where there is one. A town of mission 1 that
// nobody has been admitted to therefore keeps every hash it ever had.
//
// A CALLER WITH NO MONTH, NO WARE AND NO WISH is a guest from a far land (guest-state.ts): the calendar of the
// guests says when it comes, and its terms hold only what every visit needs.
import type { ContentDb, MissionDef } from "@rc/content";
import { SimLoadError } from "../../kernel/errors";
import { hashArray, hashInt } from "../../kernel/hash";

/** Kinds of ware a caravan sells, in the order their codes are stored. New ones are added at the end. */
export const WARE_KINDS = ["treat", "pack_animal", "good"] as const;
export type WareKind = (typeof WARE_KINDS)[number];
export const WARE_TREAT = 0;
export const WARE_PACK_ANIMAL = 1;
/** A good that goes into the town's stores, up to their room and to what the caravan carries. */
export const WARE_GOOD = 2;

/** Nobody is here and nobody is due. */
export const VISIT_NONE = 0;
/** The month of a visit has begun; the caravan waits until the town can receive it. */
export const VISIT_DUE = 1;
/** On the way in, or from a granary that is gone to the next one. */
export const VISIT_COMING = 2;
/** By the granary: the only stage in which one can trade. */
export const VISIT_STANDING = 3;
/** On the way out. */
export const VISIT_LEAVING = 4;

/** Numbers of `terms`, in this order. */
export const VISITOR_TERMS = 8;
/** First calendar year (from 1) and first month in it with a visit. */
export const TERM_FROM_YEAR = 0;
export const TERM_FROM_MONTH = 1;
/** Days a caravan waits for the town to be fit to receive it, and days it stays. */
export const TERM_WAIT_DAYS = 2;
export const TERM_STAY_DAYS = 3;
/** Fewest residents a town must have. */
export const TERM_RESIDENTS = 4;
export const TERM_PURSE_STEP = 5;
export const TERM_PURSE_MOST = 6;
/** Index into `ContentDb.walkers.kinds`. */
export const TERM_WALKER = 7;

/** Numbers of one good they buy: the good's index, rings for a unit. */
export const BUY_FIELDS = 2;
/**
 * Numbers of one ware they sell: kind, rings for one; residents it treats, mood, days (0 but for a treat);
 * the good's index plus one, units they carry on a visit, and units of the first load that are a gift (0 but
 * for a good).
 */
export const WARE_FIELDS = 8;
export const WARE_GOOD_PLUS_ONE = 5;
export const WARE_LOAD = 6;
export const WARE_GIFT = 7;

/** One caravan that calls on the town, with its terms. */
export interface CallerState {
  terms: Int32Array;
  /** Indices of the months on whose first day a visit falls due. */
  months: Uint8Array;
  buys: Int32Array;
  wares: Int32Array;
  /** Rings it brings when it sets out next. */
  purseNext: number;
  /** 1 once the gift of its first load was handed over: it is given once. */
  giftGiven: number;
}

export interface VisitorState {
  /** Who calls on this town: first the caravan of the mission, then those admitted later. */
  callers: CallerState[];
  /** Index into `callers`: whose visit this is, or was last. */
  turn: number;
  /** Indices into `callers` of those who wait outside until the one before them is home, the longest first; each at most once. */
  waiting: number[];
  stage: number;
  /** The day the visit fell due (DUE). */
  sinceDay: number;
  walkerPlusOne: number;
  /** Id of the store they stand by or walk to, plus one. */
  storePlusOne: number;
  /** Their last day; 0 until they have arrived. */
  lastDay: number;
  /** Rings they hold now. */
  purse: number;
  /** Rings they have paid out during this visit. */
  paid: number;
  /** Residents who were treated, the mood it gives when all were, and the tick on which it is over. */
  treated: number;
  treatMood: number;
  treatUntil: number;
  /** Units they still have to sell during this visit; 0 for a caravan that carries no good for the stores. */
  loadLeft: number;
}

/** The numbers of the visit, in their canonical order. */
export const VISIT_NUMBERS = [
  "stage", "sinceDay", "walkerPlusOne", "storePlusOne", "lastDay", "purse", "paid", "treated", "treatMood", "treatUntil", "loadLeft", "turn",
] as const;
type VisitNumber = (typeof VISIT_NUMBERS)[number];

export interface SavedCaller {
  terms: Int32Array;
  months: Uint8Array;
  buys: Int32Array;
  wares: Int32Array;
  purseNext: number;
  giftGiven: number;
}

export interface SavedVisitors {
  /** Names of the ware kinds in the order the codes of `wares` use. */
  wareKinds: string[];
  callers: SavedCaller[];
  waiting: Int32Array;
  numbers: Record<VisitNumber, number>;
}

/** A town nobody visits. */
export function noVisitors(): VisitorState {
  return {
    callers: [], turn: 0, waiting: [],
    stage: VISIT_NONE, sinceDay: 0, walkerPlusOne: 0, storePlusOne: 0, lastDay: 0, purse: 0, paid: 0,
    treated: 0, treatMood: 0, treatUntil: 0, loadLeft: 0,
  };
}

/** Whose visit this is, or was last; null in a town nobody calls on. */
export function callerNow(v: VisitorState): CallerState | null {
  return v.callers[v.turn] ?? null;
}

/** True when the four lists are terms this content can hold. */
function termsFit(content: ContentDb, c: CallerState): boolean {
  const { terms, months, buys, wares } = c;
  // See the header: a guest has none of the three.
  if ((months.length === 0) !== (buys.length + wares.length === 0)) return false;
  if (terms.length !== VISITOR_TERMS || buys.length % BUY_FIELDS !== 0 || wares.length % WARE_FIELDS !== 0) return false;
  for (const list of [terms, buys, wares]) for (let i = 0; i < list.length; i++) if ((list[i] as number) < 0 || (list[i] as number) > 1000000) return false;
  const monthCount = content.calendar.months.length;
  for (let i = 0; i < months.length; i++) if ((months[i] as number) >= monthCount) return false;
  for (let i = 0; i < buys.length; i += BUY_FIELDS) if ((buys[i] as number) >= content.goods.length || (buys[i + 1] as number) < 1) return false;
  let loads = 0;
  for (let i = 0; i < wares.length; i += WARE_FIELDS) {
    const kind = wares[i] as number;
    if (kind >= WARE_KINDS.length || (wares[i + 1] as number) < 1) return false;
    const [good, load, gift] = [wares[i + WARE_GOOD_PLUS_ONE] as number, wares[i + WARE_LOAD] as number, wares[i + WARE_GIFT] as number];
    // One load is counted (`loadLeft`), so one ware can be a good.
    if (kind === WARE_GOOD ? ++loads > 1 || good < 1 || good > content.goods.length || load < 1 || gift > load : good + load + gift !== 0) return false;
    if (kind === WARE_TREAT && ((wares[i + 2] as number) < 1 || (wares[i + 4] as number) < 1)) return false;
  }
  return (terms[TERM_FROM_YEAR] as number) >= 1 && (terms[TERM_FROM_MONTH] as number) < monthCount && (terms[TERM_WAIT_DAYS] as number) >= 1
    && (terms[TERM_STAY_DAYS] as number) >= 1 && (buys.length === 0 || (terms[TERM_PURSE_MOST] as number) >= 1) && (terms[TERM_WALKER] as number) < content.walkers.kinds.length;
}

/** One block of terms of a mission as the state keeps it. `yearBefore`: calendar years before the one its `fromYear` counts from. */
export function readCaller(content: ContentDb, block: unknown, yearBefore: number): CallerState {
  const given = block as Record<string, unknown>;
  const bad = (): never => { throw new SimLoadError("load.badShape", "mission visitors"); };
  const whole = (from: Record<string, unknown>, name: string): number => {
    const value = from[name];
    return typeof value === "number" && (value | 0) === value && value >= 0 ? value : bad();
  };
  const list = (name: string): Record<string, unknown>[] => (Array.isArray(given[name]) ? given[name] as Record<string, unknown>[] : bad());
  const terms = Int32Array.of(
    yearBefore + whole(given, "fromYear"), whole(given, "fromMonth"), whole(given, "waitDays"), whole(given, "stayDays"), whole(given, "residents"),
    whole(given, "purseStep"), whole(given, "purseMost"), whole(given, "walker"),
  );
  const months = given["months"];
  if (!Array.isArray(months)) return bad();
  for (let i = 0; i < months.length; i++) if (typeof months[i] !== "number" || months[i] < 0 || months[i] > 255) return bad();
  const buys = Int32Array.from(list("buys").flatMap((row) => [whole(row, "good"), whole(row, "price")]));
  const wares = Int32Array.from(list("wares").flatMap((row) => {
    const kind = WARE_KINDS.indexOf(row["kind"] as WareKind);
    if (kind < 0) return bad();
    const stored = kind === WARE_GOOD ? [whole(row, "good") + 1, whole(row, "load"), whole(row, "gift")] : [0, 0, 0];
    return [kind, whole(row, "price"), whole(row, "residents"), whole(row, "mood"), whole(row, "days"), ...stored];
  }));
  const caller: CallerState = { terms, months: Uint8Array.from(months as number[]), buys, wares, purseNext: whole(given, "purseFirst"), giftGiven: 0 };
  return termsFit(content, caller) ? caller : bad();
}

/** The visitors of a mission as the state keeps them. None when it names none or is not held to a purse. */
export function readVisitors(content: ContentDb, mission: MissionDef): VisitorState {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly startYear?: unknown; readonly visitors?: unknown };
  const v = noVisitors();
  if (spec.visitors === undefined || spec.visitors === null) return v;
  const caller = readCaller(content, spec.visitors, (typeof spec.startYear === "number" ? spec.startYear : 1) - 1);
  if (typeof spec.startFunds === "number") v.callers.push(caller);
  return v;
}

/**
 * The caravans a mission names beside its own (D_imrel_in_mission_2), as callers behind all there are: a town in progress takes them there
 * too (visitors.ts, "letVisitorsBuy"), and the guests know their callers by number.
 */
export function moreCallers(content: ContentDb, mission: MissionDef): CallerState[] {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly startYear?: unknown; readonly moreVisitors?: unknown };
  if (!Array.isArray(spec.moreVisitors) || typeof spec.startFunds !== "number") return [];
  const before = (typeof spec.startYear === "number" ? spec.startYear : 1) - 1;
  return spec.moreVisitors.map((block: unknown) => readCaller(content, block, before));
}

/** The good a caravan carries for the stores as the place of its row in `wares`, or -1. */
export function goodWareOf(c: CallerState): number {
  for (let k = 0; k < c.wares.length; k += WARE_FIELDS) if (c.wares[k] === WARE_GOOD) return k;
  return -1;
}

/** True for a caravan that sells something to eat: it calls on a hungry town too. */
export function bringsFood(content: ContentDb, c: CallerState): boolean {
  const k = goodWareOf(c);
  return k >= 0 && content.goods[(c.wares[k + WARE_GOOD_PLUS_ONE] as number) - 1]?.category === "food";
}

/** The part of the mood a treat gives now: in proportion to how many of the present residents had some. */
export function treatMoodOf(v: VisitorState, tick: number, residents: number): number {
  if (residents <= 0 || tick >= v.treatUntil) return 0;
  return ((v.treatMood * (v.treated < residents ? v.treated : residents)) / residents) | 0;
}

// ------------------------------------------------------------------------ save and hash

export function encodeVisitors(v: VisitorState): SavedVisitors {
  const numbers = {} as Record<VisitNumber, number>;
  for (let i = 0; i < VISIT_NUMBERS.length; i++) numbers[VISIT_NUMBERS[i] as VisitNumber] = v[VISIT_NUMBERS[i] as VisitNumber];
  return {
    wareKinds: [...WARE_KINDS],
    callers: v.callers.map((c) => ({ terms: c.terms.slice(), months: c.months.slice(), buys: c.buys.slice(), wares: c.wares.slice(), purseNext: c.purseNext, giftGiven: c.giftGiven })),
    waiting: Int32Array.from(v.waiting),
    numbers,
  };
}

const isCount = (value: unknown): value is number => typeof value === "number" && (value | 0) === value && value >= 0;

/** Reads the section of a save. `goodOf` and `walkerOf` turn a saved index into the present one or throw. */
export function decodeVisitors(given: unknown, content: ContentDb, goodOf: (index: number) => number, walkerOf: (index: number) => number): VisitorState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.visitors${what}`); };
  if (typeof given !== "object" || given === null) return bad("");
  const { wareKinds, callers, waiting, numbers } = given as { readonly [K in keyof SavedVisitors]?: unknown };
  if (!Array.isArray(callers) || !Array.isArray(wareKinds) || !(waiting instanceof Int32Array) || typeof numbers !== "object" || numbers === null) return bad("");
  const v = noVisitors();
  for (let n = 0; n < callers.length; n++) {
    const at = `.callers[${String(n)}]`;
    const saved: unknown = callers[n];
    if (typeof saved !== "object" || saved === null) return bad(at);
    const { terms, months, buys, wares, purseNext, giftGiven } = saved as { readonly [K in keyof SavedCaller]?: unknown };
    if (!(terms instanceof Int32Array) || !(months instanceof Uint8Array) || !(buys instanceof Int32Array) || !(wares instanceof Int32Array) || !isCount(purseNext) || !isCount(giftGiven)) return bad(at);
    const c: CallerState = { terms: terms.slice(), months: months.slice(), buys: buys.slice(), wares: wares.slice(), purseNext, giftGiven };
    if (c.terms.length === VISITOR_TERMS) c.terms[TERM_WALKER] = walkerOf(c.terms[TERM_WALKER] as number);
    for (let i = 0; i < c.buys.length; i += BUY_FIELDS) c.buys[i] = goodOf(c.buys[i] as number);
    for (let i = 0; i < c.wares.length; i += WARE_FIELDS) {
      const kind = WARE_KINDS.indexOf(wareKinds[c.wares[i] as number] as WareKind);
      if (kind < 0) throw new SimLoadError("load.unknownContentId", `ware kind "${String(wareKinds[c.wares[i] as number])}"`);
      c.wares[i] = kind;
      const good = c.wares[i + WARE_GOOD_PLUS_ONE] as number;
      if (good > 0) c.wares[i + WARE_GOOD_PLUS_ONE] = goodOf(good - 1) + 1;
    }
    if (!termsFit(content, c)) return bad(`${at} terms`);
    v.callers.push(c);
  }
  for (let i = 0; i < VISIT_NUMBERS.length; i++) {
    const name = VISIT_NUMBERS[i] as VisitNumber;
    const value = (numbers as Record<string, unknown>)[name];
    if (!isCount(value)) return bad(`.${name}`);
    v[name] = value;
  }
  v.waiting = Array.from(waiting);
  const now = callerNow(v);
  const row = now === null ? -1 : goodWareOf(now);
  const out = v.stage === VISIT_COMING || v.stage === VISIT_STANDING || v.stage === VISIT_LEAVING;
  if (v.stage > VISIT_LEAVING || (now === null && (v.stage !== VISIT_NONE || v.turn !== 0)) || (!out && v.walkerPlusOne !== 0) || (v.stage === VISIT_STANDING && v.lastDay === 0)
    || v.callers.some((c) => c.giftGiven > 1) || v.waiting.some((n, i) => n < 0 || n >= v.callers.length || v.waiting.indexOf(n) !== i) || (v.callers.length < 2 && v.waiting.length > 0)
    || v.loadLeft > (now === null || row < 0 ? 0 : (now.wares[row + WARE_LOAD] as number))) {
    throw new SimLoadError("load.inconsistent", "the visiting caravan does not fit its terms");
  }
  return v;
}

const NO_LIST = new Int32Array(0);

function hashLists(h: number, c: CallerState | null): number {
  for (const list of c === null ? [NO_LIST, NO_LIST, NO_LIST, NO_LIST] : [c.terms, c.months, c.buys, c.wares]) {
    h = hashInt(h, list.length);
    h = hashArray(h, list, list.length);
  }
  return h;
}

/** See the header: the order is that of a town with one caller, and what a second adds comes behind it. */
export function hashVisitors(h: number, v: VisitorState): number {
  const first = v.callers[0] ?? null;
  for (const value of [v.stage, v.sinceDay, v.walkerPlusOne, v.storePlusOne, v.lastDay, v.purse, first?.purseNext ?? 0, v.paid, v.treated, v.treatMood, v.treatUntil, v.loadLeft, first?.giftGiven ?? 0]) {
    h = hashInt(h, value);
  }
  h = hashLists(h, first);
  if (v.callers.length < 2) return h;
  h = hashInt(hashInt(h, v.turn), (v.waiting[0] ?? -1) + 1);
  for (let i = 1; i < v.callers.length; i++) {
    const c = v.callers[i] as CallerState;
    h = hashLists(hashInt(hashInt(h, c.purseNext), c.giftGiven), c);
  }
  // More than one could not wait before there were guests.
  for (let i = 1; i < v.waiting.length; i++) h = hashInt(h, (v.waiting[i] as number) + 1);
  return h;
}
