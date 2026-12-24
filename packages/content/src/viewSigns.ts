// The tunables of the signs the game view draws at buildings (data/view-signs.json): how full a
// store looks, how a working building moves, how long a pointed-out place is ringed. For the
// picture only, so they are kept apart from ContentDb, like street life.

import raw from "../data/view-signs.json";
import { asArray, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

export interface ViewSignsDef {
  /** Percent of a store's room from which it shows some goods, many, a full yard. Rising. */
  readonly storeLevels: readonly number[];
  readonly markHundredths: number;
  readonly markPulseHundredths: number;
  readonly dip: number;
  readonly dipHundredths: number;
  readonly watchDegrees: number;
  readonly watchHundredths: number;
  readonly bob: number;
  readonly bobHundredths: number;
  readonly signGap: number;
  readonly signOverFire: number;
}

export function compileViewSigns(value: unknown): ViewSignsDef {
  const path = "view-signs";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, [
    "_note", "storeLevels", "markHundredths", "markPulseHundredths", "dip", "dipHundredths", "watchDegrees", "watchHundredths", "bob", "bobHundredths", "signGap", "signOverFire",
  ]);
  const int = (key: string, min: number, max: number): number => asInt(doc[key], `${path}.${key}`, min, max);
  const storeLevels = asArray(doc["storeLevels"], `${path}.storeLevels`, 1).map((level, i) => asInt(level, `${path}.storeLevels[${String(i)}]`, 1, 100));
  storeLevels.forEach((level, i) => {
    if (i > 0 && level <= (storeLevels[i - 1] ?? 0)) throw new ContentError(`${path}.storeLevels[${String(i)}]`, "levels must rise");
  });
  return {
    storeLevels,
    markHundredths: int("markHundredths", 0, 6000),
    // Never a flash: at most three changes a second.
    markPulseHundredths: int("markPulseHundredths", 34, 6000),
    dip: int("dip", 0, 100),
    dipHundredths: int("dipHundredths", 34, 6000),
    watchDegrees: int("watchDegrees", 0, 180),
    watchHundredths: int("watchHundredths", 34, 6000),
    bob: int("bob", 0, 100),
    bobHundredths: int("bobHundredths", 34, 6000),
    signGap: int("signGap", 0, 300),
    signOverFire: int("signOverFire", 0, 300),
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawViewSigns: unknown = raw;

export function loadViewSigns(): ViewSignsDef {
  return compileViewSigns(raw);
}
