// The content of mission 5 (decision D_mission_5): mission 2's documents without what only that mission says, all four Keepers and the great
// feast, the rules of great works (the crop of a plot, field hands and silt are among them) and the buildings of the trade routes. On top come the
// kinds missions 3 and 4 brought that this town builds too, and what the mission's own folder brings (own.json): drying floor, date grove,
// story court and pool. An entry of its own (`@rc/content/mission-5`), as the other later missions have.
import later3 from "../data/missions/m03_keepers_hill/own.json";
import text3En from "../data/missions/m03_keepers_hill/text.en.json";
import text3Ru from "../data/missions/m03_keepers_hill/text.ru.json";
import later4 from "../data/missions/m04_road_keepers_port/own.json";
import text4En from "../data/missions/m04_road_keepers_port/text.en.json";
import text4Ru from "../data/missions/m04_road_keepers_port/text.ru.json";
import mission05 from "../data/missions/m05_thin_water/mission.json";
import own from "../data/missions/m05_thin_water/own.json";
import textEn from "../data/missions/m05_thin_water/text.en.json";
import textRu from "../data/missions/m05_thin_water/text.ru.json";
import { compileContent } from "./compile";
import { dovarTexts, withDovar } from "./dovarSet";
import { keeperTexts, withKeepers } from "./keepersSet";
import { sharedMission2Content } from "./mission2";
import { missionSet } from "./missionSet";
import { nehiruTexts, withNehiru } from "./nehiruSet";
import { routeTexts, withRoutes } from "./routesSet";
import type { ContentDb, RawContent, TextCatalogues } from "./schema/types";
import { withWorks, worksTexts } from "./worksSet";

/** The kinds of missions 3 and 4 that are built here too. The crew comes along because the rules of great works name it. */
const FROM_MISSION_3 = { buildings: ["fishing_jetty", "silt_yard", "oil_press", "tutor_porch", "music_stage", "statue_small"], walkers: ["tutor", "musician", "work_crew"] };
const FROM_MISSION_4 = { buildings: ["brewery", "loom"], walkers: [] };
const picked = <T extends { readonly id: string }>(kinds: readonly T[], ids: readonly string[]): T[] => kinds.filter(({ id }) => ids.includes(id));

const all = {
  ...own,
  buildings: [...picked(later3.buildings, FROM_MISSION_3.buildings), ...picked(later4.buildings, FROM_MISSION_4.buildings), ...own.buildings],
  walkers: [...picked(later3.walkers, FROM_MISSION_3.walkers), ...own.walkers],
};

/** Raw documents of mission 5's set. Tests copy and alter these to try other values. */
export const rawMission5Content: RawContent = missionSet(withRoutes(withWorks(withNehiru(withDovar(withKeepers(sharedMission2Content))))), mission05, { own: all });

/** Compiles the set of mission 5. Returns a new ContentDb on each call. */
export function loadMission5Content(): ContentDb {
  return compileContent(rawMission5Content);
}

/** The words of the kinds taken over from an earlier mission, out of its folder: they stand there once. */
const namesOf = (texts: Readonly<Record<string, string>>, from: { readonly buildings: readonly string[]; readonly walkers: readonly string[] }): Record<string, string> =>
  Object.fromEntries(Object.entries(texts).filter(([key]) => {
    const [sort = "", id = ""] = key.split(".");
    return (sort === "building" && from.buildings.includes(id)) || (sort === "walker" && from.walkers.includes(id));
  }));

/** What only mission 5 says, and what is said of the Keepers, of the rules of great works, of trade routes and of the kinds of missions 3 and 4. */
export const mission5Texts: TextCatalogues = {
  en: {
    ...keeperTexts.en, ...dovarTexts.en, ...nehiruTexts.en, ...worksTexts.en, ...routeTexts.en, ...namesOf(text3En, FROM_MISSION_3), ...namesOf(text4En, FROM_MISSION_4), ...textEn,
  },
  ru: {
    ...keeperTexts.ru, ...dovarTexts.ru, ...nehiruTexts.ru, ...worksTexts.ru, ...routeTexts.ru, ...namesOf(text3Ru, FROM_MISSION_3), ...namesOf(text4Ru, FROM_MISSION_4), ...textRu,
  },
};
