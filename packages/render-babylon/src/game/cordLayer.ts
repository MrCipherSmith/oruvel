// The town's cord at the Steward's Hall (D_families_street): it hangs there from the end of the first year in which the
// town raised its own, and grows. How long it is, is the core's (`families().cord`); nothing here counts years. For the picture only.
//
// The shape is `figure/townCord.ts`. A town without the rule or without a hall costs nothing.

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

import { headingOf } from "./facing.js";
import { CORD_LENGTHS, townCord } from "./figure/townCord.js";
import { footprintTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh } from "./instanceSet.js";
import { yardPlace, type YardPlace } from "./packYard.js";

/** In the frame of the hall's model: near the front edge of the porch's roof, whose top is so high. The court before it is full of its palms and poles. */
const PORCH = { right: 0, front: 0.05, lift: 1.36, look: 0 } as const;

export class CordLayer {
  /** One mesh for each length; at most one of them has an instance. */
  private readonly lengths: readonly InstanceSet[];
  private readonly spot: YardPlace = { x: 0, y: 0, faceX: 0, faceY: 1 };

  constructor(scene: Scene, material: Material, private readonly field: GroundField, private readonly view: SimView, private readonly content: ContentDb) {
    this.lengths = Array.from({ length: CORD_LENGTHS }, (_, i) => {
      const cord = townCord(i + 1);
      const name = `town-cord-${String(i + 1)}`;
      return new InstanceSet(name, createSourceMesh(scene, name, cord, material), cord.triangles);
    });
  }

  /** The length that hangs there, 0 for none. */
  get shown(): number {
    return this.lengths.findIndex((set) => set.count > 0) + 1;
  }

  refresh(): void {
    const { buildings, grid } = this.view;
    for (const set of this.lengths) set.clear();
    const set = this.lengths[Math.min(CORD_LENGTHS, this.view.families()?.cord ?? 0) - 1];
    for (let slot = 0; set !== undefined && slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || buildings.ruin[slot] === RUIN_RUBBLE || this.content.buildings[buildings.kind[slot] ?? -1]?.role !== "hall") continue;
      const [x, y, w, h] = [buildings.x[slot] ?? 0, buildings.y[slot] ?? 0, buildings.w[slot] ?? 1, buildings.h[slot] ?? 1];
      const turns = headingOf(grid, buildings, slot);
      yardPlace(PORCH, x, y, w, h, turns, this.spot);
      set.add(buildings.idAt(slot), 0, this.spot.x, footprintTop(this.field, x, y, w, h) + PORCH.lift, this.field.height - this.spot.y, turns);
    }
    for (const one of this.lengths) one.flush();
  }
}
