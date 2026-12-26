// The saplings guests from a far land have planted (D_far_guests): each stands at the front of the building it was
// planted beside, towards the left of whoever looks out of it: seen from the road, and clear of the
// donkey in a granary's yard. For the picture only: what it does to its place is the core's (systems/mission/trees.ts).
//
// The tree is a PLACEHOLDER made here of three simple bodies, until it is drawn after docs/design/far-guests.md.
// A frame without any costs nothing.

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { SimView } from "@rc/sim-core";

import { buildSoup } from "../spike/primitives.js";
import { headingOf } from "./facing.js";
import { footprintTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh } from "./instanceSet.js";
import { slotHex } from "./look.js";
import { yardPlace, type YardPlace } from "./packYard.js";

/** From the corner of the footprint into it, in tiles: clear of the road before a building and of the plants of a bed. */
const FROM_CORNER = 0.17;

export class SaplingLayer {
  private readonly set: InstanceSet;
  private readonly spot: YardPlace = { x: 0, y: 0, faceX: 0, faceY: 1 };

  constructor(scene: Scene, material: Material, private readonly field: GroundField, private readonly view: SimView) {
    const soup = buildSoup([
      { shape: "box", center: [0, 0.2, 0], size: [0.045, 0.4, 0.045], color: slotHex("wood_warm") },
      { shape: "box", center: [0, 0.47, 0], size: [0.26, 0.22, 0.26], topScale: 0.7, color: slotHex("palm_green") },
      { shape: "box", center: [0.01, 0.64, -0.01], size: [0.18, 0.16, 0.18], topScale: 0.4, color: slotHex("reed_green") },
    ], true);
    this.set = new InstanceSet("sapling", createSourceMesh(scene, "sapling", soup, material), soup.triangles);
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
      yardPlace({ right: (FROM_CORNER - across / 2) * (across > 1 ? 0.5 : 1), front: deep / 2 - FROM_CORNER, lift: 0, look: 0 }, x, y, w, h, turns, spot);
      set.add(building, 0, spot.x, footprintTop(field, x, y, w, h), field.height - spot.y, 0);
    }
    set.flush();
  }
}
