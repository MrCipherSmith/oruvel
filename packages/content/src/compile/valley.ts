// The block `requests` of a mission file (PRD FR-MISS-07, FR-MISS-08).
import type { CalendarDef, GoodDef } from "../schema/types";
import type { RequestDef, RequestsDef } from "../schema/valley";
import { ContentError, asArray, asId, asInt, asObject, refIndex, rejectUnknownKeys } from "../schema/validate";

// Typing-slip guards, not gameplay rules.
const MAX_AMOUNT = 1000000;
const MAX_YEAR = 100000;
const MAX_REQUESTS = 30;

export function compileRequests(raw: unknown, path: string, goods: readonly GoodDef[], calendar: CalendarDef, startYear: number): RequestsDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["fromYear", "askDays", "answerDays", "noticeMonth", "rows"]);
  // The year a town is founded in has none: a newcomer is learning.
  const fromYear = asInt(doc["fromYear"], `${path}.fromYear`, startYear + 1, MAX_YEAR);
  const answerDays = asInt(doc["answerDays"], `${path}.answerDays`, 1, MAX_AMOUNT);
  const list = asArray(doc["rows"], `${path}.rows`, 1);
  if (list.length > MAX_REQUESTS) throw new ContentError(`${path}.rows`, `more than ${String(MAX_REQUESTS)} requests`);
  const rows = list.map((entry, i): RequestDef => {
    const at = `${path}.rows[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["from", "good", "units", "months", "rings", "residents", "turnYear", "turnRouteDays"]);
    const months = asInt(row["months"], `${at}.months`, 1, calendar.months.length);
    if (months * calendar.daysPerMonth <= answerDays) throw new ContentError(`${at}.months`, "over before the last day to answer");
    return {
      from: asId(row["from"], `${at}.from`),
      good: refIndex(goods, row["good"], `${at}.good`, "good"),
      units: asInt(row["units"], `${at}.units`, 1, MAX_AMOUNT),
      months,
      rings: asInt(row["rings"], `${at}.rings`, 0, MAX_AMOUNT),
      residents: asInt(row["residents"], `${at}.residents`, 1, MAX_AMOUNT),
      turnYear: row["turnYear"] === undefined ? 0 : asInt(row["turnYear"], `${at}.turnYear`, fromYear, MAX_YEAR),
      turnRouteDays: row["turnRouteDays"] === undefined ? 0 : asInt(row["turnRouteDays"], `${at}.turnRouteDays`, 1, MAX_AMOUNT),
    };
  });
  if (rows.some((row) => row.turnRouteDays > 0 && row.turnYear === 0)) throw new ContentError(`${path}.rows`, "only the turn of a mission can wait for a route");
  if (rows.filter((row) => row.turnYear > 0).length > 1) throw new ContentError(`${path}.rows`, "a mission has one turn");
  return {
    fromYear, answerDays, askDays: asInt(doc["askDays"], `${path}.askDays`, 1, calendar.months.length * calendar.daysPerMonth),
    noticeMonth: refIndex(calendar.months, doc["noticeMonth"], `${path}.noticeMonth`, "month"), rows,
  };
}
