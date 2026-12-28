// The guide's steps in a mission that lives through thin years (D_mission_5): a grove, planted early because it takes years
// to bear; food kept back in the granaries; silt, which must be given to the fields once a yard gathers it; and the
// drying floor. They come after fish and the second crop (worksSteps.ts), in the order in which waiting costs the most.
//
// A step is there only when the mission's own buildings have the rule it speaks of, so a later mission takes what it has.

import type { BuildingKindDef, ContentDb, MissionSpec, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { BuildCategoryId, CouncilPage, TextParams } from "@rc/ui";

import type { TownFacts } from "./townFacts";
import { wordsOf } from "./townSteps";

export interface ThriftStep {
  readonly id: "grove" | "reserve" | "silt" | "dry";
  readonly nameKey: TextKey;
  readonly done: boolean;
  readonly lineKey: TextKey;
  readonly lineParams?: TextParams;
  readonly category: BuildCategoryId;
  /** The page where the step is taken; without one it is taken in the dock's category. */
  readonly page?: CouncilPage;
}

export function thriftSteps(view: SimView, content: ContentDb, mission: MissionSpec | null, town: Pick<TownFacts, "standing">): ThriftStep[] {
  const { buildings, works } = view;
  const kindWith = (has: (kind: BuildingKindDef) => boolean): BuildingKindDef | undefined =>
    content.buildings.find((kind, index) => has(kind) && (mission === null || mission.allowedBuildings.includes(index)));
  const stands = (kind: BuildingKindDef): boolean => (town.standing.get(kind.id) ?? 0) > 0;
  const next = (kind: BuildingKindDef): Pick<ThriftStep, "lineKey" | "lineParams"> => {
    const { name, purpose } = wordsOf(content, kind.id);
    return { lineKey: "guide.step.next", lineParams: { building: { key: name }, purpose: { key: purpose } } };
  };
  const steps: ThriftStep[] = [];

  const grove = kindWith((kind) => kind.producer?.grove != null);
  if (grove !== undefined) {
    steps.push({ id: "grove", nameKey: "guide.thrift.grove.name", done: stands(grove), lineKey: "guide.thrift.grove", lineParams: { building: { key: grove.nameKey } }, category: "water_food" });
  }

  const reserves = works.reserves();
  if (reserves !== null) steps.push({ id: "reserve", nameKey: "guide.thrift.reserve.name", done: reserves.units > 0, lineKey: "guide.thrift.reserve", category: "stores_trade" });

  const yard = kindWith((kind) => kind.producer?.gathers != null);
  // `fieldsFirst` is null where fields take no silt: there it is for bricks, and worksSteps.ts speaks of it.
  if (yard !== undefined && works.fieldsFirst !== null) {
    let asked = works.fieldsFirst;
    for (let slot = 0; slot < buildings.slots && !asked; slot++) {
      if (buildings.alive[slot] !== 1) continue;
      const field = works.spread(slot);
      asked = field !== null && field.ownWord && field.on;
    }
    steps.push({
      id: "silt", nameKey: "guide.thrift.silt.name", done: stands(yard) && asked, category: "materials_workshops",
      ...(stands(yard) ? { lineKey: "guide.thrift.silt", page: "stores" as const } : next(yard)),
    });
  }

  const floor = kindWith((kind) => kind.producer?.leaves != null);
  if (floor !== undefined) steps.push({ id: "dry", nameKey: "guide.thrift.dry.name", done: stands(floor), category: "water_food", ...next(floor) });
  return steps;
}
