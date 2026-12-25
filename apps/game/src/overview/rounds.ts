// The last walks of a service building (D_layers_and_routes; PRD FR-WALK-04): the ways its
// people went, for lines on the ground, and which homes those walks came by, for a plate over
// each. Nothing is recorded here and nothing is guessed: the walks are the core's own
// (`buildings.traces`, a part of the town and of its save), and so is the answer which homes
// they came within reach of (`buildings.roundHouses`).
//
// A home is marked in one of two ways: the walks came by, or they could have and did not (the
// crossings drew another way). A home the round cannot reach at all gets no mark: it stands
// outside the ground that is washed turquoise while the building is selected.

import { slotAt, slotIndex, type SlotName } from "@rc/asset-kit";
import type { ContentDb, OverviewDef } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { LayerStep } from "@rc/ui";

import type { PicturePlate } from "./layers";

export interface RoundPicture {
  /** The walks, newest first, each as the tiles walked, out and home. */
  readonly walks: readonly (readonly number[])[];
  /** One plate for every home in reach of the round; none before the first walk. */
  readonly plates: readonly PicturePlate[];
  readonly passed: number;
  readonly missed: number;
}

const hexOf = (name: SlotName): string => slotAt(slotIndex(name)).hex.toLowerCase();

/** The two marks, as the panel explains them. */
export function roundSteps(tuning: OverviewDef): { readonly passed: LayerStep; readonly missed: LayerStep } {
  return {
    passed: { labelKey: "ui.round.passed", colour: hexOf("reed_green"), on: "building", share: tuning.plateLow / 100, bars: 0 },
    missed: { labelKey: "ui.round.missed", colour: hexOf("accent_saffron"), on: "building", share: tuning.plateMid / 100, bars: 1 },
  };
}

/** The colours of the lines, newest first: lighter with every newer walk. */
export const WALK_COLOURS: readonly string[] = (["accent_white", "gold_leaf", "terracotta"] as const).map(hexOf);

/** The walks of the building in a slot, or null for one that sends nobody on a round. */
export function roundPicture(view: SimView, content: ContentDb, tuning: OverviewDef, slot: number): RoundPicture | null {
  const { buildings } = view;
  if (slot < 0 || content.buildings[buildings.kind[slot] ?? -1]?.patrol == null) return null;
  const walks = buildings.traces(slot).filter((walk) => walk.length > 1).reverse();
  if (walks.length === 0) return { walks, plates: [], passed: 0, missed: 0 };
  const steps = roundSteps(tuning);
  let passed = 0;
  let missed = 0;
  const plates: PicturePlate[] = [];
  for (const house of buildings.roundHouses(slot)) {
    const came = house.passed > 0;
    if (!came && !house.inReach) continue;
    if (came) passed += 1;
    else missed += 1;
    const at = buildings.slotOf(house.building);
    const step = came ? steps.passed : steps.missed;
    plates.push({
      building: house.building, x: buildings.x[at] ?? 0, y: buildings.y[at] ?? 0, w: buildings.w[at] ?? 1, h: buildings.h[at] ?? 1,
      colour: step.colour, share: step.share, bars: step.bars ?? 0, step: came ? 1 : 2,
    });
  }
  return { walks, plates, passed, missed };
}
