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
 * In which order those who stand at their work are drawn while there is room. Like the townspeople
 * they are for the picture only and stop at `townspeopleUntil`; a stall without its vendor looks
 * shut, so the wardens give way first.
 */
export const POSTS_IN_ORDER = ["vendor", "warden"] as const;

/** How many of those who stand at their work are drawn, when `others` people are drawn already and nobody of the picture is added beyond `until`. */
export function postsSeen(standing: number, others: number, until: number): number {
  return Math.max(0, Math.min(standing, until - others));
}

/**
 * How many people are drawn for one walker. `most` is how many its kind has at most, `amount` what
 * the walker carries: for a family on the road that is how many they are. A company that carries nothing,
 * guests from a far land, is never fewer than it is.
 */
export function figuresOfWalker(most: number, amount: number): number {
  return amount > 0 ? Math.min(most, amount) : most;
}
