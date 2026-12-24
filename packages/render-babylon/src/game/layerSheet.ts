// A layer of the map (D_desktop_controls): a wash over the tiles it speaks of, and over each
// building it speaks of a plate that hangs above the roof. What the layer means is the shell's
// business; this file is told a colour for each tile and a colour and a size for each plate.
//
// The size of a plate says the same as its colour (the greater, the worse), so that the layer
// is read without telling hues apart; a dark plate under each keeps it clear of a pale roof.
//
// Three meshes in all, thin instances of one square: they are written only when the layer or
// the town changes, never per frame, and are switched off while no layer is shown.

import { Material } from "@babylonjs/core/Materials/material.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { OverviewDef } from "@rc/content";

import { ThinInstancer } from "../spike/thinInstancer.js";
import { footprintTop, tileTop, type GroundField } from "./groundMath.js";
import { createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import { slotColor, type Rgb } from "./look.js";

export interface LayerPlate {
  /** The building the plate hangs over. */
  readonly building: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** "#rrggbb". */
  readonly colour: string;
  /** Share of the footprint's side, 0 to 1. */
  readonly share: number;
}

export interface LayerRequest {
  /** One entry per tile, row by row: 0 for nothing, else an index into `colours` plus one. */
  readonly tiles: ArrayLike<number>;
  /** "#rrggbb". */
  readonly colours: readonly string[];
  readonly plates: readonly LayerPlate[];
}

/** Tiles of dark around a plate. */
const RIM = 0.09;
/** The coloured square lies this far above its dark one. */
const RIM_LIFT = 0.02;

/** A square of one tile, facing up. */
const SQUARE: SourceGeometry = {
  positions: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]),
  normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  colors: new Float32Array(16).fill(1),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  triangles: 2,
};

export function hexRgb(hex: string): Rgb {
  const part = (from: number): number => Number.parseInt(hex.slice(from, from + 2), 16) / 255;
  return [part(1), part(3), part(5)];
}

export class LayerSheet {
  /** Tiles washed and plates hung now. */
  tiles = 0;
  plates = 0;
  private request: LayerRequest | null = null;
  private readonly wash: ThinInstancer;
  private readonly rim: ThinInstancer;
  private readonly plate: ThinInstancer;

  constructor(
    scene: Scene, private readonly field: GroundField, private readonly tuning: OverviewDef, private readonly heightOf: (building: number) => number,
  ) {
    const square = (name: string, alpha: number): ThinInstancer => {
      const material = new StandardMaterial(name, scene);
      material.disableLighting = true;
      material.emissiveColor = Color3.White();
      material.backFaceCulling = false;
      material.alpha = alpha;
      if (alpha < 1) {
        material.disableDepthWrite = true;
        // The wash lies on the ground itself: a hair towards the camera.
        material.zOffset = -1;
      }
      const mesh = createSourceMesh(scene, name, SQUARE, material);
      mesh.setEnabled(false);
      return new ThinInstancer(mesh, 64, [{ kind: "color", stride: 4 }]);
    };
    this.wash = square("layer-wash", tuning.washPercent / 100);
    this.rim = square("layer-rim", 1);
    this.plate = square("layer-plate", 1);
  }

  /** Shows a layer, or none. */
  show(request: LayerRequest | null): void {
    if (request === null && this.request === null) return;
    this.request = request;
    this.write();
  }

  private write(): void {
    const { field, tuning, request } = this;
    for (const instancer of [this.wash, this.rim, this.plate]) instancer.count = 0;
    if (request !== null) {
      const colours = request.colours.map(hexRgb);
      for (let y = 0; y < field.height; y++) {
        for (let x = 0; x < field.width; x++) {
          const colour = colours[(request.tiles[y * field.width + x] ?? 0) - 1];
          if (colour !== undefined) add(this.wash, x + 0.5, tileTop(field, x, y) + tuning.sheetLift / 100, field.height - y - 0.5, 1, 1, colour);
        }
      }
      const dark = slotColor("opening_dark");
      for (const { building, x, y, w, h, colour, share } of request.plates) {
        const top = footprintTop(field, x, y, w, h) + this.heightOf(building) + tuning.plateLift / 100;
        const z = field.height - y - h / 2;
        add(this.rim, x + w / 2, top, z, w * share + RIM, h * share + RIM, dark);
        add(this.plate, x + w / 2, top + RIM_LIFT, z, w * share, h * share, hexRgb(colour));
      }
    }
    this.tiles = this.wash.count;
    this.plates = this.plate.count;
    for (const instancer of [this.wash, this.rim, this.plate]) commit(instancer);
  }
}

function add(instancer: ThinInstancer, x: number, y: number, z: number, w: number, d: number, [r, g, b]: Rgb): void {
  const at = instancer.count;
  instancer.ensureCapacity(at + 1);
  instancer.matrices.set([w, 0, 0, 0, 0, 1, 0, 0, 0, 0, d, 0, x, y, z, 1], at * 16);
  instancer.extras[0]?.set([r, g, b, 1], at * 4);
  instancer.count = at + 1;
}

function commit(instancer: ThinInstancer): void {
  // A mesh with zero thin instances would be drawn once as an ordinary mesh: switch it off.
  const comes = !instancer.mesh.isEnabled(false) && instancer.count > 0;
  instancer.mesh.setEnabled(instancer.count > 0);
  if (instancer.count === 0) return;
  instancer.commit();
  // The engine compiled the material while there was no instance, and so without the colour of
  // one: it is told to look again.
  if (comes) instancer.mesh.material?.markAsDirty(Material.AttributesDirtyFlag);
  instancer.commitExtra(0);
  instancer.refreshBounds();
}
