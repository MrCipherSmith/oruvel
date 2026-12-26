// What a town keeps of the things it owes to the rest of the valley (decision D_valley_share_and_requests): the
// valley's share (systems/economy/share.ts), the requests and the Kept Word (requests.ts), with everything that keeps
// them: how they start, how they are saved, read back and hashed (docs/state-field-checklist.md). It is one section of
// the state and of the save document (`systems.valley`).
//
// THE NUMBERS are saved with a list of their names, as the Keepers' are, those of the town and those of every request. A name a
// save does not have reads as 0, so 0 must always be the value of a town that never heard of the number; a name this
// build does not have is refused unless it is 0. So a later rule can bring a number of its own without a new save version.
//
// THE TERMS are copied from the mission when the town is founded, so that a change of the data leaves a running town alone.
//
// THE HASH of a town that owes nothing holds nothing of this section, so that such a town keeps every hash it had.
import type { ContentDb, MissionDef, RequestDef, RequestsDef } from "@rc/content";
import { SimLoadError } from "../../kernel/errors";
import { hashInt, hashString } from "../../kernel/hash";

export const REQUEST_NONE = 0;
/** Put to the steward, who has not answered yet. */
export const REQUEST_ASKED = 1;
/** Taken on: a promise. */
export const REQUEST_TAKEN = 2;

/**
 * `sharePercent`: the share of a year's tax that leaves; 0 without the rule. `sharesPaid`: years in which any of it did.
 * `fromYear`, `askDays`, `answerDays`, `noticeMonth`: the terms of the requests. `yearAsked`: the last year (from 1) in which one was
 * put. `toldPlusOne`: the row of the turn that was foretold, plus one, and `toldYear` the year that happened in. `stage` to `lastDay`: the open request; its row plus one, units sent, the day
 * it was put, the last day to answer and its own last day, counted from tick 0; all 0 while none is open. `kept`, `broken`: the
 * Kept Word. `declined`: requests that were refused or never answered.
 */
export const VALLEY_NUMBERS = [
  "sharePercent", "sharesPaid", "fromYear", "askDays", "answerDays", "noticeMonth", "yearAsked", "toldPlusOne",
  "stage", "rowPlusOne", "sent", "sinceDay", "answerBy", "lastDay", "kept", "broken", "declined", "toldYear",
] as const;
type ValleyNumber = (typeof VALLEY_NUMBERS)[number];

/** `turnYear`, `turnRouteDays`: see `RequestDef`. `asked`: how often it was put. */
export const REQUEST_NUMBERS = ["units", "months", "rings", "residents", "turnYear", "asked", "turnRouteDays"] as const;
type RequestNumber = (typeof REQUEST_NUMBERS)[number];

export type RequestRow = Record<RequestNumber, number> & {
  /** Plain id of who asks. */
  from: string;
  /** Index into `content.goods`. */
  good: number;
};

export type ValleyState = Record<ValleyNumber, number> & { rows: RequestRow[] };

export interface SavedValley {
  /** What the numbers stand for, in their order. */
  names: string[];
  numbers: Int32Array;
  rowNames: string[];
  rows: { from: string; good: string; numbers: Int32Array }[];
}

/** Guards the table of a save. */
const MAX_REQUESTS = 30;

export function noValley(): ValleyState {
  return {
    sharePercent: 0, sharesPaid: 0, fromYear: 0, askDays: 0, answerDays: 0, noticeMonth: 0, yearAsked: 0, toldPlusOne: 0,
    stage: REQUEST_NONE, rowPlusOne: 0, sent: 0, sinceDay: 0, answerBy: 0, lastDay: 0, kept: 0, broken: 0, declined: 0, toldYear: 0, rows: [],
  };
}

const isCount = (value: unknown): value is number => typeof value === "number" && (value | 0) === value && value >= 0;

/** What must hold between the numbers, for a mission as for a save. */
function fits(content: ContentDb, v: ValleyState): boolean {
  if (v.sharePercent > 100 || v.rows.length > MAX_REQUESTS || v.noticeMonth >= content.calendar.months.length) return false;
  if (v.rows.length === 0) return v.stage === REQUEST_NONE && v.rowPlusOne === 0 && v.toldPlusOne === 0;
  if (v.fromYear < 1 || v.askDays < 1 || v.answerDays < 1 || v.stage > REQUEST_TAKEN || v.rowPlusOne > v.rows.length || v.toldPlusOne > v.rows.length) return false;
  for (const row of v.rows) if (row.units < 1 || row.months < 1 || row.good >= content.goods.length) return false;
  if ((v.stage === REQUEST_NONE) !== (v.rowPlusOne === 0)) return false;
  if (v.stage === REQUEST_NONE) return v.sent + v.sinceDay + v.answerBy + v.lastDay === 0;
  return v.sent < (v.rows[v.rowPlusOne - 1] as RequestRow).units && v.lastDay >= v.answerBy && v.answerBy >= v.sinceDay && (v.stage === REQUEST_TAKEN || v.sent === 0);
}

/** What a mission says of the share and the requests. A town that is not held to a purse has neither. */
export function readValley(content: ContentDb, mission: MissionDef): ValleyState {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly valleySharePercent?: unknown; readonly requests?: RequestsDef | null };
  const v = noValley();
  const share = spec.valleySharePercent ?? 0;
  if (!isCount(share)) throw new SimLoadError("load.badShape", "mission valleySharePercent");
  v.sharePercent = share;
  const given = spec.requests ?? null;
  if (given !== null) {
    v.fromYear = given.fromYear;
    v.askDays = given.askDays;
    v.answerDays = given.answerDays;
    v.noticeMonth = given.noticeMonth;
    v.rows = given.rows.map((row) => ({ ...row, turnRouteDays: (row as Partial<RequestDef>).turnRouteDays ?? 0, asked: 0 }));
    const whole = [v.fromYear, v.askDays, v.answerDays, v.noticeMonth, ...v.rows.flatMap((row) => [row.good, ...REQUEST_NUMBERS.map((name) => row[name])])];
    if (!whole.every(isCount)) throw new SimLoadError("load.badShape", "mission requests");
  }
  if (!fits(content, v)) throw new SimLoadError("load.badShape", "mission requests");
  return typeof spec.startFunds === "number" ? v : noValley();
}

export function encodeValley(content: ContentDb, v: ValleyState): SavedValley {
  return {
    names: [...VALLEY_NUMBERS], numbers: Int32Array.from(VALLEY_NUMBERS, (name) => v[name]), rowNames: [...REQUEST_NUMBERS],
    rows: v.rows.map((row) => ({ from: row.from, good: content.goods[row.good]?.id ?? "", numbers: Int32Array.from(REQUEST_NUMBERS, (name) => row[name]) })),
  };
}

/** Reads a saved list of numbers by their names into `target`; see "the numbers" in the header. */
export function readNumbers(section: string, target: object, known: readonly string[], called: unknown, values: unknown): void {
  if (!Array.isArray(called) || !(values instanceof Int32Array) || values.length !== called.length) throw new SimLoadError("load.badShape", `${section}.numbers`);
  for (let i = 0; i < called.length; i++) {
    const value = values[i] as number;
    const name = String(called[i]);
    if (value < 0) throw new SimLoadError("load.badShape", `${section}.${name}`);
    if (known.includes(name)) (target as Record<string, number>)[name] = value;
    else if (value !== 0) throw new SimLoadError("load.unknownContentId", `number "${name}" of ${section}`);
  }
}

export function decodeValley(given: unknown, content: ContentDb): ValleyState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.valley${what}`); };
  const { names, numbers, rowNames, rows } = (given ?? {}) as { readonly [K in keyof SavedValley]?: unknown };
  if (!Array.isArray(rowNames) || !Array.isArray(rows)) return bad("");
  const v = noValley();
  readNumbers("systems.valley", v, VALLEY_NUMBERS, names, numbers);
  for (const saved of rows as unknown[]) {
    const { from, good, numbers: own } = (saved ?? {}) as { readonly from?: unknown; readonly good?: unknown; readonly numbers?: unknown };
    if (typeof from !== "string") return bad(".rows");
    const index = content.goods.findIndex((g) => g.id === good);
    if (index < 0) throw new SimLoadError("load.unknownContentId", `good "${String(good)}"`);
    const row: RequestRow = { from, good: index, units: 0, months: 0, rings: 0, residents: 0, turnYear: 0, asked: 0, turnRouteDays: 0 };
    readNumbers("systems.valley", row, REQUEST_NUMBERS, rowNames, own);
    v.rows.push(row);
  }
  if (!fits(content, v)) throw new SimLoadError("load.inconsistent", "the numbers of the valley do not fit one another");
  return v;
}

/** See the header: a town that owes nothing adds nothing. */
export function hashValley(h: number, v: ValleyState): number {
  if (v.sharePercent === 0 && v.rows.length === 0) return h;
  for (let i = 0; i < VALLEY_NUMBERS.length; i++) h = hashInt(h, v[VALLEY_NUMBERS[i] as ValleyNumber]);
  h = hashInt(h, v.rows.length);
  for (let i = 0; i < v.rows.length; i++) {
    const row = v.rows[i] as RequestRow;
    h = hashInt(hashString(h, row.from), row.good);
    for (let k = 0; k < REQUEST_NUMBERS.length; k++) h = hashInt(h, row[REQUEST_NUMBERS[k] as RequestNumber]);
  }
  return h;
}
