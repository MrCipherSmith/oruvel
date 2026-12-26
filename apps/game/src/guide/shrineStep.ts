// The guide's step to the first shrine (D_keepers_page; docs/planning/keepers.md, 5.4). A shrine costs hands and rings
// every month and brings nothing for a year, so the guide asks for one only in a town that can carry it: people
// enough, a purse of several times its price, a month that ended with rings over (`readyForShrine`). It names the
// Keeper whose good the town makes already: its offering then costs no further building.

import type { ContentDb, MissionSpec, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

import { readyForShrine } from "../loop/townKeepers";
import { keepersHere } from "../refbook/keeperFacts";

export interface ShrineStep {
  readonly done: boolean;
  readonly building: TextKey;
  readonly keeper: TextKey;
  readonly good: TextKey;
  readonly workers: number;
}

/** Null in a town without Keepers, and in one that has no shrine and should not think of one yet. */
export function shrineStep(view: SimView, content: ContentDb, mission: MissionSpec | null): ShrineStep | null {
  const here = keepersHere(view, content).filter(({ shrine }) => shrine !== undefined && (mission === null || mission.allowedBuildings.includes(content.buildings.indexOf(shrine))));
  if (here.length === 0) return null;
  const { buildings } = view;
  const makes = (good: number): boolean => {
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE ? content.buildings[buildings.kind[slot] ?? -1] : undefined;
      if (kind === undefined) continue;
      if (kind.plot !== null ? view.plot(slot)?.good === good : kind.producer?.recipes.some((recipe) => recipe.output.good === good) === true) return true;
    }
    return false;
  };
  const built = here.find(({ answer }) => answer.shrines > 0);
  const chosen = built ?? here.find(({ shrine, answer }) => readyForShrine(view, content, shrine) && makes(answer.offering.good));
  if (chosen?.shrine === undefined) return null;
  return {
    done: built !== undefined, building: chosen.shrine.nameKey, keeper: chosen.def.nameKey, good: content.goods[chosen.answer.offering.good]?.nameKey ?? "", workers: chosen.shrine.workers,
  };
}
