// data -> ContentDb: validation, id tables (array order is index order) and cross-reference
// checks. No game logic lives here.
import { compileBuildings, compileRoads, compileWalkers } from "./compile/kinds";
import { compileFamilies } from "./compile/families";
import { compileWorks } from "./compile/works";
import { compileKeepers } from "./compile/keepers";
import { compileMissions } from "./compile/missions";
import { compileClosureTown, compileStrands, compileTown, compileTownMood, compileTownRisk, paveRoads, townHousing } from "./compile/town";
import {
  compileClosure, compileEconomy, compileFlood, compileGoods, compileHousing, compileRisk, compileServices, compileTrouble,
} from "./compile/tables";
import type {
  CalendarDef, ContentDb, MonthDef, RawContent, SeasonDef, TerrainKindDef, TextCatalogue,
} from "./schema/types";
import {
  ContentError, asArray, asBool, asId, asInt, asObject, asTextKey, requireNote, requireUniqueIds,
} from "./schema/validate";

// Structural limits of the state encoding, not gameplay rules: the terrain layer stores
// kind indices in 8 bits, and all tick arithmetic stays in 32 bits.
const MAX_TERRAIN_KINDS = 256;
const MAX_INT32 = 2147483647;

function compileCalendar(raw: unknown): CalendarDef {
  const doc = asObject(raw, "calendar");
  requireNote(doc, "calendar");
  const tickMs = asInt(doc["tickMs"], "calendar.tickMs", 1, 60000);
  const ticksPerDay = asInt(doc["ticksPerDay"], "calendar.ticksPerDay", 1, 100000);
  const daysPerMonth = asInt(doc["daysPerMonth"], "calendar.daysPerMonth", 1, 1000);
  const rawSeasons = asArray(doc["seasons"], "calendar.seasons", 1);
  const seasons: SeasonDef[] = [];
  const months: MonthDef[] = [];
  for (let s = 0; s < rawSeasons.length; s++) {
    const path = `calendar.seasons[${String(s)}]`;
    const season = asObject(rawSeasons[s], path);
    const rawMonths = asArray(season["months"], `${path}.months`, 1);
    seasons.push({
      id: asId(season["id"], `${path}.id`),
      nameKey: asTextKey(season["nameKey"], `${path}.nameKey`),
      firstMonth: months.length,
      monthCount: rawMonths.length,
    });
    for (let m = 0; m < rawMonths.length; m++) {
      const monthPath = `${path}.months[${String(m)}]`;
      const month = asObject(rawMonths[m], monthPath);
      months.push({
        id: asId(month["id"], `${monthPath}.id`),
        nameKey: asTextKey(month["nameKey"], `${monthPath}.nameKey`),
        season: s,
      });
    }
  }
  requireUniqueIds(seasons.map((s) => s.id), "calendar.seasons");
  requireUniqueIds(months.map((m) => m.id), "calendar.months");
  const ticksPerYear = ticksPerDay * daysPerMonth * months.length;
  if (ticksPerYear > MAX_INT32) throw new ContentError("calendar", "a year must fit in 32 bits of ticks");
  return { tickMs, ticksPerDay, daysPerMonth, seasons, months };
}

function compileTerrain(raw: unknown): TerrainKindDef[] {
  const doc = asObject(raw, "terrain");
  requireNote(doc, "terrain");
  const kinds = asArray(doc["kinds"], "terrain.kinds", 1).map((entry, i): TerrainKindDef => {
    const path = `terrain.kinds[${String(i)}]`;
    const kind = asObject(entry, path);
    return {
      id: asId(kind["id"], `${path}.id`),
      nameKey: asTextKey(kind["nameKey"], `${path}.nameKey`),
      buildable: asBool(kind["buildable"], `${path}.buildable`),
      roadable: asBool(kind["roadable"], `${path}.roadable`),
    };
  });
  if (kinds.length > MAX_TERRAIN_KINDS) throw new ContentError("terrain.kinds", "too many kinds");
  requireUniqueIds(kinds.map((k) => k.id), "terrain.kinds");
  return kinds;
}

/** Stable text form of a JSON value: object keys sorted, so key order in files is irrelevant. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** 32-bit FNV-1a over UTF-16 code units of the canonical text, as 8 hex digits. */
function hashOf(documents: readonly unknown[]): string {
  const text = canonicalJson(documents);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    h = Math.imul(h ^ (unit & 0xff), 0x01000193);
    h = Math.imul(h ^ (unit >>> 8), 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * The kernel tables. `ContentDb.version` covers these and nothing else, so that the content
 * version written into the recorded M0 golden replay still matches. `ContentDb.dataVersion`
 * covers every document. The core now reads rule documents too (the flood table, `placeOn`),
 * so save and replay headers should record `dataVersion`: make that switch in the change
 * that next regenerates the golden replay, because it changes the recorded header.
 */
function kernelDocuments(raw: RawContent): unknown[] {
  return [raw.calendar, raw.terrain, raw.roads, raw.buildings, raw.walkers];
}

function ruleDocuments(raw: RawContent): unknown[] {
  return [
    raw.roadRules, raw.buildingRules, raw.walkerRules, raw.goods, raw.services, raw.housing, raw.flood,
    raw.economy, raw.risk, raw.trouble, raw.missions, raw.closure,
    // Only what is there: a set without these documents keeps the hash it had before they existed.
    ...[raw.moreServices, raw.town, raw.strands, raw.closureTown, raw.townRisk, raw.keepers, raw.families, raw.works].filter((doc) => doc !== undefined),
  ];
}

/** Validates raw data documents and builds the ContentDb. Throws ContentError on bad data. */
export function compileContent(raw: RawContent): ContentDb {
  const calendar = compileCalendar(raw.calendar);
  const terrain = compileTerrain(raw.terrain);
  const walkers = compileWalkers(raw.walkers, raw.walkerRules);
  const goods = compileGoods(raw.goods);
  const services = compileServices(raw.services, calendar, raw.moreServices);
  const { economy, labour, mood: plainMood } = compileEconomy(raw.economy, goods);
  const buildings = compileBuildings(raw.buildings, raw.buildingRules, {
    walkers, terrain, sectors: labour.sectors, services, goods, calendar,
  });
  const plainHousing = compileHousing(raw.housing, goods, services, walkers.kinds);
  const housing = raw.town === undefined ? plainHousing : townHousing(plainHousing, raw.town);
  const flood = compileFlood(raw.flood, calendar, terrain);
  // The rules of a town that pays its way: all of them, or none.
  const town = raw.town === undefined ? null : compileTown(raw.town, { buildings, services, housing, economy, labour });
  const townRisk = raw.townRisk === undefined ? null : compileTownRisk(raw.townRisk, { buildings, services, housing, economy, labour }, town, calendar, walkers.serviceRadius);
  const plainRoads = compileRoads(raw.roads, raw.roadRules, terrain);
  const roads = raw.town === undefined ? plainRoads : paveRoads(plainRoads, raw.town, housing);
  const mood = raw.town === undefined ? plainMood : compileTownMood(raw.town);
  const strands = raw.strands === undefined ? null : compileStrands(raw.strands, services);
  const keepers = raw.keepers === undefined ? null : compileKeepers(raw.keepers, { calendar, services, goods, walkers: walkers.kinds, terrain, buildings });
  const families = raw.families === undefined ? null : compileFamilies(raw.families, housing);
  if (raw.works !== undefined && town === null) throw new ContentError("works", "needs the rules of a town that pays its way");
  const works = raw.works === undefined ? null : compileWorks(raw.works, walkers.kinds, buildings);
  // Crews, sites and what the flood leaves have their numbers in that document.
  const needsWorks = buildings.find((kind) => kind.role === "monument" || kind.role === "lodge" || (kind.producer?.gathers ?? null) !== null);
  if (works === null && needsWorks !== undefined) throw new ContentError(`buildings.${needsWorks.id}`, "the set has no data/works.json");
  const closure = compileClosure(raw.closure, housing);
  return {
    version: hashOf(kernelDocuments(raw)),
    dataVersion: hashOf([...kernelDocuments(raw), ...ruleDocuments(raw)]),
    calendar,
    terrain,
    roads,
    buildings,
    walkers,
    goods,
    services,
    housing,
    flood,
    economy,
    labour,
    mood,
    risk: compileRisk(raw.risk, calendar, services),
    trouble: compileTrouble(raw.trouble),
    missions: compileMissions(raw.missions, { calendar, roads, buildings, goods, walkers, housing, flood, town, strands, keepers, families, works }),
    closure: raw.closureTown === undefined ? closure : { ...closure, town: compileClosureTown(raw.closureTown, buildings) },
    town,
    townRisk,
    strands,
    keepers,
    families,
    works,
  };
}

/** Every text key that the compiled content refers to, in table order, each key once. */
export function contentTextKeys(content: ContentDb): string[] {
  const keys: string[] = [];
  for (const s of content.calendar.seasons) keys.push(s.nameKey);
  for (const m of content.calendar.months) keys.push(m.nameKey);
  for (const t of content.terrain) keys.push(t.nameKey);
  for (const r of content.roads) keys.push(r.nameKey);
  for (const b of content.buildings) keys.push(b.nameKey);
  for (const w of content.walkers.kinds) keys.push(w.nameKey);
  for (const g of content.goods) keys.push(g.nameKey);
  for (const s of content.services) keys.push(s.nameKey);
  for (const t of content.housing.tiers) keys.push(t.nameKey);
  for (const s of content.flood.strengths) keys.push(s.nameKey);
  for (const s of content.labour.sectors) keys.push(s.nameKey);
  for (const s of content.strands?.strands ?? []) keys.push(s.nameKey);
  for (const k of content.strands?.knots ?? []) keys.push(k.nameKey);
  for (const k of content.keepers?.keepers ?? []) keys.push(k.nameKey);
  for (const m of content.missions) keys.push(m.townKey, m.titleKey, m.briefingKey);
  // The towns a mission trades with, and those that ask it for something: their names stand by their plain ids.
  for (const m of content.missions) for (const id of [...(m.trade?.routes ?? []).map((route) => route.partner), ...(m.requests?.rows ?? []).map((row) => row.from)]) keys.push(`place.${id}.name`);
  return keys.filter((key, i) => keys.indexOf(key) === i);
}

/** Keys from `keys` that are missing or empty in a catalogue. */
export function missingTextKeys(catalogue: TextCatalogue, keys: readonly string[]): string[] {
  return keys.filter((k) => typeof catalogue[k] !== "string" || catalogue[k].length === 0);
}
