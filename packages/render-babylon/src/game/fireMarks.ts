// Fire in the town, drawn in the simplest way that can be read at every zoom step
// (FR-RISK-01, FR-RISK-02): a sign over a building whose fire risk passed the warning value,
// and flames on one that burns. Both are small meshes on the shared palette material. The
// layer is a mirror of the view: which building burns or is marked is the simulation's word.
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

/** Seconds each of the two flame shapes is shown: a slow flicker, below three changes a second. */
const FLICKER_SECONDS = 0.4;
/** The flames stand this share of the building's height above its ground, so that they come out of the roof. */
const FLAME_BASE_SHARE = 0.55;
/** Tiles between the roof and the sign above it. */
const SIGN_GAP = 0.35;

const flame = (x: number, z: number, height: number, width: number, colour: string): MeshPart =>
  ({ shape: "box", center: [x, height / 2, z], size: [width, height, width], color: colour, topScale: 0.05 });

/** One tile of fire; `turn` mirrors it, which is the second shape of the flicker. */
function flameParts(turn: 1 | -1): MeshPart[] {
  const outer = slotHex("ember_glow");
  const inner = slotHex("accent_saffron");
  return [
    flame(0.05 * turn, 0, 1.25, 0.5, outer),
    flame(-0.27 * turn, 0.18, 0.8, 0.36, outer),
    flame(0.28 * turn, -0.2, 0.95, 0.36, outer),
    flame(-0.12 * turn, -0.24, 0.95, 0.26, inner),
    flame(0.2 * turn, 0.24, 0.75, 0.26, inner),
  ];
}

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
  private readonly flames: readonly [InstanceSet, InstanceSet];
  private readonly signs: InstanceSet;
  private shape = 0;
  private burningNow = 0;

  constructor(
    scene: Scene, material: Material, private readonly field: GroundField, private readonly view: SimView,
    private readonly heightOf: (id: number) => number,
  ) {
    const set = (name: string, parts: readonly MeshPart[]): InstanceSet => {
      const soup = buildSoup(parts, true);
      return new InstanceSet(name, createSourceMesh(scene, `fire:${name}`, soup, material), soup.triangles);
    };
    this.flames = [set("flames-a", flameParts(1)), set("flames-b", flameParts(-1))];
    this.signs = set("risk-sign", signParts());
  }

  get burning(): number {
    return this.burningNow;
  }

  get marked(): number {
    return this.signs.count;
  }

  /** Re-reads every building. Cheap: two columns per building, on fire events and once a day. */
  refresh(): void {
    const { buildings } = this.view;
    const { field } = this;
    this.signs.clear();
    for (const set of this.flames) set.clear();
    this.burningNow = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1) continue;
      const burns = (buildings.burnDays[slot] ?? 0) > 0;
      if (!burns && !buildings.fireMarked(slot)) continue;
      const id = buildings.idAt(slot);
      const x = buildings.x[slot] ?? 0;
      const y = buildings.y[slot] ?? 0;
      const w = buildings.w[slot] ?? 1;
      const h = buildings.h[slot] ?? 1;
      const ground = footprintTop(field, x, y, w, h);
      const roof = this.heightOf(id);
      if (burns) {
        this.burningNow += 1;
        const set = this.flames[this.shape === 0 ? 0 : 1];
        for (let ty = y; ty < y + h; ty++) {
          for (let tx = x; tx < x + w; tx++) set.add(id, set.count, tx + 0.5, ground + roof * FLAME_BASE_SHARE, field.height - ty - 0.5, (tx + ty) % 4);
        }
      } else {
        this.signs.add(id, 0, x + w / 2, ground + roof + SIGN_GAP, field.height - y - h / 2, 0);
      }
    }
    this.signs.flush();
    for (const set of this.flames) set.flush();
  }

  /** Every frame: changes the flames' shape now and then, only while something burns. */
  update(renderTime: number): void {
    if (this.burningNow === 0) return;
    const shape = Math.floor(renderTime / FLICKER_SECONDS) % 2;
    if (shape === this.shape) return;
    this.shape = shape;
    this.refresh();
  }
}
