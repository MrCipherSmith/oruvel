// The saplings guests from a far land have planted (D_far_guests): each stands at the front of the building it was
// planted beside, towards the left of whoever looks out of it: seen from the road, and clear of the
// donkey in a granary's yard. For the picture only: what it does to its place is the core's (systems/mission/trees.ts).
//
// The tree itself is `figure/giftTree.ts`. Its front, with the givers' disc of bark, looks out over that corner.
// A frame without any costs nothing.

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { headingOf } from "./facing.js";
import { giftTree } from "./figure/giftTree.js";
import { footprintTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh } from "./instanceSet.js";
import { yardPlace, type YardPlace } from "./packYard.js";

/**
 * Where the foot of a sapling lies: `corner`, from both sides of the footprint's corner into it, and `lift`, how high the
 * ground is there in the building's model; in tiles. The stones round it have to lie on that ground to be seen.
 */
interface Spot { readonly corner: number; readonly lift: number }
const SPOTS: Readonly<Record<string, Spot>> = {
  // On the platform of the bins, before the first of them and to its left.
  granary: { corner: 0.2, lift: 0.16 },
  // On the corner of the brick edge, beside the flowers.
  garden_bed: { corner: 0.16, lift: 0.135 },
};
/** On the bare ground of the lot, as before a row of palms. */
const OPEN_SPOT: Spot = { corner: 0.17, lift: 0 };

export class SaplingLayer {
  private readonly set: InstanceSet;
  private readonly spot: YardPlace = { x: 0, y: 0, faceX: 0, faceY: 1 };

  constructor(scene: Scene, material: Material, private readonly field: GroundField, private readonly view: SimView, private readonly content: ContentDb) {
    const tree = giftTree();
    this.set = new InstanceSet("sapling", createSourceMesh(scene, "sapling", tree, material), tree.triangles);
  }

  get count(): number {
    return this.set.count;
  }

  refresh(): void {
    const { buildings, grid, mission } = this.view;
    const { set, field, spot } = this;
    set.clear();
    for (const { building } of mission.saplings()) {
      const slot = buildings.slotOf(building);
      if (slot < 0) continue;
      const [x, y, w, h] = [buildings.x[slot] ?? 0, buildings.y[slot] ?? 0, buildings.w[slot] ?? 1, buildings.h[slot] ?? 1];
      const turns = headingOf(grid, buildings, slot);
      const [across, deep] = turns % 2 === 0 ? [w, h] : [h, w];
      const { corner, lift } = SPOTS[this.content.buildings[buildings.kind[slot] ?? -1]?.id ?? ""] ?? OPEN_SPOT;
      yardPlace({ right: corner - across / 2, front: deep / 2 - corner, lift, look: 0 }, x, y, w, h, turns, spot);
      set.add(building, 0, spot.x, footprintTop(field, x, y, w, h) + lift, field.height - spot.y, turns);
    }
    set.flush();
  }
}
