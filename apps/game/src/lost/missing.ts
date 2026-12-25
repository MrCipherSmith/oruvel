// What a town in trouble lacks now, in the words of `town.missing.*`, and where: for the
// cards about famine and thirst and for the letters of the last stages (decision D_town_lost).
// It asks the core whether food and water reach the town (`view.trouble`), which is the very
// question the rule asks, and only then looks for the reason. It never advises what the
// ground cannot give: a well is named only where one could reach a lot.

import type { ContentDb, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimView, type TownWant } from "@rc/sim-core";
import type { TextParams } from "@rc/ui";

import { harvestMonthKey, span, storesFood, type WellCouldReach } from "../guide/townFacts";
import type { HeraldPlace } from "../herald/herald";
import { haulWords } from "../refbook/haulFacts";

export type MissingId = "stall" | "store" | "crop" | "food" | "reach" | "well" | "lots" | "mood";

/** The lines that answer a want of the whole town. */
export const WANT_LACKS: Readonly<Record<TownWant, readonly MissingId[]>> = { famine: ["stall", "store", "crop", "food", "reach"], thirst: ["well", "lots"] };

export interface Missing {
  readonly id: MissingId;
  readonly textKey: TextKey;
  readonly params?: TextParams;
  /** Where to look: the building at fault, or the house nearest to the middle of the houses. */
  readonly place?: HeraldPlace;
}

export interface MissingOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly wellCouldReach: WellCouldReach;
  /** How far a well's water goes, in tiles. */
  readonly wellReach: number;
}

export function whatIsMissing({ view, content, wellCouldReach, wellReach }: MissingOptions): Missing[] {
  const b = view.buildings;
  const lots: number[] = [];
  const stalls: number[] = [];
  let stall = -1;
  let store = -1;
  let food = 0;
  let crop = 0;
  for (let slot = 0; slot < b.slots; slot++) {
    if (b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE) continue;
    const kind = content.buildings[b.kind[slot] ?? -1];
    if (kind?.role === "house") lots.push(slot);
    if (kind?.role === "vendor") stalls.push(slot);
    if (kind?.role === "vendor" && stall < 0) stall = slot;
    if (kind !== undefined && storesFood(kind) && store < 0) store = slot;
    if (kind === undefined || (kind.role !== "vendor" && kind.role !== "storage" && kind.plot === null)) continue;
    for (let good = 0; good < content.goods.length; good++) {
      if (content.goods[good]?.category !== "food") continue;
      if (kind.plot === null) food += b.stock(slot, good);
      else crop += b.stock(slot, good);
    }
  }
  const placeOf = (slot: number): HeraldPlace => ({ x: b.x[slot] ?? 0, y: b.y[slot] ?? 0, building: b.idAt(slot) });
  /** The lot nearest to the middle of the given ones. */
  const middle = (slots: readonly number[]): HeraldPlace | undefined => {
    if (slots.length === 0) return undefined;
    const x = slots.reduce((sum, slot) => sum + (b.x[slot] ?? 0), 0) / slots.length;
    const y = slots.reduce((sum, slot) => sum + (b.y[slot] ?? 0), 0) / slots.length;
    const off = (slot: number): number => Math.hypot((b.x[slot] ?? 0) - x, (b.y[slot] ?? 0) - y);
    return placeOf(slots.reduce((best, slot) => (off(slot) < off(best) ? slot : best)));
  };
  const line = (id: MissingId, params?: TextParams, place?: HeraldPlace): Missing => ({
    id, textKey: `town.missing.${id}`, ...(params === undefined ? {} : { params }), ...(place === undefined ? {} : { place }),
  });
  const out: Missing[] = [];
  if (!view.trouble.hasFood()) {
    const month = harvestMonthKey(content);
    if (stall < 0) out.push(line("stall", undefined, middle(lots)));
    else if (food > 0 || month === null) {
      // Food lies in a store and a stall cannot fetch it: that cause, and where to mend it, says more than "it does not reach the homes".
      const cut = month === null ? null : stalls.map((slot) => haulWords(view, content, slot, "supply")).find((words) => words !== null && words.fault !== "noStore") ?? null;
      out.push(cut === null ? line("reach", undefined, placeOf(stall))
        : { id: "reach", textKey: cut.cause.key, ...(cut.cause.params === undefined ? {} : { params: cut.cause.params }), place: cut.place });
    }
    else if (store < 0 && crop > 0) out.push(line("crop", undefined, placeOf(stall)));
    else if (store < 0) out.push(line("store", undefined, placeOf(stall)));
    else out.push(line("food", { month: { key: month } }, placeOf(store)));
  }
  if (!view.trouble.hasWater() && lots.length > 0) {
    const near = lots.filter((slot) => wellCouldReach(b.x[slot] ?? 0, b.y[slot] ?? 0, b.w[slot] ?? 1, b.h[slot] ?? 1));
    out.push(near.length > 0 ? line("well", { reach: span("tiles", wellReach) }, middle(near)) : line("lots"));
  }
  const city = view.city();
  if (city.vacancy <= 0 && !out.some((missing) => missing.id === "lots")) out.push(line("lots"));
  if (out.length === 0 && city.mood < content.housing.migrationMinMood) out.push(line("mood"));
  return out;
}
