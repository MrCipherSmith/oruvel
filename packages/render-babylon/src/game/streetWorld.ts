// What the townspeople know of the city: the simulation's view, read for `streetLife.ts`. Water and
// food are the simulation's own answers, the same ones the panels show.

import type { ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { WATER_SURFACE_LIFT_STEPS } from "./groundMath.js";
import { PLACE_FIELD, PLACE_HOUSE, PLACE_NONE, PLACE_STALL, PLACE_WELL, type StreetWorld } from "./streetLife.js";

/** The simulation gives the level in 1/1024 of a height step. */
const LEVEL_FP_ONE = 1024;

/** What each building kind of the content is to a townsperson. */
export function streetPlaces(content: ContentDb): number[] {
  return content.buildings.map((kind) =>
    kind.plot !== null ? PLACE_FIELD : kind.role === "house" ? PLACE_HOUSE : kind.role === "water_source" ? PLACE_WELL : kind.role === "vendor" ? PLACE_STALL : PLACE_NONE,
  );
}

export function streetWorldOf(view: SimView, content: ContentDb): StreetWorld {
  const foods = content.goods.flatMap((good, i) => (good.category === "food" ? [i] : []));
  const { terrain, height } = view.grid.layers;
  const river = content.terrain.map((kind) => kind.id === "river");
  const floodable = content.terrain.map((_, i) => content.flood.floodableTerrain.includes(i));
  const wildest = Math.max(0, content.flood.strengths.length - 1);
  const surface = (levelFp: number): number => levelFp / LEVEL_FP_ONE + WATER_SURFACE_LIFT_STEPS;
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
      isWater: (tile) => river[terrain[tile] ?? -1] === true || (floodable[terrain[tile] ?? -1] === true && (height[tile] ?? 0) <= view.flood.lowWaterLevel + WATER_SURFACE_LIFT_STEPS),
    },
    flood: {
      stepOf: (tile) => (floodable[terrain[tile] ?? -1] === true ? (height[tile] ?? 0) : Infinity),
      surfaceAt: (tick, highest) => surface(highest ? view.flood.levelFpAt(tick, wildest) : view.flood.levelFpAt(tick)),
    },
  };
}
