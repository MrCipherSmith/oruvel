// Which save belongs to which city, and how the store's index becomes the list a player
// sees. Pure: an index in, plain records out; no storage, no clock, no text.
//
// A city keeps its saves in a folder of its own, the first part of every slot id:
//
//   <folder>/auto/<n>     the rotating autosaves (three, FR-SAVE-03)
//   <folder>/year/<n>     the yearly checkpoints (three)
//   <folder>/quick/0      the quick save: one, written over by the next quick save
//   <folder>/manual/<n>   saves under a name: never written over, and a copy brought back
//
// Folders are "city-1", "city-2", ...: every new city from the title gets the next number,
// so a new city never touches the saves of another (D_title_and_saves). One folder is older
// than that scheme and stays: the mission's own id, where builds before the title screen
// kept their one city and where the address `?new=1` still founds its city, so that every
// browser check starts from the same store as before.

import type { CalendarDef, TextKey } from "@rc/content";
import { AUTOSAVE_RING_SIZE, saveMigrations, type RingSpec, type SaveIndex, type SlotInfo } from "@rc/save";
import type { ContinueSave, SaveCity, SaveEntry, SaveKind } from "@rc/ui";

import { SAVE_TUNABLES } from "./tunables";

/** The town and the mission of a save, by the mission id its envelope names; null for a mission this build does not know. */
export type MissionNames = (missionId: string) => { readonly townKey: TextKey; readonly missionKey: TextKey } | null;

const UNKNOWN_TOWN: TextKey = "ui.saves.city.unknown";
const UNKNOWN_MISSION: TextKey = "ui.saves.mission.unknown";
const CITY_FOLDER = /^city-([1-9][0-9]{0,6})$/;

/** The city folder of a slot: the first part of its id. */
export function folderOf(slotId: string): string {
  const slash = slotId.indexOf("/");
  return slash < 0 ? slotId : slotId.slice(0, slash);
}

export const autosaveRing = (folder: string): RingSpec => ({ prefix: `${folder}/auto/`, size: AUTOSAVE_RING_SIZE });
export const checkpointRing = (folder: string): RingSpec => ({ prefix: `${folder}/year/`, size: SAVE_TUNABLES.checkpointRingSize });
export const quickSlot = (folder: string): string => `${folder}/quick/0`;
export const manualPrefix = (folder: string): string => `${folder}/manual/`;

const isQuick = (slotId: string): boolean => slotId === quickSlot(folderOf(slotId));

/** The number of a "city-<n>" folder, or 0 for any other folder. */
const cityNumber = (folder: string): number => Number(CITY_FOLDER.exec(folder)?.[1] ?? 0);

/**
 * The folder of the next new city: one more than the highest number in use. A folder of the
 * older scheme counts as number one, so that the first city beside it is the second.
 */
export function nextCityFolder(index: SaveIndex): string {
  let highest = 0;
  for (const slot of index.slots) highest = Math.max(highest, cityNumber(folderOf(slot.slotId)) || 1);
  return `city-${String(highest + 1)}`;
}

/** A free slot id for a save under a name (or a copy brought back) in a folder. */
export function freeManualSlot(index: SaveIndex, folder: string, attempt = 0): string {
  const taken = new Set(index.slots.map((slot) => slot.slotId));
  let number = index.nextSeq + attempt;
  while (taken.has(`${manualPrefix(folder)}${String(number)}`)) number++;
  return `${manualPrefix(folder)}${String(number)}`;
}

function kindOf(slot: SlotInfo): SaveKind {
  const kind = slot.header?.slotKind;
  if (kind === "auto" || kind === "checkpoint") return kind;
  if (kind !== undefined) return "manual";
  // An unreadable record still has its place in the folder.
  const part = slot.slotId.split("/")[1];
  return part === "auto" ? "auto" : part === "year" ? "checkpoint" : "manual";
}

function entryOf(slot: SlotInfo, calendar: CalendarDef): SaveEntry {
  const { header } = slot;
  const kind = kindOf(slot);
  if (header === null) {
    return { id: slot.slotId, kind, year: null, dayOfYear: null, population: null, playSeconds: null, savedAtMs: 0, condition: "damaged", ...(isQuick(slot.slotId) ? { quick: true } : {}) };
  }
  const version = saveMigrations.check(header.saveVersion);
  const condition = slot.status === "damaged" ? "damaged" : version.ok ? "good" : version.reason === "save.unsupported.versionTooNew" ? "newer" : "damaged";
  return {
    id: slot.slotId,
    kind,
    ...(header.name === undefined ? {} : { name: header.name }),
    ...(isQuick(slot.slotId) ? { quick: true } : {}),
    year: header.calendar.yearIndex + 1,
    dayOfYear: header.calendar.monthIndex * calendar.daysPerMonth + header.calendar.dayIndex,
    population: header.population,
    playSeconds: Math.floor(header.playtimeMs / 1000),
    savedAtMs: header.createdAt,
    condition,
    ...(condition === "newer" ? { writtenBy: header.gameVersion } : {}),
    ...(header.flags.devCommandsUsed ? { devCommands: true } : {}),
  };
}

/**
 * Every save of the index, grouped by city. Saves are newest first by the time they were
 * written (an unreadable one last), and so are the cities by their newest save. Cities that
 * share a town are told apart by the number of their folder.
 */
export function listCities(index: SaveIndex, calendar: CalendarDef, missions: MissionNames): SaveCity[] {
  const seqOf = new Map<string, number>();
  const groups = new Map<string, { missionId: string | null; saves: SaveEntry[] }>();
  for (const slot of index.slots) {
    seqOf.set(slot.slotId, slot.seq);
    const folder = folderOf(slot.slotId);
    const group = groups.get(folder) ?? { missionId: null, saves: [] };
    groups.set(folder, group);
    group.missionId ??= slot.header?.missionId ?? null;
    group.saves.push(entryOf(slot, calendar));
  }
  const newestFirst = (a: SaveEntry, b: SaveEntry): number => b.savedAtMs - a.savedAtMs || (seqOf.get(b.id) ?? 0) - (seqOf.get(a.id) ?? 0);
  const cities = [...groups].map(([folder, group]) => {
    const names = group.missionId === null ? null : missions(group.missionId);
    return { id: folder, townKey: names?.townKey ?? UNKNOWN_TOWN, missionKey: names?.missionKey ?? UNKNOWN_MISSION, saves: group.saves.sort(newestFirst) };
  });
  cities.sort((a, b) => {
    const [first, second] = [a.saves[0], b.saves[0]];
    return first === undefined || second === undefined ? 0 : newestFirst(first, second) || (a.id < b.id ? -1 : 1);
  });
  const towns = new Map<string, number>();
  for (const city of cities) towns.set(city.townKey, (towns.get(city.townKey) ?? 0) + 1);
  return cities.map((city): SaveCity => {
    const number = cityNumber(city.id);
    return (towns.get(city.townKey) ?? 0) > 1 && number > 0 ? { ...city, number } : city;
  });
}

/** Every save that can be loaded, newest first: what "Continue" tries in turn. */
export function goodNewestFirst(cities: readonly SaveCity[]): { readonly city: SaveCity; readonly save: SaveEntry }[] {
  const found = cities.flatMap((city) => city.saves.filter((save) => save.condition === "good").map((save) => ({ city, save })));
  // The lists are sorted already; merging them keeps the order of each.
  return found.sort((a, b) => b.save.savedAtMs - a.save.savedAtMs);
}

/** The most recent save that can be loaded, of any kind and any city (FR-SAVE-01), or of those the mission of which is not among the `won`, given by their title keys. */
export function newestGood(cities: readonly SaveCity[], won: readonly TextKey[] = []): ContinueSave | null {
  const first = goodNewestFirst(cities).find(({ city }) => !won.includes(city.missionKey));
  if (first === undefined || first.save.year === null || first.save.dayOfYear === null) return null;
  return { saveId: first.save.id, townKey: first.city.townKey, year: first.save.year, dayOfYear: first.save.dayOfYear };
}

/**
 * The towns to go on with beside one: of every other mission the newest save that loads. An
 * older town of the same mission is in the list of saves only. `except`: the mission's title key.
 */
export function townsBeside(cities: readonly SaveCity[], except: TextKey | null): ContinueSave[] {
  const seen = new Set<TextKey>(except === null ? [UNKNOWN_MISSION] : [UNKNOWN_MISSION, except]);
  const towns: ContinueSave[] = [];
  for (const { city, save } of goodNewestFirst(cities)) {
    if (seen.has(city.missionKey) || save.year === null || save.dayOfYear === null) continue;
    seen.add(city.missionKey);
    towns.push({ saveId: save.id, townKey: city.townKey, year: save.year, dayOfYear: save.dayOfYear });
  }
  return towns;
}

/** The quick save of a city, or null when there is none that can be loaded. */
export function quickSaveOf(cities: readonly SaveCity[], folder: string): SaveEntry | null {
  const slot = quickSlot(folder);
  return cities.find((city) => city.id === folder)?.saves.find((save) => save.id === slot && save.condition === "good") ?? null;
}
