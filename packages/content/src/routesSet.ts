// The buildings that receive trade routes, who comes to them and the knot they tie, as documents a mission's set takes on (D_trade_routes): behind
// what the set has, so that no kind there changes its number. Missions 1 and 2 do not have them.
//
// An entry of its own (`@rc/content/routes`), like the Keepers' (keepersSet.ts) and for the same reason: it stays
// out of the first download. A mission with routes lays its set over with this and allows the buildings in its mission.json.
import buildings from "../data/buildings/routes.json";
import knots from "../data/knots-routes.json";
import walkers from "../data/walkers/routes.json";
import textEn from "../text/routes.en.json";
import textRu from "../text/routes.ru.json";
export { loadValleyMap } from "./valleyMap";
import { withKnots } from "./missionSet";
import type { RawContent, TextCatalogues } from "./schema/types";

/** What only a mission with routes says. It comes in one file with their data. */
export const routeTexts: TextCatalogues = { en: textEn, ru: textRu };

export function withRoutes(raw: RawContent): RawContent {
  return { ...raw, buildingRules: [...raw.buildingRules, buildings], walkerRules: [...raw.walkerRules, walkers], ...(raw.strands === undefined ? {} : { strands: withKnots(raw.strands, knots) }) };
}
