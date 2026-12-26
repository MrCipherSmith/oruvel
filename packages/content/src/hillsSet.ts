// The rules of the copper hills as documents a mission's set takes on (D_hill_rules): what runs out in the ground, the diggings,
// the smith, the quarry that wears its tools, the School that uses up cords, the House of healing, and the knot Many Crafts.
// Every kind stands behind what the set has, so that no kind there changes its number. A kind the set has already stays as
// it is there: another mission may have brought its own woodcutters or its tutor.
//
// An entry of its own (`@rc/content/hills`), which index.ts does not export, for the reason keepersSet.ts gives. The first mission
// that has them lays its set over with this and names in its mission.json what may be built and the knot.
import buildings from "../data/buildings/hills.json";
import deposits from "../data/deposits.json";
import knots from "../data/knots-hills.json";
import walkers from "../data/walkers/hills.json";
import textEn from "../text/hills.en.json";
import textRu from "../text/hills.ru.json";
import { withKnots } from "./moreKnots";
import type { Strands } from "./moreKnots";
import type { RawContent, TextCatalogues } from "./schema/types";

/** What only a mission with these rules says. It comes in one file with their data. */
export const hillTexts: TextCatalogues = { en: textEn, ru: textRu };

interface Kinds { readonly _note?: string; readonly kinds: readonly { readonly id: string }[] }

/** A file of kinds without those that one of `files` defines already. */
function without(file: Kinds, files: readonly unknown[]): Kinds {
  const known = new Set((files as readonly Kinds[]).flatMap(({ kinds }) => kinds.map(({ id }) => id)));
  return { ...file, kinds: file.kinds.filter(({ id }) => !known.has(id)) };
}

export function withHills(raw: RawContent): RawContent {
  return {
    ...raw, deposits,
    buildingRules: [...raw.buildingRules, without(buildings, raw.buildingRules)], walkerRules: [...raw.walkerRules, without(walkers, raw.walkerRules)],
    ...(raw.strands === undefined ? {} : { strands: withKnots(raw.strands as Strands, knots) }),
  };
}
