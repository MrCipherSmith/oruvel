// The campaign's list of missions: the one place where a level is entered (D_level_is_a_folder).
// The game's list, a mission's data set, its map, what the first download leaves out and which
// models a build ships all follow it, or are held to it by tests/missions.test.ts.
//
// It holds names only and is part of the first download: the list of saves must name a town of a
// mission whose data is not loaded. The order here is the order of play; `order` in a mission's own
// file says the same, and tests/campaign.test.ts compares the two.
import { loadBaseContent, mission1Texts } from "./base";
import type { ContentDb, TextCatalogues } from "./schema/types";

export interface MissionEntry {
  /** The name of the mission's folder under `data/missions`, `m<two digits>_<name>`. */
  readonly id: string;
  /** True where the voice has no line for the victory (`voice.json`): the Council's letter is then read. */
  readonly readsVictory: boolean;
  /**
   * The content the mission is played with; a new ContentDb on each call. A later mission's
   * comes from an import of its own, so that it stays out of the first download.
   */
  content(): Promise<ContentDb>;
  /**
   * What only this mission says, from its folder (`text.ru.json`, `text.en.json`). Its town's name and its
   * title are not among them: the lists need those before, so they stand in the shared texts.
   */
  texts(): Promise<TextCatalogues>;
}

/** In the order they are played. */
export const MISSIONS: readonly MissionEntry[] = [
  { id: "m01_first_furrow", readsVictory: false, content: () => Promise.resolve().then(loadBaseContent), texts: () => Promise.resolve(mission1Texts) },
  {
    id: "m02_clay_and_reed", readsVictory: true,
    content: async () => (await import("./mission2")).loadMission2Content(), texts: async () => (await import("./mission2")).mission2Texts,
  },
  {
    id: "m03_keepers_hill", readsVictory: true,
    content: async () => (await import("./mission3")).loadMission3Content(), texts: async () => (await import("./mission3")).mission3Texts,
  },
  {
    id: "m04_road_keepers_port", readsVictory: true,
    content: async () => (await import("./mission4")).loadMission4Content(), texts: async () => (await import("./mission4")).mission4Texts,
  },
  {
    id: "m05_thin_water", readsVictory: true,
    content: async () => (await import("./mission5")).loadMission5Content(), texts: async () => (await import("./mission5")).mission5Texts,
  },
];
