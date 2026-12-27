// The content of mission 4 (decision D_mission_4): mission 2's documents without what only that mission says, the Keepers with Dovar and the great
// feast, the rules of great works (the crop of a plot and field hands are among them) the buildings of the trade routes and the footbridge. On top
// come the kinds mission 3 brought that this town builds too, and what the mission's own folder brings (own.json): brewery,
// loom, plaza and flax. An entry of its own (`@rc/content/mission-4`), as the other later missions have.
import later from "../data/missions/m03_keepers_hill/own.json";
import mission04 from "../data/missions/m04_road_keepers_port/mission.json";
import laterEn from "../data/missions/m03_keepers_hill/text.en.json";
import laterRu from "../data/missions/m03_keepers_hill/text.ru.json";
import own from "../data/missions/m04_road_keepers_port/own.json";
import textEn from "../data/missions/m04_road_keepers_port/text.en.json";
import textRu from "../data/missions/m04_road_keepers_port/text.ru.json";
import { bridgeTexts, withFootbridge } from "./bridgeSet";
import { compileContent } from "./compile";
import { dovarTexts, withDovar } from "./dovarSet";
import { keeperTexts, withKeepers } from "./keepersSet";
import { sharedMission2Content } from "./mission2";
import { missionSet } from "./missionSet";
import { routeTexts, withRoutes } from "./routesSet";
import type { ContentDb, RawContent, TextCatalogues } from "./schema/types";
import { withWorks, worksTexts } from "./worksSet";

/** The kinds of mission 3 that are built here too. Its monument and what serves it stay on its hill; the crew comes along because the rules of great works name it. */
const FROM_MISSION_3 = { buildings: ["fishing_jetty", "oil_press", "tutor_porch", "music_stage", "statue_small"], walkers: ["tutor", "musician", "work_crew"] };
const picked = <T extends { readonly id: string }>(kinds: readonly T[], ids: readonly string[]): T[] => kinds.filter(({ id }) => ids.includes(id));

const all = {
  _note: own._note,
  buildings: [...picked(later.buildings, FROM_MISSION_3.buildings), ...own.buildings],
  walkers: picked(later.walkers, FROM_MISSION_3.walkers),
  crops: [...later.crops, ...own.crops],
};

/** Raw documents of mission 4's set. Tests copy and alter these to try other values. */
export const rawMission4Content: RawContent = missionSet(withFootbridge(withRoutes(withWorks(withDovar(withKeepers(sharedMission2Content))))), mission04, { own: all });

/** Compiles the set of mission 4. Returns a new ContentDb on each call. */
export function loadMission4Content(): ContentDb {
  return compileContent(rawMission4Content);
}

/** The words of the kinds taken over from mission 3, out of its folder: they stand there once. */
const namesOf = (texts: Readonly<Record<string, string>>): Record<string, string> => Object.fromEntries(Object.entries(texts).filter(([key]) => {
  const [sort = "", id = ""] = key.split(".");
  return (sort === "building" && FROM_MISSION_3.buildings.includes(id)) || (sort === "walker" && FROM_MISSION_3.walkers.includes(id));
}));

/** What only mission 4 says, and what is said of the Keepers, of the rules of great works, of trade routes and of mission 3's kinds. */
export const mission4Texts: TextCatalogues = {
  en: { ...keeperTexts.en, ...dovarTexts.en, ...worksTexts.en, ...routeTexts.en, ...bridgeTexts.en, ...namesOf(laterEn), ...textEn }, ru: { ...keeperTexts.ru, ...dovarTexts.ru, ...worksTexts.ru, ...routeTexts.ru, ...bridgeTexts.ru, ...namesOf(laterRu), ...textRu },
};
