// The rules of great works as documents a mission's set takes on (D_works): crews, silt and the thin year (works.json), and
// the two knots a monument ties. Missions 1 and 2 do not have them. Which lodge, yards and monument there are stands in the
// folder of the mission that brings them; what the rules themselves say stands in text/works.*.json.
//
// Used by the entries of missions only: index.ts does not export it, for the reason keepersSet.ts gives.
import knots from "../data/knots-works.json";
import works from "../data/works.json";
import textEn from "../text/works.en.json";
import textRu from "../text/works.ru.json";
import { withKnots } from "./missionSet";
import type { RawContent, TextCatalogues } from "./schema/types";

export const worksTexts: TextCatalogues = { en: textEn, ru: textRu };

export function withWorks(raw: RawContent): RawContent {
  return { ...raw, works, ...(raw.strands === undefined ? {} : { strands: withKnots(raw.strands, knots) }) };
}
