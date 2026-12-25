// Which buildings are at work, who stands there, and how many people one walker of the rules is
// (pure): asked by the drawing layers and by the count of figures (`figureCount.ts`).

import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

/** Whether a building does its work now: the simulation's own answer, the same one the panels show. */
export function worksNow(view: SimView, slot: number): boolean {
  return view.buildings.report(slot) === null && view.buildings.efficiency(slot) > 0;
}

/**
 * Nobody stands in a burning building or on its rubble, and no work is shown there. The rules let a
 * post or a stall work on until it falls; the picture does not put a person in the flames.
 */
export function isAblazeOrRubble(buildings: { readonly burnDays: ArrayLike<number>; readonly ruin: ArrayLike<number> }, slot: number): boolean {
  return (buildings.burnDays[slot] ?? 0) > 0 || buildings.ruin[slot] === RUIN_RUBBLE;
}

/** The walker kind of the person who stands at a building's work now, or null: a warden on a manned post, a vendor at a stall that has something to give. */
export function postOf(view: SimView, content: ContentDb, slot: number): "warden" | "vendor" | null {
  const { buildings } = view;
  if (buildings.alive[slot] !== 1) return null;
  const role = content.buildings[buildings.kind[slot] ?? -1]?.role;
  if ((role !== "service_post" && role !== "vendor") || isAblazeOrRubble(buildings, slot) || !worksNow(view, slot)) return null;
  if (role === "service_post") return "warden";
  return buildings.stockTotal(slot) > 0 ? "vendor" : null;
}

/**
 * How many people are drawn for one walker. `most` is how many its kind has at most, `amount` what
 * the walker carries: for a family on the road that is how many they are. `led` is how many of them
 * are animals (`beast` in figures.json): they go with their drover whatever is carried.
 */
export function figuresOfWalker(most: number, amount: number, led = 0): number {
  return Math.min(most, Math.max(1 + led, amount));
}
