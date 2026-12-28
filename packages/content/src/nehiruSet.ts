// Nehiru as documents a mission's set takes on over the Keepers' and Dovar's (keepersSet.ts, dovarSet.ts; decision D_nehiru): the fourth Keeper
// behind the three that are there, with a service and a shrine of his own. Mission 5 is the first with him.
//
// An entry of its own, for the same reason as Dovar's: it stays out of the first download, and out of the sets of missions 3 and 4.
import buildings from "../data/buildings/nehiru.json";
import nehiru from "../data/keepers-nehiru.json";
import services from "../data/services-nehiru.json";
import textEn from "../text/nehiru.en.json";
import textRu from "../text/nehiru.ru.json";
import type { RawContent, TextCatalogues } from "./schema/types";

export const nehiruTexts: TextCatalogues = { en: textEn, ru: textRu };

/** `raw`: a set that has the Keepers already, and the standing stone his feast goes to. */
export function withNehiru(raw: RawContent): RawContent {
  const table = raw.keepers as { readonly keepers: readonly unknown[] };
  return {
    ...raw, keepers: { ...table, keepers: [...table.keepers, nehiru.keeper] },
    buildingRules: [...raw.buildingRules, buildings], moreServices: [...(raw.moreServices ?? []), services],
  };
}
