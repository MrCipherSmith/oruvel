// Which data a town is played with (docs/planning/m2-build-plan.md, task 1.1). The game, the
// replay tool, the settler and the tests all ask here, so that a town is never opened with a set it
// was not founded on. A save names its mission in the header of its envelope, a replay in its start:
// the set is chosen from that, before anything is decoded. Should a caller choose wrongly all the
// same, the simulation refuses the save ("load.otherContent").
import { loadBaseContent, textCatalogues } from "./base";
import { MISSIONS, type MissionEntry } from "./missions";
import type { ContentDb, TextCatalogues } from "./schema/types";

function listed(missionId: string): MissionEntry {
  const mission = MISSIONS.find(({ id }) => id === missionId);
  if (mission === undefined) throw new Error(`no mission "${missionId}" in the list (packages/content/src/missions.ts)`);
  return mission;
}

/**
 * The content a mission is played with; a new ContentDb on each call, as from `loadBaseContent`.
 * An id that is not in the list is refused: a level that was left out of it must not be played
 * with the data of the first mission.
 */
export async function loadContentFor(missionId: string): Promise<ContentDb> {
  return listed(missionId).content();
}

/** What only this mission says, to be laid over the shared texts before its town is shown. */
export async function loadTextsFor(missionId: string): Promise<TextCatalogues> {
  return listed(missionId).texts();
}

/** Every text of the game, of all missions together: for checks and tools, not for the page. */
export async function loadAllTexts(): Promise<TextCatalogues> {
  const own = await Promise.all(MISSIONS.map((mission) => mission.texts()));
  const all = (language: keyof TextCatalogues) => Object.assign({}, textCatalogues[language], ...own.map((texts) => texts[language])) as TextCatalogues[typeof language];
  return { en: all("en"), ru: all("ru") };
}

/**
 * The content to open a kept town with. A town may name a mission that is in no list: a sandbox
 * city, a city of the first builds, or one of a newer build. It is tried with data set 1, on which
 * every city without a mission of its own was founded, and the simulation has the last word: it
 * opens the town or refuses it with a reason, and never changes the save.
 */
export async function loadContentOfSave(missionId: string): Promise<ContentDb> {
  return MISSIONS.some(({ id }) => id === missionId) ? loadContentFor(missionId) : loadBaseContent();
}
