// Why no load goes between a store and a stall or a plot, in words: the one cause the core
// names (`supplyBlock`, `cartBlock`), what helps against it, and the place where the player
// can do something about it. The Herald's cards, the sign over a stall and the panels all
// read this file, so that they name one cause and lead to one place
// (D_round_3_first_player). No rule lives here.

import type { ContentDb, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { TextParams } from "@rc/ui";

import { fullStoreAdvice } from "../guide/plenty";

/** The causes of both answers without their prefix: "report.supply.apart" and "report.cart.apart" are "apart". */
export type HaulFault = "noStore" | "storeNoRoad" | "storeNoWorkers" | "storeFull" | "far" | "flooded" | "apart";

export interface HaulWords {
  readonly fault: HaulFault;
  /** The cause as a sentence of the building's panel. */
  readonly cause: { readonly key: TextKey; readonly params?: TextParams };
  /** What helps; null where the caller knows better (a stall when no store holds food). */
  readonly help: { readonly key: TextKey; readonly params?: TextParams } | null;
  /**
   * Where to act: the first tile that is missing from the road (`building` is -1), the
   * building that stands in the street between two roads, the store
   * at fault, or the building itself when the remedy stands beside it.
   */
  readonly place: { readonly x: number; readonly y: number; readonly building: number };
}

const HELP: Readonly<Record<HaulFault, TextKey | null>> = {
  noStore: null,
  storeNoRoad: "herald.harvestStuck.advice.noRoad",
  storeNoWorkers: "herald.harvestStuck.advice.idle",
  storeFull: "herald.harvestStuck.advice.full",
  far: "herald.haul.advice.far",
  flooded: "herald.roadFlooded.advice",
  apart: "herald.haul.advice.apart",
};

/** The words for the stall or the plot in a slot; null when nothing keeps its loads from going. */
export function haulWords(view: SimView, content: ContentDb, slot: number, side: "supply" | "cart"): HaulWords | null {
  const { buildings } = view;
  const block = side === "supply" ? buildings.supplyBlock(slot) : buildings.cartBlock(slot);
  if (block === null) return null;
  const fault = block.reason.slice(block.reason.lastIndexOf(".") + 1) as HaulFault;
  const store = block.store < 0 ? -1 : buildings.slotOf(block.store);
  const placeOf = (at: number): HaulWords["place"] => ({
    x: (buildings.x[at] ?? 0) + Math.floor(((buildings.w[at] ?? 1) - 1) / 2),
    y: (buildings.y[at] ?? 0) + Math.floor(((buildings.h[at] ?? 1) - 1) / 2),
    building: buildings.idAt(at),
  });
  const cause = {
    key: block.reason,
    ...(block.steps === undefined ? {} : { params: { steps: { key: "book.n.tiles", count: block.steps }, limit: { key: "book.n.tiles", count: block.limit ?? 0 } } }),
  };
  if (fault === "apart") {
    const gap = store < 0 ? null : buildings.roadGap(slot, store);
    const inTheWay = gap === null || gap.building < 0 ? -1 : buildings.slotOf(gap.building);
    if (inTheWay >= 0) {
      const nameKey = content.buildings[buildings.kind[inTheWay] ?? -1]?.nameKey ?? "";
      return { fault, cause, help: { key: "herald.haul.advice.apart.building", params: { building: { key: nameKey } } }, place: placeOf(inTheWay) };
    }
    return gap === null
      ? { fault, cause, help: { key: "herald.haul.advice.apart.noWay" }, place: placeOf(slot) }
      : { fault, cause, help: { key: HELP.apart ?? "", params: { tiles: { key: "guide.span.tiles", count: gap.tiles } } }, place: { x: gap.x, y: gap.y, building: -1 } };
  }
  const help = HELP[fault];
  // A town with far more grain than it can eat needs no new granary.
  const helps = help === null ? null : fault === "storeFull" && side === "cart" ? fullStoreAdvice(view, content, help) : { key: help };
  // A new store is to stand by the plot or the stall it serves; a store that is at fault is itself the place.
  const atStore = store >= 0 && fault !== "far" && fault !== "flooded";
  return { fault, cause, help: helps, place: placeOf(atStore ? store : slot) };
}

/**
 * Whether a building is the one that stands in the street between a stall or a plot and its
 * store: the building to which the cards about them lead (`haulWords`). It is asked of those
 * whose loads do not go, so a building beside a street that harms nobody is left in peace.
 */
export function cutsStreet(view: SimView, content: ContentDb, slot: number): boolean {
  const { buildings } = view;
  const id = buildings.idAt(slot);
  for (let other = 0; other < buildings.slots; other++) {
    if (other === slot || buildings.alive[other] !== 1) continue;
    const kind = content.buildings[buildings.kind[other] ?? -1];
    if (kind === undefined || (kind.vendor === null && kind.plot === null)) continue;
    const words = haulWords(view, content, other, kind.vendor === null ? "cart" : "supply");
    if (words?.fault === "apart" && words.place.building === id && words.help?.key === "herald.haul.advice.apart.building") return true;
  }
  return false;
}
