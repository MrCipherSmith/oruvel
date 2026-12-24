// The fire sign (FR-RISK-01, FR-RISK-02): an exclamation mark over a building whose fire risk
// passed the warning value, read at every zoom step. A small mesh on the shared palette
// material. The layer is a mirror of the view: which building is marked is the simulation's
// word. (A building that burns is drawn by `troubleLayer.ts` and needs no sign.)
//
// The simulation reports a mark that appears, but not one that a warden's visit takes away,
// so the gameView also re-reads this layer at every turn of the day.

import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { SimView } from "@rc/sim-core";

import type { MeshPart } from "../spike/sceneDescription.js";
import { buildSoup } from "../spike/primitives.js";
import { footprintTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh } from "./instanceSet.js";
import { slotHex } from "./look.js";

/** Tiles between the roof and the sign above it. */
const SIGN_GAP = 0.35;

/** An exclamation mark in the colour of health and safety, on a white foot so that it stands out from roofs. */
function signParts(): MeshPart[] {
  const red = slotHex("accent_madder");
  const white = slotHex("accent_white");
  return [
    { shape: "box", center: [0, 0.09, 0], size: [0.2, 0.18, 0.2], color: red },
    { shape: "box", center: [0, 0.23, 0], size: [0.12, 0.06, 0.12], color: white },
    { shape: "box", center: [0, 0.55, 0], size: [0.16, 0.58, 0.16], color: red, topScale: 1.7 },
    { shape: "box", center: [0, 0.87, 0], size: [0.28, 0.05, 0.28], color: white },
  ];
}

export class FireMarks {
  private readonly signs: InstanceSet;

  constructor(
    scene: Scene, material: Material, private readonly field: GroundField, private readonly view: SimView,
    private readonly heightOf: (id: number) => number,
  ) {
    const soup = buildSoup(signParts(), true);
    this.signs = new InstanceSet("risk-sign", createSourceMesh(scene, "fire:risk-sign", soup, material), soup.triangles);
  }

  get marked(): number {
    return this.signs.count;
  }

  /** Re-reads every building. Cheap: two columns per building, on fire events and once a day. */
  refresh(): void {
    const { buildings } = this.view;
    const { field } = this;
    this.signs.clear();
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || (buildings.burnDays[slot] ?? 0) > 0 || !buildings.fireMarked(slot)) continue;
      const id = buildings.idAt(slot);
      const x = buildings.x[slot] ?? 0;
      const y = buildings.y[slot] ?? 0;
      const w = buildings.w[slot] ?? 1;
      const h = buildings.h[slot] ?? 1;
      this.signs.add(id, 0, x + w / 2, footprintTop(field, x, y, w, h) + this.heightOf(id) + SIGN_GAP, field.height - y - h / 2, 0);
    }
    this.signs.flush();
  }
}
