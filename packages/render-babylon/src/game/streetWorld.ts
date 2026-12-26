// What the townspeople know of the city: the simulation's view, read for `streetLife.ts`. Water and
// food are the simulation's own answers, the same ones the panels show.

import type { ContentDb, StreetLifeDef } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { WATER_SURFACE_LIFT_STEPS } from "./groundMath.js";
import { harvestLies, PLOT_STATE_SOWN } from "./modelTable.js";
import { PLACE_FIELD, PLACE_GARDEN, PLACE_HOUSE, PLACE_NONE, PLACE_STALL, PLACE_WELL, StreetLife, type StreetWorld } from "./streetLife.js";

/** The simulation gives the level in 1/1024 of a height step. */
const LEVEL_FP_ONE = 1024;

/** What each building kind of the content is to a townsperson. */
export function streetPlaces(content: ContentDb): number[] {
  return content.buildings.map((kind) =>
    kind.plot !== null ? PLACE_FIELD : kind.role === "house" ? PLACE_HOUSE : kind.role === "water_source" ? PLACE_WELL : kind.role === "vendor" ? PLACE_STALL : kind.role === "garden" ? PLACE_GARDEN : PLACE_NONE,
  );
}

export function streetWorldOf(view: SimView, content: ContentDb): StreetWorld {
  const foods = content.goods.flatMap((good, i) => (good.category === "food" ? [i] : []));
  const { terrain, height } = view.grid.layers;
  const river = content.terrain.map((kind) => kind.id === "river");
  const floodable = content.terrain.map((_, i) => content.flood.floodableTerrain.includes(i));
  const wildest = Math.max(0, content.flood.strengths.length - 1);
  const surface = (levelFp: number): number => levelFp / LEVEL_FP_ONE + WATER_SURFACE_LIFT_STEPS;
  // Ages change with the day or with the number of people, and are asked for at every tick.
  const ages = new Map<number, { readonly sign: number; readonly answer: { readonly children: number; readonly old: number } | null }>();
  const { ticksPerDay } = content.calendar;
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
      agesOf: (slot) => {
        const sign = Math.floor(view.tick / ticksPerDay) * 1024 + (view.buildings.residents[slot] ?? 0);
        const known = ages.get(slot);
        if (known?.sign === sign) return known.answer;
        const answer = view.houseFamily(slot);
        ages.set(slot, { sign, answer });
        return answer;
      },
      isWater: (tile) => river[terrain[tile] ?? -1] === true || (floodable[terrain[tile] ?? -1] === true && (height[tile] ?? 0) <= view.flood.lowWaterLevel + WATER_SURFACE_LIFT_STEPS),
    },
    fields: {
      isSown: (slot) => view.buildings.state[slot] === PLOT_STATE_SOWN,
      hasSheaves: (slot) => slot >= 0 && harvestLies(view.buildings.state[slot] ?? 0, view.buildings.stockTotal(slot)),
      handsOf: (slot) => view.buildings.workers(slot),
      cartersOf: (slot) => view.buildings.walkersOut[slot] ?? 0,
    },
    flood: {
      stepOf: (tile) => (floodable[terrain[tile] ?? -1] === true ? (height[tile] ?? 0) : Infinity),
      surfaceAt: (tick, highest) => surface(highest ? view.flood.levelFpAt(tick, wildest) : view.flood.levelFpAt(tick)),
    },
  };
}

/** The townspeople of a city: its view, its calendar with the months of the fields, and the tunables. */
export function streetOf(view: SimView, content: ContentDb, tuning: StreetLifeDef): StreetLife {
  const { calendar } = content;
  const months: { sow: number[]; cut: number[] } = { sow: [], cut: [] };
  for (const { plot } of content.buildings) {
    if (plot === null) continue;
    const sow = calendar.seasons[plot.growSeason]?.firstMonth ?? 0;
    if (!months.sow.includes(sow)) months.sow.push(sow);
    if (!months.cut.includes(plot.harvestMonth)) months.cut.push(plot.harvestMonth);
  }
  return new StreetLife(streetWorldOf(view, content), streetPlaces(content), tuning, {
    ticksPerMonth: Math.max(1, calendar.ticksPerDay * calendar.daysPerMonth),
    monthsPerYear: Math.max(1, calendar.months.length),
    ticksPerDay: Math.max(1, calendar.ticksPerDay),
    sowMonths: months.sow,
    cutMonths: months.cut,
  });
}
