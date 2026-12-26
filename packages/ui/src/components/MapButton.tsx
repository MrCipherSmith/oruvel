// The way from the trade page to the Valley Map (D_valley_map). Draws nothing in a town without one.

import { town } from "../town";
import { t } from "../text/runtime";
import { mapHotkey, openValleyMap } from "../valleyMap";
import { lump } from "./councilParts";
import own from "./CouncilTrade.module.css";
import { ValleyGlyph } from "./townGlyphs";

export function MapButton() {
  if (town.value?.map == null) return null;
  const key = mapHotkey.value;
  return (
    <button type="button" class={lump(own.toMap)} data-testid="trade-map" title={key === null ? undefined : t("council.trade.map.key", { key })} onClick={() => openValleyMap()}>
      <ValleyGlyph />
      <span>{t("council.trade.map")}</span>
    </button>
  );
}
