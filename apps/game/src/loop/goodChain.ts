// The way of a good through the town (D_stores_and_overview): who makes it, who keeps it, who
// carries it to the houses, who uses it and who waits for it in vain. The stores' page of the
// town's sheet and the chain on the map read this one answer, so that the page never counts a
// house the map does not show. No rule lives here: what a house needs and what a workshop waits
// for are the core's own answers.

import type { BuildingKindDef, ContentDb, MissionSpec } from "@rc/content";
import { RUIN_RUBBLE, type HouseAnswer, type SimView } from "@rc/sim-core";

/** In the order of the way: from the maker to the one who waits. */
export const CHAIN_ROLES = ["makes", "stores", "sells", "uses", "waits"] as const;
export type ChainRole = (typeof CHAIN_ROLES)[number];

const isFood = (content: ContentDb, good: number): boolean => content.goods[good]?.category === "food";

/** Whether a kind of building makes the good: from the ground, from another good, or on a plot. */
export const makesGood = (kind: BuildingKindDef, good: number): boolean =>
  kind.producer?.recipes.some((recipe) => recipe.output.good === good) === true || kind.plot?.crops.some((crop) => crop.good === good) === true;
export const usesGood = (kind: BuildingKindDef, good: number): boolean => kind.producer?.recipes.some((recipe) => recipe.inputs.some((input) => input.good === good)) === true;
const takes = (list: readonly string[] | undefined, content: ContentDb, good: number): boolean => list?.includes(content.goods[good]?.category ?? "") === true;
export const storesGood = (kind: BuildingKindDef, content: ContentDb, good: number): boolean => takes(kind.storage?.accepts, content, good);
export const sellsGood = (kind: BuildingKindDef, content: ContentDb, good: number): boolean => takes(kind.vendor?.sells, content, good);
/** Whether houses use the good at any step of housing. */
export const housesUse = (content: ContentDb, good: number): boolean => isFood(content, good) || content.housing.tiers.some((tier) => tier.goods.includes(good));

/**
 * What a house has to do with a good: it uses it, it waits for it, or neither. It waits when its
 * own step or the next one needs the good and the larder has none. `highest` is the last step this
 * mission lets houses reach: beyond it nothing is waited for.
 */
export function homeRole(house: HouseAnswer, content: ContentDb, good: number, highest: number): "uses" | "waits" | null {
  if (house.residents === 0) return null;
  const food = isFood(content, good);
  if (house.larder.some((held) => held.good === good)) return "uses";
  if (food) return house.larder.some((held) => isFood(content, held.good)) ? null : "waits";
  const lacks = (lines: HouseAnswer["nextNeeds"]): boolean => lines?.some((line) => line.need === "need.good" && line.good === good && !line.met) === true;
  return lacks(house.needs) || (house.tier < highest && lacks(house.nextNeeds)) ? "waits" : null;
}

export const highestTier = (content: ContentDb, mission: Pick<MissionSpec, "maxHousingTier"> | null): number =>
  Math.min(mission?.maxHousingTier ?? Number.POSITIVE_INFINITY, content.housing.tiers.length - 1);

/** The part the building in a slot has in the way of the good; null for none. */
export function chainRole(view: SimView, content: ContentDb, good: number, slot: number, highest: number): ChainRole | null {
  const { buildings } = view;
  const kind = content.buildings[buildings.kind[slot] ?? -1];
  if (buildings.alive[slot] !== 1 || kind === undefined || buildings.ruin[slot] === RUIN_RUBBLE) return null;
  if (kind.role === "house") {
    const house = view.house(slot);
    return house === null ? null : homeRole(house, content, good, highest);
  }
  if (makesGood(kind, good)) return "makes";
  if (usesGood(kind, good)) {
    const now = buildings.producer(slot);
    return now?.idle === "noInput" && now.waitsFor === good ? "waits" : "uses";
  }
  return storesGood(kind, content, good) ? "stores" : sellsGood(kind, content, good) ? "sells" : null;
}
