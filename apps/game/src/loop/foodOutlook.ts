// Will the food last until the harvest? One reading for the "Food" cell of the top bar, the
// mood's word and the page of the stores in the town's sheet (D_stores_and_overview,
// D_food_seen_ahead), so that the three can never disagree. Pure reading and arithmetic.

import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";
import type { FoodCellSample, FoodOutlookSample, ReasonLine } from "@rc/ui";

import { stallGoods, tenthsToHarvest } from "../guide/townFacts";
import { fieldFeeds, goalFields } from "../guide/townSteps";
import type { Home } from "./townStores";

const isFood = (content: ContentDb, good: number): boolean => content.goods[good]?.category === "food";

/** Units of food in the stores, counted as the core counts them for a goal: what lies under rubble is not in store. */
export function storedFood({ buildings }: Pick<SimView, "buildings">, content: ContentDb): number {
  let units = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || buildings.ruin[slot] === RUIN_RUBBLE || content.buildings[buildings.kind[slot] ?? -1]?.storage == null) continue;
    for (let good = 0; good < content.goods.length; good++) if (isFood(content, good)) units += buildings.stock(slot, good);
  }
  return units;
}

/**
 * How long the food lasts, set against the time to the harvest. `spareTenths`: tenths of a month
 * past the harvest under which the food is called close (data/town-sheet.json).
 */
export function foodOutlook(view: SimView, content: ContentDb, homes: readonly Home[], spareTenths: number): FoodOutlookSample {
  const { buildings } = view;
  const { housing, calendar } = content;
  const people = view.city().population;
  if (people === 0) return { state: "nobody", line: { key: "council.stores.food.nobody" }, storesTenths: 0, allTenths: 0, harvestTenths: null, fields: null, fieldsShort: false };
  const stored = storedFood(view, content);
  const perUnit = housing.foodResidentsPerUnitMonth;
  const tenths = (residentMonths: number): number => Math.floor((residentMonths * 10) / people);
  let atHome = 0;
  for (const { slot } of homes) for (let good = 0; good < content.goods.length; good++) if (isFood(content, good)) atHome += buildings.stock(slot, good);
  const stalls = stallGoods(view, content, -1);
  const feeds = fieldFeeds(view, content);
  const fields: ReasonLine = feeds === 0 ? { key: "council.stores.fields.none" } : { key: feeds < people ? "council.stores.fields.short" : "council.stores.fields", params: { feeds: { key: "council.span.people", count: feeds }, people } };
  const storesTenths = tenths(stored * perUnit);
  const allTenths = tenths((stored + stalls) * perUnit + atHome);
  const until = tenthsToHarvest(content, view.date());
  const more = { storesTenths, allTenths, harvestTenths: until, fields, fieldsShort: feeds < people };
  if (until === 0) {
    const year = calendar.months.length;
    const lasts = storesTenths >= year * 10;
    return { state: "harvest", line: { key: lasts ? "council.stores.food.harvest.enough" : "council.stores.food.harvest", params: { need: Math.ceil((people * year) / perUnit), have: stored } }, ...more };
  }
  if (until === null || allTenths >= until + spareTenths) return { state: "lasts", line: { key: "council.stores.food.lasts" }, ...more };
  if (allTenths >= until) return { state: "close", line: { key: "council.stores.food.close" }, ...more };
  const { monthIndex, dayIndex } = view.date();
  const ends = Math.floor((monthIndex * 10 + (dayIndex * 10) / calendar.daysPerMonth + allTenths) / 10) % calendar.months.length;
  return {
    state: "short",
    line: allTenths === 0 ? { key: "council.stores.food.gone" } : { key: "council.stores.food.short", params: { month: { key: calendar.months[ends]?.nameKey ?? "" } } }, ...more,
  };
}

/** Whole months for the top bar. */
const months = (tenths: number, up: boolean): number => (up ? Math.ceil(tenths / 10) : Math.floor(tenths / 10));

/**
 * The outlook as the top bar's cell. The food is rounded down. The way to the harvest is rounded
 * up while the food falls short of it, and down otherwise: so the two figures always say the
 * same as the state ("7 months, harvest in 8" is short, "7 and 7" is not).
 */
export function foodCell({ state, allTenths, harvestTenths, line, fields }: FoodOutlookSample, goalPeople: number, residents: number): FoodCellSample {
  return {
    state, line, fields, gone: state !== "nobody" && allTenths === 0,
    months: state === "nobody" ? null : months(allTenths, false),
    harvestMonths: harvestTenths === null || harvestTenths === 0 ? null : months(harvestTenths, state === "short"),
    ...(goalPeople <= residents ? {} : { goalFields: { key: "ui.status.food.goal", params: { people: goalPeople, fields: goalFields(goalPeople) } } }),
  };
}
