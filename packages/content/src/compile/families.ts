// data/families.json, and the block `families` of a mission file: whether a town has the rule, and from when on.
import { LIFE_YEARS } from "../schema/families";
import type { FamiliesDef, MissionFamiliesDef } from "../schema/families";
import type { HousingDef } from "../schema/types";
import { ContentError, asArray, asEnum, asInt, asObject, asTextKey, rejectUnknownKeys, requireNote, requireUniqueIds } from "../schema/validate";

const NUMBERS = [
  "grownAt", "youngUntil", "oldAt", "seekYears", "birthBase", "birthHealer", "birthMood", "birthMoodFrom", "birthRoom", "crowdPercent", "childrenPercent",
  "childPlaces", "farewell", "farewellCared", "usualWork", "helper", "childEats", "handsLow", "handsHigh", "nameWaitYears", "cordYears", "cordLengths",
] as const;

export function compileFamilies(raw: unknown, housing: HousingDef): FamiliesDef {
  const doc = asObject(raw, "families");
  requireNote(doc, "families");
  rejectUnknownKeys(doc, "families", ["_note", ...NUMBERS, "firstNames", "newcomers", "standing"]);
  const int = (key: (typeof NUMBERS)[number], least: number, most: number): number => asInt(doc[key], `families.${key}`, least, most);
  const grownAt = int("grownAt", 1, LIFE_YEARS - 3);
  const youngUntil = int("youngUntil", grownAt + 1, LIFE_YEARS - 2);
  const oldAt = int("oldAt", youngUntil, LIFE_YEARS - 1);
  const newcomers = asArray(doc["newcomers"], "families.newcomers", 1).map((entry, i) => {
    const path = `families.newcomers[${String(i)}]`;
    const ages = asArray(entry, path, 1).map((age, k) => asInt(age, `${path}[${String(k)}]`, 0, LIFE_YEARS - 1));
    if (ages.length !== housing.migrationFamilySize) throw new ContentError(path, `expected a family of ${String(housing.migrationFamilySize)}`);
    if ((ages[0] as number) < grownAt || (ages[0] as number) >= oldAt) throw new ContentError(path, "expected a grown person first");
    return ages;
  });
  // Three are offered at a time.
  const firstNames = asArray(doc["firstNames"], "families.firstNames", 3).map((key, i) => asTextKey(key, `families.firstNames[${String(i)}]`));
  requireUniqueIds(firstNames, "families.firstNames");
  const standing = asObject(doc["standing"], "families.standing");
  rejectUnknownKeys(standing, "families.standing", ["children", "old", "oldYears"]);
  const children = asInt(standing["children"], "families.standing.children", 0, 100);
  const handsLow = int("handsLow", 1, 100);
  return {
    grownAt, youngUntil, oldAt,
    seekYears: int("seekYears", 1, oldAt - grownAt),
    birthBase: int("birthBase", 0, 1000), birthHealer: int("birthHealer", 0, 1000), birthMood: int("birthMood", 0, 1000),
    birthMoodFrom: int("birthMoodFrom", 0, 100), birthRoom: int("birthRoom", 0, 1000),
    crowdPercent: int("crowdPercent", 0, 100), childrenPercent: int("childrenPercent", 0, 100), childPlaces: int("childPlaces", 1, 100),
    farewell: int("farewell", 0, 1000), farewellCared: int("farewellCared", 0, 1000),
    usualWork: int("usualWork", 1, 100), helper: int("helper", 0, 100), childEats: int("childEats", 0, 100), handsLow, handsHigh: int("handsHigh", 100, 200),
    firstNames, nameWaitYears: int("nameWaitYears", 0, grownAt - 1), cordYears: int("cordYears", 1, 100), cordLengths: int("cordLengths", 1, 4),
    newcomers,
    standing: {
      children, old: asInt(standing["old"], "families.standing.old", 0, 100 - children),
      oldYears: asInt(standing["oldYears"], "families.standing.oldYears", 1, LIFE_YEARS - oldAt),
    },
  };
}

export function compileMissionFamilies(raw: unknown, path: string, families: FamiliesDef | null): MissionFamiliesDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["from", "afterYears"]);
  if (families === null) throw new ContentError(path, "the set has no data/families.json");
  const from = asEnum(doc["from"], `${path}.from`, ["founding", "offer"] as const);
  if (from === "founding" && doc["afterYears"] !== undefined) throw new ContentError(`${path}.afterYears`, "a town that has the rule from its founding is offered nothing");
  return { from, afterYears: from === "founding" ? 0 : asInt(doc["afterYears"], `${path}.afterYears`, 1, 1000) };
}
