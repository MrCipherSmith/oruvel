// What the townspeople know of the city: the simulation's view, read for `streetLife.ts`. Water and
// food are the simulation's own answers, the same ones the panels show.

import type { ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { PLACE_FIELD, PLACE_HOUSE, PLACE_NONE, PLACE_STALL, PLACE_WELL, type StreetWorld } from "./streetLife.js";

/** What each building kind of the content is to a townsperson. */
export function streetPlaces(content: ContentDb): number[] {
  return content.buildings.map((kind) =>
    kind.plot !== null ? PLACE_FIELD : kind.role === "house" ? PLACE_HOUSE : kind.role === "water_source" ? PLACE_WELL : kind.role === "vendor" ? PLACE_STALL : PLACE_NONE,
  );
}

export function streetWorldOf(view: SimView, content: ContentDb): StreetWorld {
  const foods = content.goods.flatMap((good, i) => (good.category === "food" ? [i] : []));
  const { terrain } = view.grid.layers;
  const river = content.terrain.map((kind) => kind.id === "river");
  return {
    get tick() { return view.tick; },
    get grid() { return view.grid; },
    get buildings() { return view.buildings; },
    homes: {
      reach: (slot) => view.buildings.reach(slot),
      hasFood: (slot) => {
        for (const good of foods) if (view.buildings.stock(slot, good) > 0) return true;
        return false;
      },
      isRiver: (tile) => river[terrain[tile] ?? -1] === true,
    },
  };
}
