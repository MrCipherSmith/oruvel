// The tax hall that stands by its road and does nothing for want of hands (evening builder D-8:
// 85 days passed before the player found the arrows by which its calling is served earlier).
// One answer for the guide, the Herald and the purse's page, so that all three lead to the page of hands.

import type { ContentDb, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";

export interface IdleHall {
  readonly slot: number;
  readonly building: TextKey;
  /** The calling that has to be raised in the order of hands. */
  readonly sector: TextKey;
}

/** Null while no hall stands, while it works, and while something else than hands is wrong: no road, switched off by the player. */
export function hallWithoutHands(view: SimView, content: ContentDb): IdleHall | null {
  const kind = content.town?.taxHall ?? -1;
  // With people out of work the next sharing out of hands mends it by itself.
  if (kind < 0 || view.treasury()?.hall !== "idle" || view.labour().unemployed > 0) return null;
  const { buildings } = view;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || buildings.kind[slot] !== kind || !buildings.hasRoadAccess(slot) || buildings.switchedOff(slot) !== null) continue;
    if (buildings.report(slot) === "report.fire.rubble" || buildings.efficiency(slot) >= content.labour.minEfficiencyPercent) continue;
    const def = content.buildings[kind];
    return { slot, building: def?.nameKey ?? "", sector: content.labour.sectors[def?.sector ?? -1]?.nameKey ?? "" };
  }
  return null;
}
