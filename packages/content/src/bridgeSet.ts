// The footbridge as documents a mission's set takes on (decision D_footbridge): one more road kind with its rule sheet, behind the two of the ground.
//
// An entry of its own, as Dovar's: a mission whose map asks for no second bank keeps its set and its hash.
import bridge from "../data/footbridge.json";
import textEn from "../text/footbridge.en.json";
import textRu from "../text/footbridge.ru.json";
import type { RawContent, TextCatalogues } from "./schema/types";

export const bridgeTexts: TextCatalogues = { en: textEn, ru: textRu };

export function withFootbridge(raw: RawContent): RawContent {
  const roads = raw.roads as { readonly kinds: readonly unknown[] };
  const rules = raw.roadRules as { readonly kinds: readonly unknown[] };
  return { ...raw, roads: { ...roads, kinds: [...roads.kinds, bridge.road] }, roadRules: { ...rules, kinds: [...rules.kinds, bridge.rules] } };
}
