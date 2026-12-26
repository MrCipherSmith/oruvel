// The Keepers as documents a mission's set takes on (D_keepers; docs/planning/keepers.md): their
// table, a service, a shrine and a walker, each behind what the set has, so that no kind there
// changes its number, and the knots that need them, each last on its strand; Memory is the last strand and has none of its own. Missions 1 and 2 do not have them.
//
// An entry of its own (`@rc/content/keepers`), which index.ts does not export: what stands here belongs to
// later missions and stays out of the first download (docs/planning/adding-a-level.md, 11). The first mission with
// Keepers lays its set over with this and names in its mission.json who has arrived and that their shrines may be built.
import buildings from "../data/buildings/keepers.json";
import keepers from "../data/keepers.json";
import knots from "../data/knots-keepers.json";
import services from "../data/services-keepers.json";
import walkers from "../data/walkers/keepers.json";
import textEn from "../text/keepers.en.json";
import textRu from "../text/keepers.ru.json";
import type { RawContent, TextCatalogues } from "./schema/types";

/** What only a mission with Keepers says. It comes in one file with their data. */
export const keeperTexts: TextCatalogues = { en: textEn, ru: textRu };

type Strands = { readonly strands: readonly { readonly id: string; readonly knots: readonly unknown[] }[] };
const withKnots = (raw: Strands): Strands => ({
  ...raw,
  strands: raw.strands.map((strand) => ({ ...strand, knots: [...strand.knots, ...knots.knots.filter((knot) => knot.strand === strand.id).map(({ id, nameKey, condition }) => ({ id, nameKey, condition }))] })),
});

export function withKeepers(raw: RawContent): RawContent {
  return {
    ...raw, keepers,
    buildingRules: [...raw.buildingRules, buildings], walkerRules: [...raw.walkerRules, walkers], moreServices: [...(raw.moreServices ?? []), services],
    ...(raw.strands === undefined ? {} : { strands: withKnots(raw.strands as Strands) }),
  };
}
