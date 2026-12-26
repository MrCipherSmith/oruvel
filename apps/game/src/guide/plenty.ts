// When another granary is no help (D_mission_2_way_out). The advice for full granaries was always "build
// one more". A town the owner showed had 303 people, granaries full to the roof, nine cut plots with nowhere to go
// and too few hands for what stood already: the grain in store was far more than it could eat.
//
// THE RULE, from the town's own reckoning: there is plenty when the food in stores and stalls feeds everybody
// until the next harvest and a whole year beyond, and no goal still asks for more of it in store: such a town has its bread
// though the coming harvest should fail, so a plot switched off now starves nobody. (With half a year beyond, a town of sixty
// in debt was told to rest its plots a month before the harvest, and went hungry.) What lies on the plots is not counted.

import type { ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { TextParams } from "@rc/ui";

import { storesFood, stallGoods, tenthsToHarvest } from "./townFacts";

/** Whole months the food in stores and stalls lasts, when that is plenty; else null. */
export function plentyMonths(view: SimView, content: ContentDb): number | null {
  const people = view.city().population;
  const date = view.date();
  const until = tenthsToHarvest(content, date);
  if (people === 0 || until === null) return null;
  const year = content.calendar.months.length;
  const { buildings } = view;
  let units = stallGoods(view, content, -1);
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = content.buildings[buildings.kind[slot] ?? -1];
    if (buildings.alive[slot] !== 1 || kind === undefined || kind.role !== "storage" || !storesFood(kind)) continue;
    for (let good = 0; good < content.goods.length; good++) if (content.goods[good]?.category === "food") units += buildings.stock(slot, good);
  }
  if (view.goals().some((goal) => goal.kind === "stock" && !goal.met && (goal.good < 0 || content.goods[goal.good]?.category === "food"))) return null;
  const tenths = Math.floor((units * content.housing.foodResidentsPerUnitMonth * 10) / people);
  return tenths >= until + year * 10 ? Math.floor(tenths / 10) : null;
}

/** What helps where the granaries are full: another one, or in a town with plenty fewer plots, a sale, or more people. */
export function fullStoreAdvice(view: SimView, content: ContentDb, more: string): { readonly key: string; readonly params?: TextParams } {
  // In mission 1 there are no plots to switch off and no caravan: its granaries are its goal.
  const months = content.town === null ? null : plentyMonths(view, content);
  if (months === null) return { key: more };
  const buys = view.mission.callers().some((caller) => caller.buys.some((good) => content.goods[good]?.category === "food"));
  return {
    key: view.labour().openJobs > 0 ? "herald.plenty.hands" : "herald.plenty.grow",
    params: { months: { key: "guide.span.months", count: months }, sell: buys ? { key: "herald.plenty.sell" } : "" },
  };
}
