// Dovar and the great feast as documents a mission's set takes on over the Keepers' (keepersSet.ts; decision D_dovar_and_great_feasts): the third
// Keeper behind the two that are there, with a service and a shrine of his own, and the second kind of feast. Mission 4 is the first with them.
//
// An entry of its own, for the same reason as the Keepers': it stays out of the first download, and out of mission 3, whose set and hash do not change.
import buildings from "../data/buildings/dovar.json";
import dovar from "../data/keepers-dovar.json";
import services from "../data/services-dovar.json";
import textEn from "../text/dovar.en.json";
import textRu from "../text/dovar.ru.json";
import type { RawContent, TextCatalogues } from "./schema/types";

export const dovarTexts: TextCatalogues = { en: textEn, ru: textRu };

/** `raw`: a set that has the Keepers already. */
export function withDovar(raw: RawContent): RawContent {
  const { keepers: table, feast, ...rest } = raw.keepers as { readonly keepers: readonly unknown[]; readonly feast: object };
  return {
    ...raw, keepers: { ...rest, feast: { ...feast, great: dovar.great }, keepers: [...table, dovar.keeper] },
    buildingRules: [...raw.buildingRules, buildings], moreServices: [...(raw.moreServices ?? []), services],
  };
}
