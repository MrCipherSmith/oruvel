// The state of the caravans that visit a town (systems/mission/visitors.ts; decision
// D_visiting_caravan, D_naveth_caravan), with everything that keeps it: how it starts, how it is saved, read back
// and hashed (docs/state-field-checklist.md). It is one section of the state and of the save
// document (`systems.visitors`), so that a mission without visitors carries an empty one and the
// shared lists of the city do not grow with it.
//
// A new number is added to VISITOR_NUMBERS: it is then saved, checked and hashed. The four lists
// (`terms`, `months`, `buys`, `wares`) are what the mission said and never change.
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

export interface VisitorState {
  terms: Int32Array;
  /** Indices of the months on whose first day a visit falls due. */
  months: Uint8Array;
  buys: Int32Array;
  wares: Int32Array;
  stage: number;
  /** The day the visit fell due (DUE). */
  sinceDay: number;
  walkerPlusOne: number;
  /** Id of the store they stand by or walk to, plus one. */
  storePlusOne: number;
  /** Their last day; 0 until they have arrived. */
  lastDay: number;
  /** Rings they hold now, and rings they bring when they set out next. */
  purse: number;
  purseNext: number;
  /** Rings they have paid out during this visit. */
  paid: number;
  /** Residents who were treated, the mood it gives when all were, and the tick on which it is over. */
  treated: number;
  treatMood: number;
  treatUntil: number;
  /** Units they still have to sell during this visit; 0 for a caravan that carries no good for the stores. */
  loadLeft: number;
  /** 1 once the gift of the first load was handed over: it is given once. */
  giftGiven: number;
}

/** The numbers of the section, in their canonical order. */
export const VISITOR_NUMBERS = [
  "stage", "sinceDay", "walkerPlusOne", "storePlusOne", "lastDay", "purse", "purseNext", "paid", "treated", "treatMood", "treatUntil", "loadLeft", "giftGiven",
] as const;
type VisitorNumber = (typeof VISITOR_NUMBERS)[number];

export interface SavedVisitors {
  /** Names of the ware kinds in the order the codes of `wares` use. */
  wareKinds: string[];
  terms: Int32Array;
  months: Uint8Array;
  buys: Int32Array;
  wares: Int32Array;
  numbers: Record<VisitorNumber, number>;
}

/** A town nobody visits. */
export function noVisitors(): VisitorState {
  return {
    terms: new Int32Array(0), months: new Uint8Array(0), buys: new Int32Array(0), wares: new Int32Array(0),
    stage: VISIT_NONE, sinceDay: 0, walkerPlusOne: 0, storePlusOne: 0, lastDay: 0, purse: 0, purseNext: 0, paid: 0,
    treated: 0, treatMood: 0, treatUntil: 0, loadLeft: 0, giftGiven: 0,
  };
}

/** True when the four lists are terms this content can hold, or none at all. */
function termsFit(content: ContentDb, v: VisitorState): boolean {
  const { terms, months, buys, wares } = v;
  if (terms.length === 0) return months.length === 0 && buys.length === 0 && wares.length === 0;
  if (terms.length !== VISITOR_TERMS || months.length === 0 || buys.length + wares.length === 0 || buys.length % BUY_FIELDS !== 0 || wares.length % WARE_FIELDS !== 0) return false;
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

/** The visitors of a mission as the state keeps them. None when it names none or is not held to a purse. */
export function readVisitors(content: ContentDb, mission: MissionDef): VisitorState {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly startYear?: unknown; readonly visitors?: unknown };
  const v = noVisitors();
  const given = spec.visitors as Record<string, unknown> | null | undefined;
  if (given === undefined || given === null) return v;
  const bad = (): never => { throw new SimLoadError("load.badShape", "mission visitors"); };
  const whole = (from: Record<string, unknown>, name: string): number => {
    const value = from[name];
    return typeof value === "number" && (value | 0) === value && value >= 0 ? value : bad();
  };
  const list = (name: string): Record<string, unknown>[] => (Array.isArray(given[name]) ? given[name] as Record<string, unknown>[] : bad());
  const startYear = typeof spec.startYear === "number" ? spec.startYear : 1;
  v.terms = Int32Array.of(
    startYear - 1 + whole(given, "fromYear"), whole(given, "fromMonth"), whole(given, "waitDays"), whole(given, "stayDays"), whole(given, "residents"),
    whole(given, "purseStep"), whole(given, "purseMost"), whole(given, "walker"),
  );
  const months = given["months"];
  if (!Array.isArray(months)) return bad();
  for (let i = 0; i < months.length; i++) if (typeof months[i] !== "number" || months[i] < 0 || months[i] > 255) return bad();
  v.months = Uint8Array.from(months as number[]);
  v.buys = Int32Array.from(list("buys").flatMap((row) => [whole(row, "good"), whole(row, "price")]));
  v.wares = Int32Array.from(list("wares").flatMap((row) => {
    const kind = WARE_KINDS.indexOf(row["kind"] as WareKind);
    if (kind < 0) return bad();
    const stored = kind === WARE_GOOD ? [whole(row, "good") + 1, whole(row, "load"), whole(row, "gift")] : [0, 0, 0];
    return [kind, whole(row, "price"), whole(row, "residents"), whole(row, "mood"), whole(row, "days"), ...stored];
  }));
  v.purseNext = whole(given, "purseFirst");
  if (!termsFit(content, v)) return bad();
  return typeof spec.startFunds === "number" ? v : noVisitors();
}

/** The good a caravan carries for the stores as the place of its row in `wares`, or -1. */
export function goodWareOf(v: VisitorState): number {
  for (let k = 0; k < v.wares.length; k += WARE_FIELDS) if (v.wares[k] === WARE_GOOD) return k;
  return -1;
}

/** True for a caravan that sells something to eat: it calls on a hungry town too. */
export function bringsFood(content: ContentDb, v: VisitorState): boolean {
  const k = goodWareOf(v);
  return k >= 0 && content.goods[(v.wares[k + WARE_GOOD_PLUS_ONE] as number) - 1]?.category === "food";
}

/** The part of the mood a treat gives now: in proportion to how many of the present residents had some. */
export function treatMoodOf(v: VisitorState, tick: number, residents: number): number {
  if (residents <= 0 || tick >= v.treatUntil) return 0;
  return ((v.treatMood * (v.treated < residents ? v.treated : residents)) / residents) | 0;
}

// ------------------------------------------------------------------------ save and hash

export function encodeVisitors(v: VisitorState): SavedVisitors {
  const numbers = {} as Record<VisitorNumber, number>;
  for (let i = 0; i < VISITOR_NUMBERS.length; i++) numbers[VISITOR_NUMBERS[i] as VisitorNumber] = v[VISITOR_NUMBERS[i] as VisitorNumber];
  return { wareKinds: [...WARE_KINDS], terms: v.terms.slice(), months: v.months.slice(), buys: v.buys.slice(), wares: v.wares.slice(), numbers };
}

/** Reads the section of a save. `goodOf` and `walkerOf` turn a saved index into the present one or throw. */
export function decodeVisitors(given: unknown, content: ContentDb, goodOf: (index: number) => number, walkerOf: (index: number) => number): VisitorState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.visitors${what}`); };
  if (typeof given !== "object" || given === null) return bad("");
  const saved = given as { readonly [K in keyof SavedVisitors]?: unknown };
  const { wareKinds, terms, months, buys, wares, numbers } = saved;
  if (!(terms instanceof Int32Array) || !(months instanceof Uint8Array) || !(buys instanceof Int32Array) || !(wares instanceof Int32Array)
    || !Array.isArray(wareKinds) || typeof numbers !== "object" || numbers === null) return bad("");
  const v = noVisitors();
  v.terms = terms.slice();
  v.months = months.slice();
  v.buys = buys.slice();
  v.wares = wares.slice();
  if (v.terms.length === VISITOR_TERMS) v.terms[TERM_WALKER] = walkerOf(v.terms[TERM_WALKER] as number);
  for (let i = 0; i < v.buys.length; i += BUY_FIELDS) v.buys[i] = goodOf(v.buys[i] as number);
  for (let i = 0; i < v.wares.length; i += WARE_FIELDS) {
    const kind = WARE_KINDS.indexOf(wareKinds[v.wares[i] as number] as WareKind);
    if (kind < 0) throw new SimLoadError("load.unknownContentId", `ware kind "${String(wareKinds[v.wares[i] as number])}"`);
    v.wares[i] = kind;
    const good = v.wares[i + WARE_GOOD_PLUS_ONE] as number;
    if (good > 0) v.wares[i + WARE_GOOD_PLUS_ONE] = goodOf(good - 1) + 1;
  }
  if (!termsFit(content, v)) return bad(" terms");
  for (let i = 0; i < VISITOR_NUMBERS.length; i++) {
    const name = VISITOR_NUMBERS[i] as VisitorNumber;
    const value = (numbers as Record<string, unknown>)[name];
    if (typeof value !== "number" || (value | 0) !== value || value < 0) return bad(`.${name}`);
    v[name] = value;
  }
  const out = v.stage === VISIT_COMING || v.stage === VISIT_STANDING || v.stage === VISIT_LEAVING;
  if (v.stage > VISIT_LEAVING || (v.terms.length === 0 && v.stage !== VISIT_NONE) || (!out && v.walkerPlusOne !== 0) || (v.stage === VISIT_STANDING && v.lastDay === 0)
    || v.giftGiven > 1 || v.loadLeft > (goodWareOf(v) < 0 ? 0 : (v.wares[goodWareOf(v) + WARE_LOAD] as number))) {
    throw new SimLoadError("load.inconsistent", "the visiting caravan does not fit its terms");
  }
  return v;
}

export function hashVisitors(h: number, v: VisitorState): number {
  for (let i = 0; i < VISITOR_NUMBERS.length; i++) h = hashInt(h, v[VISITOR_NUMBERS[i] as VisitorNumber]);
  for (const list of [v.terms, v.months, v.buys, v.wares]) {
    h = hashInt(h, list.length);
    h = hashArray(h, list, list.length);
  }
  return h;
}
