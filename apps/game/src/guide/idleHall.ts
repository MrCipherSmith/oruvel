// The tax hall that stands and gathers nothing: because nobody counts the houses, or for want of
// hands. One answer for the guide, the Herald and the purse's page.
//
// The first is by far the more frequent: hall and reckoner get their smallest crews together, ahead
// of the steward's order (the core's tax hands), so a hall without a reckoner stands empty. It used to be
// told as "no hands", with the advice to raise Administration; that brought no ring, and afterwards the hall
// took the hands of the workshops, which would have earned some (D_mission_2_way_out).

import type { ContentDb, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

export interface IdleHall {
  readonly slot: number;
  readonly building: TextKey;
}

/** The slots of a kind that can work: whole, by a road, not switched off by the steward. */
const ready = ({ buildings }: SimView, wanted: (kind: number) => boolean): number => {
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE && wanted(buildings.kind[slot] ?? -1) && buildings.hasRoadAccess(slot) && buildings.switchedOff(slot) === null) return slot;
  }
  return -1;
};

/** The building that counts the houses, by its name, while a hall stands and none of its kind does; else null. */
export function reckonerMissing(view: SimView, content: ContentDb): IdleHall | null {
  if (content.town === null) return null;
  const { taxHall, taxService } = content.town;
  const { buildings } = view;
  let hall = -1;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || buildings.ruin[slot] === RUIN_RUBBLE) continue;
    if (content.buildings[buildings.kind[slot] ?? -1]?.service === taxService) return null;
    if (hall < 0 && buildings.kind[slot] === taxHall) hall = slot;
  }
  return hall < 0 ? null : { slot: hall, building: content.buildings.find((kind) => kind.service === taxService)?.nameKey ?? "" };
}

/**
 * Null while no hall stands, while it works, and while something else than hands is wrong: no reckoner, no road, switched
 * off. What is left: harvest and food take every hand there is, and only more people help.
 */
export function hallWithoutHands(view: SimView, content: ContentDb): IdleHall | null {
  const { town } = content;
  // With people out of work the next sharing out of hands mends it by itself.
  if (town === null || view.treasury()?.hall !== "idle" || view.labour().unemployed > 0) return null;
  const { buildings } = view;
  const slot = ready(view, (kind) => kind === town.taxHall);
  if (slot < 0 || ready(view, (kind) => content.buildings[kind]?.service === town.taxService) < 0) return null;
  return buildings.efficiency(slot) >= content.labour.minEfficiencyPercent ? null : { slot, building: content.buildings[town.taxHall]?.nameKey ?? "" };
}
