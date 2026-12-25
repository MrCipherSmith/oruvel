// The missions the game can open, in their order, and which of them the player has reached.
//
// Names are kept here beside the data, not read from it: the list of saves must name a town of
// mission 2 while its data is not loaded (tests/campaign.test.ts holds the two together).
//
// A mission is offered once the one before it is won. The win is noted in the store beside the
// saves the moment the town has it, so that it outlives the town's saves; a town that was won
// before there was such a note is noted when it is opened again. Clearing all data clears it.

import type { TextKey } from "@rc/content";
import type { SaveStorage } from "@rc/save";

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

const named = (id: string): CampaignMission => ({ id, townKey: `mission.${id}.town`, titleKey: `mission.${id}.title` });

/** In the order they are played. */
export const CAMPAIGN: readonly CampaignMission[] = [named(FIRST_MISSION), { ...named(SECOND_MISSION), victoryKey: `mission.${SECOND_MISSION}.victory` }];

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

/** The missions beside the first that the title offers: those whose forerunner is won. */
export function offeredMissions(won: readonly string[]): readonly CampaignMission[] {
  return CAMPAIGN.filter((_, index) => index > 0 && won.includes(CAMPAIGN[index - 1]?.id ?? ""));
}
