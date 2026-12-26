// The missions the game can open, in their order, and which of them the player has reached.
//
// Names are kept here beside the data, not read from it: the list of saves must name a town of
// mission 2 while its data is not loaded (tests/campaign.test.ts holds the two together).
//
// A mission is offered once the one before it is won. The win is noted in the store beside the
// saves the moment the town has it, so that it outlives the town's saves; a town that was won
// before there was such a note is noted when it is opened again. Clearing all data clears it.
//
// Beside it stands how the finished town was on that day: the year, and how many lived there (D_naveth_caravan).
// The people of that town who call on the next one speak of it. It changes words and nothing else: no
// town depends on another, and a note that is missing or cannot be read is none.

import { MISSIONS, type TextKey } from "@rc/content";
import type { SaveStorage } from "@rc/save";
import type { SimView } from "@rc/sim-core";

import type { MissionNames } from "./saves/cities";

export const FIRST_MISSION = "m01_first_furrow";
export const SECOND_MISSION = "m02_clay_and_reed";

export interface CampaignMission {
  readonly id: string;
  readonly townKey: TextKey;
  readonly titleKey: TextKey;
  /** The Council's letter on the victory, where the voice has no line for it (`voice.json`): it is read, not heard. */
  readonly victoryKey?: TextKey;
}

/** In the order they are played: the content package's list (packages/content/src/missions.ts). */
export const CAMPAIGN: readonly CampaignMission[] = MISSIONS.map(({ id, readsVictory }) => ({
  id, townKey: `mission.${id}.town`, titleKey: `mission.${id}.title`, ...(readsVictory ? { victoryKey: `mission.${id}.victory` } : {}),
}));

/** The id when the game has that mission, else null. */
export const knownMission = (id: unknown): string | null => CAMPAIGN.find((mission) => mission.id === id)?.id ?? null;

/** The mission after this one, or null: the last, or one the game does not know. */
export function missionAfter(id: string): CampaignMission | null {
  const index = CAMPAIGN.findIndex((mission) => mission.id === id);
  return index < 0 ? null : (CAMPAIGN[index + 1] ?? null);
}

/** The victory letter of a mission without a voice, or null. */
export const victoryLetterOf = (id: string): TextKey | null => CAMPAIGN.find((mission) => mission.id === id)?.victoryKey ?? null;

/** Town and mission of a save, for the lists. */
export const missionNames: MissionNames = (id) => {
  const mission = CAMPAIGN.find((known) => known.id === id);
  return mission === undefined ? null : { townKey: mission.townKey, missionKey: mission.titleKey };
};

/** The meta key of the store under which the won missions are kept. */
export const WON_META = "campaign.won";

type MetaStore = Pick<SaveStorage, "readMeta" | "writeMeta">;

/** The missions won so far. A store that does not answer, or holds anything else, says none. */
export async function readWon(storage: MetaStore): Promise<readonly string[]> {
  const kept = await storage.readMeta(WON_META);
  if (!kept.ok || !Array.isArray(kept.value)) return [];
  return kept.value.filter((id): id is string => knownMission(id) !== null);
}

/** Notes a win, once. */
export async function noteWin(storage: MetaStore, id: string): Promise<void> {
  const won = await readWon(storage);
  if (knownMission(id) === null || won.includes(id)) return;
  await storage.writeMeta(WON_META, [...won, id]);
}

/** The meta key under which the finished towns are kept, by mission. */
export const TOWNS_META = "campaign.towns";

/** A finished town on the day of its victory. */
export interface TownNote {
  readonly year: number;
  /** Null for a town whose save does not say it any more. */
  readonly residents: number | null;
  /** Promises to neighbours it had kept; absent for a town that nobody asked for anything. */
  readonly kept?: number;
}

/** Years and residents no town reaches: a number beyond them is a broken note. */
const NOTE_MOST = 1_000_000;
const whole = (value: unknown, least: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= least && value < NOTE_MOST;

/** The note as it was kept, or null for anything else: also for the copy a save holds. */
export function townNoteFrom(value: unknown): TownNote | null {
  if (typeof value !== "object" || value === null) return null;
  const { year, residents, kept } = value as Record<string, unknown>;
  return whole(year, 1) ? { year, residents: whole(residents, 1) ? residents : null, ...(whole(kept, 0) ? { kept } : {}) } : null;
}

const notesIn = (value: unknown): Readonly<Record<string, unknown>> => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** How the finished town of a mission was, or null: never won, or won before there was a note. */
export async function readTown(storage: MetaStore, id: string): Promise<TownNote | null> {
  const kept = await storage.readMeta(TOWNS_META);
  return kept.ok ? townNoteFrom(notesIn(kept.value)[id]) : null;
}

/** The finished towns in the order they were governed: the campaign cord of the Valley Map (D_valley_map). */
export async function readTowns(storage: MetaStore): Promise<readonly { readonly mission: CampaignMission; readonly note: TownNote }[]> {
  const kept = await storage.readMeta(TOWNS_META);
  const notes = kept.ok ? notesIn(kept.value) : {};
  return CAMPAIGN.flatMap((mission) => {
    const note = townNoteFrom(notes[mission.id]);
    return note === null ? [] : [{ mission, note }];
  });
}

/** Notes a finished town. The latest victory stands; `onlyNew` leaves a note that is there alone. */
export async function noteTown(storage: MetaStore, id: string, note: TownNote, onlyNew = false): Promise<void> {
  const kept = await storage.readMeta(TOWNS_META);
  // A store that does not answer now is not written over: the notes of other towns may be in it.
  if (!kept.ok || knownMission(id) === null) return;
  const notes = notesIn(kept.value);
  if (onlyNew && townNoteFrom(notes[id]) !== null) return;
  // Only what is a note goes back, so that a broken one does not last.
  const good = CAMPAIGN.flatMap((mission) => {
    const known = townNoteFrom(notes[mission.id]);
    return known === null || mission.id === id ? [] : [[mission.id, { ...known }] as const];
  });
  await storage.writeMeta(TOWNS_META, Object.fromEntries([...good, [id, { ...note }]]));
}

/** The note of a won town that is opened later: the day from its victory, the residents from its annals at the end of that month. */
export function townNoteOf(view: Pick<SimView, "annals" | "mission">, calendar: { readonly ticksPerDay: number; readonly daysPerMonth: number; readonly months: readonly unknown[] }): TownNote | null {
  const { wonTick } = view.mission;
  if (wonTick < 0) return null;
  const month = Math.floor(wonTick / (calendar.ticksPerDay * calendar.daysPerMonth));
  return townNoteFrom({ year: Math.floor(month / calendar.months.length) + 1, residents: view.annals().find((row) => row.month === month)?.residents ?? null });
}

/** The missions beside the first that the title offers: those whose forerunner is won. */
export function offeredMissions(won: readonly string[]): readonly CampaignMission[] {
  return CAMPAIGN.filter((_, index) => index > 0 && won.includes(CAMPAIGN[index - 1]?.id ?? ""));
}
