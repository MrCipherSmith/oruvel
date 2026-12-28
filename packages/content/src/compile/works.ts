// data/works.json, the blocks `monument` of a building sheet and `gathers` of a producer, and `lowYear` and `thinPair` of a mission file.
import { TRADES } from "../schema/works";
import type { GathersDef, LowYearDef, MonumentDef, StageDef, ThinPairDef, WorksDef } from "../schema/works";
import type { BuildingKindDef, CalendarDef, FloodDef, GoodDef, TerrainKindDef, WalkerKindDef } from "../schema/types";
import { ContentError, asArray, asEnum, asInt, asObject, optInt, refIndex, refIndices, rejectUnknownKeys, requireNote, requireUniqueIds } from "../schema/validate";

// Typing-slip guards, not gameplay rules.
const MAX_STORE = 65535;
const MAX_TILES = 64;
/** The core keeps a row of this many crews for a lodge, own and seasonal (sim-core systems/works/works-state.ts). */
const MOST_CREWS = 8;
const MOST_STAGES = 8;

export function compileWorks(raw: unknown, walkers: readonly WalkerKindDef[], buildings: readonly BuildingKindDef[]): WorksDef {
  const doc = asObject(raw, "works");
  requireNote(doc, "works");
  rejectUnknownKeys(doc, "works", ["_note", "crew", "sledgePercent", "readingCap", "notice"]);
  const crew = asObject(doc["crew"], "works.crew");
  rejectUnknownKeys(crew, "works.crew", ["size", "seasonal", "shiftDays", "wayDays", "retrainDays", "walker"]);
  const notice = asObject(doc["notice"], "works.notice");
  rejectUnknownKeys(notice, "works.notice", ["hands", "day"]);
  const crewWalker = refIndex(walkers, crew["walker"], "works.crew.walker", "walker");
  if (walkers[crewWalker]?.behaviour !== "destination") throw new ContentError("works.crew.walker", "not a destination walker");
  const crewSize = asInt(crew["size"], "works.crew.size", 1, 100);
  const seasonalCrews = asInt(crew["seasonal"], "works.crew.seasonal", 0, MOST_CREWS - 1);
  for (const lodge of buildings.filter((kind) => kind.role === "lodge")) {
    if (lodge.workers < crewSize || lodge.workers % crewSize !== 0) throw new ContentError(`buildings.${lodge.id}.workers`, "a lodge has whole crews");
    if (lodge.workers / crewSize + seasonalCrews > MOST_CREWS) throw new ContentError(`buildings.${lodge.id}.workers`, `more than ${String(MOST_CREWS)} crews`);
  }
  return {
    crewSize, seasonalCrews, crewWalker,
    shiftDays: asInt(crew["shiftDays"], "works.crew.shiftDays", 1, 100),
    wayDays: asInt(crew["wayDays"], "works.crew.wayDays", 0, 100),
    retrainDays: asInt(crew["retrainDays"], "works.crew.retrainDays", 0, 1000),
    sledgePercent: asInt(doc["sledgePercent"], "works.sledgePercent", 1, 100),
    readingCap: asInt(doc["readingCap"], "works.readingCap", 1, 100),
    noticeHands: asInt(notice["hands"], "works.notice.hands", 1, 100000),
    noticeDay: asInt(notice["day"], "works.notice.day", 1, 1000),
  };
}

export function compileMonument(raw: unknown, path: string, goods: readonly GoodDef[]): MonumentDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["stages", "readingBonus"]);
  const stages = asArray(doc["stages"], `${path}.stages`, 1).map((entry, i): StageDef => {
    const at = `${path}.stages[${String(i)}]`;
    const stage = asObject(entry, at);
    rejectUnknownKeys(stage, at, ["trade", "materials", "labour"]);
    const materials = asArray(stage["materials"], `${at}.materials`, 1).map((item, k) => {
      const here = `${at}.materials[${String(k)}]`;
      const material = asObject(item, here);
      rejectUnknownKeys(material, here, ["good", "units"]);
      return { good: refIndex(goods, material["good"], `${here}.good`, "good"), units: asInt(material["units"], `${here}.units`, 1, MAX_STORE) };
    });
    requireUniqueIds(materials.map(({ good }) => String(good)), `${at}.materials`);
    const trade = asEnum(stage["trade"], `${at}.trade`, TRADES);
    // Blocks travel on the sledge of a Lift crew and on nothing else.
    if (trade !== "lift" && materials.some(({ good }) => goods[good]?.category === "block")) throw new ContentError(`${at}.materials`, "only a lifting stage takes blocks");
    return { trade, materials, labour: asInt(stage["labour"], `${at}.labour`, 1, MAX_STORE) };
  });
  if (stages.length > MOST_STAGES) throw new ContentError(`${path}.stages`, `more than ${String(MOST_STAGES)} stages`);
  return { stages, readingBonus: optInt(doc["readingBonus"], `${path}.readingBonus`, 1, 100, 0) };
}

export function compileGathers(raw: unknown, path: string, terrain: readonly TerrainKindDef[]): GathersDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["reach", "flooded", "always", "unitsPerHundredTiles"]);
  return {
    reach: asInt(doc["reach"], `${path}.reach`, 1, MAX_TILES),
    flooded: refIndices(terrain, doc["flooded"], `${path}.flooded`, "terrain", 0),
    always: refIndices(terrain, doc["always"], `${path}.always`, "terrain", 0),
    unitsPerHundredTiles: asInt(doc["unitsPerHundredTiles"], `${path}.unitsPerHundredTiles`, 1, 100000),
  };
}

export function compileLowYear(raw: unknown, path: string, refs: { readonly flood: FloodDef; readonly calendar: CalendarDef }): LowYearDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["strength", "latestYear", "calmYears", "afterAtLeast", "hungryPercent", "untilMonth"]);
  const strength = refIndex(refs.flood.strengths, doc["strength"], `${path}.strength`, "flood strength");
  const afterAtLeast = refIndex(refs.flood.strengths, doc["afterAtLeast"], `${path}.afterAtLeast`, "flood strength");
  if (afterAtLeast <= strength) throw new ContentError(`${path}.afterAtLeast`, "must be stronger than the scripted flood");
  return {
    strength, afterAtLeast,
    latestYear: asInt(doc["latestYear"], `${path}.latestYear`, 1, 1000),
    calmYears: asInt(doc["calmYears"], `${path}.calmYears`, 0, 1000),
    hungryPercent: asInt(doc["hungryPercent"], `${path}.hungryPercent`, 0, 100),
    untilMonth: refIndex(refs.calendar.months, doc["untilMonth"], `${path}.untilMonth`, "month"),
  };
}

/** `partners`: the ids of the partners whose routes the mission has. */
export function compileThinPair(raw: unknown, path: string, refs: { readonly flood: FloodDef; readonly calendar: CalendarDef }, partners: readonly string[]): ThinPairDef {
  const doc = asObject(raw, path);
  rejectUnknownKeys(doc, path, ["strength", "notBeforeYear", "residentsAtLeast", "latestYear", "afterAtLeast", "seenInMonth", "hungryPercent", "untilMonth", "councilAfterDays", "partner"]);
  const strength = refIndex(refs.flood.strengths, doc["strength"], `${path}.strength`, "flood strength");
  const afterAtLeast = refIndex(refs.flood.strengths, doc["afterAtLeast"], `${path}.afterAtLeast`, "flood strength");
  if (afterAtLeast <= strength) throw new ContentError(`${path}.afterAtLeast`, "must be stronger than the thin floods");
  const notBeforeYear = asInt(doc["notBeforeYear"], `${path}.notBeforeYear`, 1, 1000);
  const seenInMonth = refIndex(refs.calendar.months, doc["seenInMonth"], `${path}.seenInMonth`, "month");
  const untilMonth = refIndex(refs.calendar.months, doc["untilMonth"], `${path}.untilMonth`, "month");
  if (untilMonth < seenInMonth) throw new ContentError(`${path}.untilMonth`, "must not come before the month in which the water is seen");
  const partner = doc["partner"] === undefined ? null : asObject(doc["partner"], `${path}.partner`);
  if (partner !== null) rejectUnknownKeys(partner, `${path}.partner`, ["id", "quotaPercent"]);
  const id = partner?.["id"];
  if (partner !== null && (typeof id !== "string" || !partners.includes(id))) throw new ContentError(`${path}.partner.id`, "the mission has no route to this partner");
  return {
    strength, notBeforeYear, afterAtLeast, seenInMonth, untilMonth,
    residentsAtLeast: asInt(doc["residentsAtLeast"], `${path}.residentsAtLeast`, 0, 100000),
    latestYear: asInt(doc["latestYear"], `${path}.latestYear`, notBeforeYear, 1000),
    hungryPercent: asInt(doc["hungryPercent"], `${path}.hungryPercent`, 0, 100),
    councilAfterDays: asInt(doc["councilAfterDays"], `${path}.councilAfterDays`, 1, refs.calendar.daysPerMonth - 1),
    partner: partner === null ? null : { id: id as string, quotaPercent: asInt(partner["quotaPercent"], `${path}.partner.quotaPercent`, 0, 100) },
  };
}
