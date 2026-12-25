// The care for a town in words (mission 2; D_m2_risks): why no mender comes to a building and no
// healer to a house, what the health of the town lacks most, and what the people are unhappy
// about. The panels, the signs, the Herald's cards and the town's sheet read the same answers, so
// that no two of them name another cause. No rule lives here: the numbers are the core's
// (`SimView.care`, `SimView.city`) and the round of a post is judged as the watch's is (watchFacts.ts).

import type { ContentDb, TextKey } from "@rc/content";
import type { CareKind, SimView } from "@rc/sim-core";
import type { TextParams } from "@rc/ui";

import { watchCauseLine, watchOver } from "./watchFacts";

export interface CareLine {
  readonly key: TextKey;
  readonly params?: TextParams;
  /** Id of the building the line is about, or absent for one about the whole town. */
  readonly building?: number;
}

/** The words that say why nobody comes, by the kind of care. */
const CAUSE_WORDS: Readonly<Record<CareKind, TextKey>> = { fire: "ui.watch.cause", wear: "ui.mender.cause", health: "ui.healer.cause" };

/** The service of a kind of care, or -1 in a town without it. */
export function careService(content: ContentDb, care: CareKind): number {
  return care === "fire" ? content.risk.fireService : care === "wear" ? (content.townRisk?.wear.service ?? -1) : (content.town?.healService ?? -1);
}

/** Why nobody takes care of the building in a slot, as one cause with its numbers. */
export function careCause(view: SimView, content: ContentDb, slot: number, care: CareKind): CareLine {
  return watchCauseLine(watchOver(view, content, slot, careService(content, care)), CAUSE_WORDS[care]);
}

/** Months until worn walls may fall in, 0 when they may now. */
export function monthsToFall(view: SimView, content: ContentDb, slot: number): number {
  const { buildings } = view;
  const rise = content.townRisk?.wear.risePerMonth[buildings.kind[slot] ?? -1] ?? 0;
  const left = content.risk.eventAt - (buildings.wear[slot] ?? 0);
  return left <= 0 || rise <= 0 ? 0 : Math.ceil(left / rise);
}

export type HealthPart = "healer" | "water" | "food" | "room";
export const HEALTH_PARTS: readonly HealthPart[] = ["healer", "water", "food", "room"];
/** Points each part can bring at most. */
export const partPoints = (content: ContentDb, part: HealthPart): number => {
  const rules = content.townRisk?.health;
  if (rules === undefined) return 0;
  return part === "healer" ? rules.healerPoints : part === "water" ? rules.waterPoints : part === "food" ? rules.foodPoints : rules.roomPoints;
};

/** What would raise the health of the town most: the part that lacks the most points. Null when all are full. */
export function healthHelp(view: SimView, content: ContentDb): CareLine | null {
  const care = view.care();
  if (care === null) return null;
  const lacks = (part: HealthPart): number => partPoints(content, part) - care.health[part];
  const worst = HEALTH_PARTS.reduce((best, part) => (lacks(part) > lacks(best) ? part : best));
  if (lacks(worst) <= 0) return null;
  if (worst !== "healer") return { key: `ui.care.help.${worst}` };
  const id = care.cover.find((line) => line.care === "health")?.worst ?? -1;
  const slot = id < 0 ? -1 : view.buildings.slotOf(id);
  return slot < 0 ? { key: "ui.care.help.healer" } : { ...careCause(view, content, slot, "health"), building: id };
}

/** What weighs on the mood of the town most, as the advice against it. */
export function moodHelp(view: SimView, content: ContentDb): CareLine {
  const city = view.city();
  const parts: readonly (readonly [string, number])[] = [
    ["unpaid", -city.moodUnpaid], ["water", -city.moodWater], ["food", content.mood.fedBonus - city.moodFood],
    ["work", city.workforce > 0 ? content.mood.employedBonus - city.moodWork : 0], ["tax", -city.moodTax], ["wage", -city.moodWage],
    ["healer", content.mood.healedBonus - city.moodHealer],
  ];
  const [worst] = parts.reduce((best, part) => (part[1] > best[1] ? part : best));
  return { key: `ui.care.mood.${worst}` };
}
