// The tunables of the signs the game view draws at buildings (data/view-signs.json): how full a
// store looks, how a working building moves, how long a pointed-out place is ringed, how large the signs over
// buildings are and how many of a kind are drawn in full. For the
// picture only, so they are kept apart from ContentDb, like street life.

import raw from "../data/view-signs.json";
import { asArray, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";
import { SIGN_KINDS, type SignKind } from "./signPictures";

export interface ViewSignsDef {
  /** Percent of a store's room from which it shows some goods, many, a full yard. Rising. */
  readonly storeLevels: readonly number[];
  /** Units of a harvest that lies on its plot for which sheaves stand on one tile. */
  readonly sheafUnits: number;
  readonly markHundredths: number;
  readonly markPulseHundredths: number;
  readonly dip: number;
  readonly dipHundredths: number;
  /** Side of a full sign's face in CSS pixels, per zoom step from the farthest. */
  readonly signPixels: readonly number[];
  /** Side of a small sign in percent of a full one at the same step. */
  readonly signSmallPercent: number;
  /** How many buildings with the same sign carry it in full; the others carry the small one. */
  readonly fullSigns: Readonly<Record<SignKind, number>>;
  /** Tiles around a building with a full sign in which others with the same sign carry the small one: a street reads as one message. */
  readonly fullSignSpacing: Readonly<Record<SignKind, number>>;
  /** Whole days a new building stands without a sign for want of hands: they are shared out once a day. */
  readonly handsGraceDays: number;
  /** Pixels around a sign that still belong to it, for a finger. */
  readonly tapReachPixels: number;
}

export function compileViewSigns(value: unknown): ViewSignsDef {
  const path = "view-signs";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, [
    "_note", "storeLevels", "sheafUnits", "markHundredths", "markPulseHundredths", "dip", "dipHundredths", "signPixels", "signSmallPercent", "fullSigns", "fullSignSpacing", "handsGraceDays", "tapReachPixels",
  ]);
  const int = (key: string, min: number, max: number): number => asInt(doc[key], `${path}.${key}`, min, max);
  const storeLevels = asArray(doc["storeLevels"], `${path}.storeLevels`, 1).map((level, i) => asInt(level, `${path}.storeLevels[${String(i)}]`, 1, 100));
  storeLevels.forEach((level, i) => {
    if (i > 0 && level <= (storeLevels[i - 1] ?? 0)) throw new ContentError(`${path}.storeLevels[${String(i)}]`, "levels must rise");
  });
  const perSign = (key: string, max: number): Record<SignKind, number> => {
    const counts = asObject(doc[key], `${path}.${key}`);
    rejectUnknownKeys(counts, `${path}.${key}`, SIGN_KINDS);
    return Object.fromEntries(SIGN_KINDS.map((kind) => [kind, asInt(counts[kind], `${path}.${key}.${kind}`, 0, max)])) as Record<SignKind, number>;
  };
  return {
    storeLevels,
    sheafUnits: int("sheafUnits", 1, 100),
    markHundredths: int("markHundredths", 0, 6000),
    // Never a flash: at most three changes a second.
    markPulseHundredths: int("markPulseHundredths", 34, 6000),
    dip: int("dip", 0, 100),
    dipHundredths: int("dipHundredths", 34, 6000),
    signPixels: asArray(doc["signPixels"], `${path}.signPixels`, 1).map((side, i) => asInt(side, `${path}.signPixels[${String(i)}]`, 8, 120)),
    signSmallPercent: int("signSmallPercent", 20, 100),
    fullSigns: perSign("fullSigns", 1000),
    fullSignSpacing: perSign("fullSignSpacing", 1000),
    handsGraceDays: int("handsGraceDays", 0, 100),
    tapReachPixels: int("tapReachPixels", 0, 60),
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawViewSigns: unknown = raw;

export function loadViewSigns(): ViewSignsDef {
  return compileViewSigns(raw);
}
