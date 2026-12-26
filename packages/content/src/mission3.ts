// The content of mission 3 (decision D_mission_3): mission 2's documents without what only that mission says, the Keepers,
// and on top what the mission's own folder brings (own.json): field hands, silt, bricks, blocks, crews and the
// Marker Stair. An entry of its own (`@rc/content/mission-3`), as mission 2's is and for the same reasons.
import mission03 from "../data/missions/m03_keepers_hill/mission.json";
import own from "../data/missions/m03_keepers_hill/own.json";
import textEn from "../data/missions/m03_keepers_hill/text.en.json";
import textRu from "../data/missions/m03_keepers_hill/text.ru.json";
import { compileContent } from "./compile";
import { keeperTexts, withKeepers } from "./keepersSet";
import { sharedMission2Content } from "./mission2";
import { missionSet } from "./missionSet";
import type { ContentDb, RawContent, TextCatalogues } from "./schema/types";
import { withWorks, worksTexts } from "./worksSet";

/** Raw documents of mission 3's set. Tests copy and alter these to try other values. */
export const rawMission3Content: RawContent = missionSet(withWorks(withKeepers(sharedMission2Content)), mission03, { own });

/** Compiles the set of mission 3. Returns a new ContentDb on each call. */
export function loadMission3Content(): ContentDb {
  return compileContent(rawMission3Content);
}

/** What only mission 3 says, and what is said of the Keepers and of great works. */
export const mission3Texts: TextCatalogues = { en: { ...keeperTexts.en, ...worksTexts.en, ...textEn }, ru: { ...keeperTexts.ru, ...worksTexts.ru, ...textRu } };
