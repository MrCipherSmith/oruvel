// The shipped data set: every file under data/ and text/, imported so that bundlers and
// the test runner see them as modules.
import calendar from "../data/calendar.json";
import terrain from "../data/terrain.json";
import roads from "../data/roads.json";
import roadRules from "../data/road-rules.json";
import buildingsCore from "../data/buildings/core.json";
import buildingsSet1 from "../data/buildings/set-1.json";
import walkersCore from "../data/walkers/core.json";
import walkersSet1 from "../data/walkers/set-1.json";
import walkersVisitors from "../data/walkers/visitors.json";
import goodsCore from "../data/goods/core.json";
import services from "../data/services.json";
import housing from "../data/housing-tiers.json";
import flood from "../data/flood.json";
import economy from "../data/economy.json";
import risk from "../data/risk.json";
import trouble from "../data/trouble.json";
import closure from "../data/closure.json";
import mission01 from "../data/missions/m01_first_furrow/mission.json";
import mission01En from "../data/missions/m01_first_furrow/text.en.json";
import mission01Ru from "../data/missions/m01_first_furrow/text.ru.json";
import textEn from "../text/en.json";
import textRu from "../text/ru.json";
import { compileContent } from "./compile";
import type { ContentDb, RawContent, TextCatalogues } from "./schema/types";

/** Raw documents of the shipped data set. Tests copy and alter these to try other values. */
export const rawBaseContent: RawContent = {
  calendar,
  terrain,
  roads,
  buildings: [buildingsCore],
  walkers: [walkersCore],
  roadRules,
  buildingRules: [buildingsSet1],
  walkerRules: [walkersSet1, walkersVisitors],
  goods: [goodsCore],
  services,
  housing,
  flood,
  economy,
  risk,
  trouble,
  missions: [mission01],
  closure,
};

/** Compiles the shipped data set. Returns a new ContentDb on each call. */
export function loadBaseContent(): ContentDb {
  return compileContent(rawBaseContent);
}

/** What only mission 1 says (its folder). */
export const mission1Texts: TextCatalogues = { en: mission01En, ru: mission01Ru };

/**
 * The texts of the first download: what every mission shares, with the names of every town and mission for
 * the lists, and mission 1's own. A later mission's own come with its data (`loadTextsFor`).
 */
export const textCatalogues: TextCatalogues = {
  en: { ...textEn, ...mission1Texts.en },
  ru: { ...textRu, ...mission1Texts.ru },
};
