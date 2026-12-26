// The tunables of the stores' page and of the overview's page of the town's sheet
// (data/town-sheet.json; PRD FR-COUN-01, 06): which matters are urgent, in which order, and at
// which page each goes further. For the interface only, so they are kept apart from ContentDb.

import raw from "../data/town-sheet.json";
import { asArray, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

/** The numbers the shell reads from the town for the advice (apps/game/src/loop/townOverview.ts). 0 means "nothing of it". */
export const ADVICE_FACTS = [
  "famine", "thirst", "foodShortTenths", "wagesMissing", "hallIdle", "unhappyMonths", "sickHomes", "healthLowMonths", "knotsSlipping", "orderAsked", "orderUnsent",
  "familiesWithoutPlace", "homesWaiting", "vacantPlaces", "idleHands", "wornBuildings",
] as const;
export type AdviceFact = (typeof ADVICE_FACTS)[number];

/** The pages an advice may lead to. */
export const ADVICE_PAGES = ["stores", "treasury", "hands", "care", "crown", "order"] as const;
export type AdvicePage = (typeof ADVICE_PAGES)[number];

export interface AdviceDef {
  /** The text is `council.advice.<id>`. */
  readonly id: string;
  readonly fact: AdviceFact;
  /** The matter holds from this value of the fact on. */
  readonly atLeast: number;
  readonly page: AdvicePage;
  /** Whether the sheet opens at that page when nothing before it in the list holds. */
  readonly opens: boolean;
}

export interface TownSheetDef {
  /** Lines of advice shown at once. */
  readonly adviceMost: number;
  /** Tenths of a month of food past the harvest under which the food is called close. */
  readonly harvestSpareTenths: number;
  /** Units a month up to which a stock is called even. */
  readonly trendUnits: number;
  /** Days before its end from which an order that is not sent is urgent. */
  readonly orderPressingDays: number;
  /** Units between two limits the panel of a goods yard offers. */
  readonly limitStep: number;
  /** The most urgent first. */
  readonly advice: readonly AdviceDef[];
}

function oneOf<T extends string>(value: unknown, known: readonly T[], path: string): T {
  const found = known.find((one) => one === value);
  if (found === undefined) throw new ContentError(path, `one of ${known.join(", ")}`);
  return found;
}

export function compileTownSheet(value: unknown): TownSheetDef {
  const path = "town-sheet";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "adviceMost", "harvestSpareTenths", "trendUnits", "orderPressingDays", "limitStep", "advice"]);
  const advice = asArray(doc["advice"], `${path}.advice`, 1).map((entry, i): AdviceDef => {
    const at = `${path}.advice[${String(i)}]`;
    const row = asObject(entry, at);
    rejectUnknownKeys(row, at, ["id", "fact", "atLeast", "page", "opens"]);
    const { id, opens } = row;
    if (typeof id !== "string" || !/^[a-z][A-Za-z]*$/.test(id)) throw new ContentError(`${at}.id`, "a word in letters");
    if (typeof opens !== "boolean") throw new ContentError(`${at}.opens`, "true or false");
    return { id, fact: oneOf(row["fact"], ADVICE_FACTS, `${at}.fact`), atLeast: asInt(row["atLeast"], `${at}.atLeast`, 1, 10000), page: oneOf(row["page"], ADVICE_PAGES, `${at}.page`), opens };
  });
  advice.forEach((row, i) => {
    if (advice.findIndex((other) => other.id === row.id) !== i) throw new ContentError(`${path}.advice[${String(i)}].id`, "each matter once");
  });
  return {
    adviceMost: asInt(doc["adviceMost"], `${path}.adviceMost`, 1, 5), harvestSpareTenths: asInt(doc["harvestSpareTenths"], `${path}.harvestSpareTenths`, 0, 100),
    trendUnits: asInt(doc["trendUnits"], `${path}.trendUnits`, 0, 100), orderPressingDays: asInt(doc["orderPressingDays"], `${path}.orderPressingDays`, 0, 240),
    limitStep: asInt(doc["limitStep"], `${path}.limitStep`, 1, 1000), advice,
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawTownSheet: unknown = raw;

export function loadTownSheet(): TownSheetDef {
  return compileTownSheet(raw);
}
