// The ring around a place a message points at: when the view jumps there, the player has to see
// which building was meant. A steady ring around the footprint and a second one that swells out
// of it, for some seconds. It runs on real time, so that it also moves in a pause.
//
// The ring is drawn over whatever stands there (like the outline of a clearing): the building
// would hide the half of it that lies behind. White with a dark edge, so that it reads on pale
// ground and on fields. Two meshes on the material `mark`; none while nothing is marked.

import { Constants } from "@babylonjs/core/Engines/constants.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ViewSignsDef } from "@rc/content";

import { footprintTop, type GroundField } from "./groundMath.js";
import { slotColor } from "./look.js";

const SIDES = 48;
/** Of the ring on the screen, in CSS pixels, and its least width in tiles. */
const WIDTH_PIXELS = 9;
const WIDTH_MIN = 0.1;
/** The dark edge on either side, as a share of the width. */
const EDGE = 0.2;
/** Tiles between the footprint's corners and the ring. */
const GAP = 0.12;
/** How far the second ring swells, as a share of the radius. */
const SWELL = 0.35;
const LIFT = 0.06;

export class PlaceMark {
  private readonly material: StandardMaterial;
  private readonly rings: readonly [Mesh, Mesh];
  private left = 0;
  private age = 0;
  /** The calm picture: the second ring stands half way out and does not pulse. */
  still = false;

  constructor(scene: Scene, private readonly field: GroundField, private readonly tuning: ViewSignsDef) {
    const material = new StandardMaterial("mark", scene);
    material.disableLighting = true;
    material.emissiveColor = Color3.White();
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    material.depthFunction = Constants.ALWAYS;
    this.material = material;
    this.rings = [this.ring(scene, "mark:ring"), this.ring(scene, "mark:pulse")];
  }

  get shown(): boolean {
    return this.left > 0;
  }

  private ring(scene: Scene, name: string): Mesh {
    const mesh = new Mesh(name, scene);
    mesh.material = this.material;
    mesh.isPickable = false;
    mesh.renderingGroupId = 1;
    mesh.setEnabled(false);
    return mesh;
  }

  /** Rings a footprint from now on for `markHundredths`; null takes the ring away. */
  show(place: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null, pixelsPerTile: number): void {
    this.left = place === null ? 0 : this.tuning.markHundredths / 100;
    this.age = 0;
    for (const ring of this.rings) ring.setEnabled(place !== null);
    if (place === null) return;
    const { x, y, w, h } = place;
    const radius = Math.hypot(w, h) / 2 + GAP;
    const data = ringData(radius, Math.max(WIDTH_MIN, WIDTH_PIXELS / Math.max(1, pixelsPerTile)));
    for (const ring of this.rings) {
      data.applyToMesh(ring);
      ring.hasVertexAlpha = false;
      ring.position.set(x + w / 2, footprintTop(this.field, x, y, w, h) + LIFT, this.field.height - y - h / 2);
    }
    this.update(0);
  }

  /** Every frame, with the seconds that have passed. */
  update(seconds: number): void {
    if (this.left <= 0) return;
    this.left -= seconds;
    this.age += seconds;
    if (this.left <= 0) {
      for (const ring of this.rings) ring.setEnabled(false);
      return;
    }
    const turn = (this.age * 100) / this.tuning.markPulseHundredths;
    const share = this.still ? 0.5 : turn - Math.floor(turn);
    const scale = 1 + SWELL * share;
    this.rings[1].scaling.set(scale, 1, scale);
    this.rings[1].visibility = 1 - share;
  }
}

function ringData(radius: number, width: number): VertexData {
  const positions: number[] = [];
  const colors: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const dark = slotColor("opening_dark");
  const bright = slotColor("accent_white");
  // Dark edge, white band, dark edge: three bands with their own corners, so that the colours do not blend.
  const bands = [[0, EDGE, dark], [EDGE, 1 - EDGE, bright], [1 - EDGE, 1, dark]] as const;
  for (const [from, to, color] of bands) {
    const first = positions.length / 3;
    for (let i = 0; i < SIDES; i++) {
      const angle = (i / SIDES) * Math.PI * 2;
      for (const share of [from, to]) {
        const r = radius + width * share;
        positions.push(Math.cos(angle) * r, 0, Math.sin(angle) * r);
        normals.push(0, 1, 0);
        colors.push(color[0], color[1], color[2], 1);
      }
      const a = first + i * 2;
      const b = first + ((i + 1) % SIDES) * 2;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.colors = colors;
  data.indices = indices;
  return data;
}
