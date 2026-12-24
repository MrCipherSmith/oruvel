// The mark of the valley's entry: the tile where families walk in. A tall waymark post with
// a banner (the kit model "props/waymark", built from kit parts) and a bright ring on the
// ground around the tile. It is a landmark of the map, not a hint: it stands for the whole
// game, whatever is built around it.
//
// It must read at every zoom step and heading. The post is 2 units tall; at the far steps
// that is too few pixels, so the post and the ring grow as the view moves away, enough to
// keep the post about `MIN_POST_PIXELS` tall on screen. The banner hangs on a crossbar, and
// the post is turned with the view so that the banner's face is never edge-on.
//
// Two meshes, two draw calls, nothing per tick: only `update` once a frame, which writes a
// scale and a turn when the view's scale or heading has changed.

import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { buildSoup } from "../spike/primitives.js";
import { tileTop, type GroundField } from "./groundMath.js";
import { createSourceMesh } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { slotColor, slotHex } from "./look.js";
import { LANDMARK_MODELS } from "./modelTable.js";

/** Height of the waymark model in units, cap included. */
const POST_HEIGHT = 2;
/** The least height of the post on screen, in CSS pixels: about four lines of interface text. */
const MIN_POST_PIXELS = 68;
/** The view looks down at an angle, so a standing unit covers fewer pixels than a lying one. */
const STANDING_SHARE = 0.8;
/** Past this the mark would cover the town around it at the far steps. */
const MAX_SCALE = 3;
/** The ring around the tile, in tiles, at scale 1: just outside the tile's corners' inscribed circle. */
const RING_INNER = 0.5;
const RING_OUTER = 0.62;
const RING_SIDES = 40;
/** Above the ground and above a road laid on the tile, so that neither hides the ring. */
const RING_LIFT = 0.07;
const DEG = Math.PI / 180;

function ringData(): VertexData {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < RING_SIDES; i++) {
    const angle = (i / RING_SIDES) * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    positions.push(c * RING_INNER, 0, s * RING_INNER, c * RING_OUTER, 0, s * RING_OUTER);
    normals.push(0, 1, 0, 0, 1, 0);
    const a = i * 2;
    const b = ((i + 1) % RING_SIDES) * 2;
    // Both windings, so that the ring shows whatever the handedness of the view.
    indices.push(a, a + 1, b + 1, a, b + 1, b, a, b + 1, a + 1, a, b, b + 1);
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  return data;
}

export class EntryMarker {
  private readonly post: Mesh;
  private readonly ring: Mesh;
  private lastScale = 0;
  private lastHeading = Number.NaN;
  /** True when the kit had no waymark model and a plain stand-in is drawn. */
  readonly standIn: boolean;

  constructor(scene: Scene, material: Material, kit: GameKit, field: GroundField, tile: { readonly x: number; readonly y: number }) {
    const model = kit.models.get(LANDMARK_MODELS.entry);
    this.standIn = model === undefined;
    const source =
      model ??
      buildSoup(
        [
          { shape: "box", center: [0, 0.08, 0], size: [0.5, 0.16, 0.5], color: slotHex("chalkstone_pale") },
          { shape: "box", center: [0, 1.05, 0], size: [0.09, 1.78, 0.09], color: slotHex("wood_dark") },
          { shape: "box", center: [0.25, 1.58, 0], size: [0.4, 0.5, 0.04], color: slotHex("accent_copper_green") },
        ],
        true,
      );
    this.post = createSourceMesh(scene, "entry:waymark", source, material);
    const x = tile.x + 0.5;
    const y = tileTop(field, tile.x, tile.y);
    const z = field.height - tile.y - 0.5;
    this.post.position.set(x, y, z);

    // The ring is not lit: it is a sign on the ground, as bright in the evening light as at noon.
    const sign = new StandardMaterial("entry-ring", scene);
    sign.disableLighting = true;
    sign.emissiveColor = new Color3(...slotColor("accent_white"));
    sign.backFaceCulling = false;
    this.ring = new Mesh("entry:ring", scene);
    ringData().applyToMesh(this.ring);
    this.ring.material = sign;
    this.ring.isPickable = false;
    this.ring.position.set(x, y + RING_LIFT, z);
  }

  /** Call once a frame with the view's scale (CSS pixels per unit) and heading (degrees). */
  update(pixelsPerUnit: number, headingDeg: number): void {
    const wanted = pixelsPerUnit <= 0 ? 1 : Math.min(MAX_SCALE, Math.max(1, MIN_POST_PIXELS / (POST_HEIGHT * STANDING_SHARE * pixelsPerUnit)));
    if (wanted !== this.lastScale) {
      this.lastScale = wanted;
      this.post.scaling.setAll(wanted);
      this.ring.scaling.set(wanted, 1, wanted);
    }
    if (headingDeg !== this.lastHeading) {
      this.lastHeading = headingDeg;
      // The banner's face (the model's x-y plane) is kept square to the view.
      this.post.rotation.y = -(headingDeg + 90) * DEG;
    }
  }
}
