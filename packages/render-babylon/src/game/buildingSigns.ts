// The signs over buildings: nobody works here, no road leads here, a stall here has nothing to sell, fire may break out here
// (a warning before the fire; a building that burns has no sign, its fire is drawn on it)
// (docs/style-guide.md, "Signs over buildings"; decision D_signs_speak).
//
// A sign is a word of the game to the player and no thing of the town, and is drawn so that
// it cannot be taken for one: a flat plate in the look of the interface's panels, always
// upright to the screen, of a size in PIXELS, still, with a pointer whose tip stands on the
// roof it speaks of. Its picture is the one of the interface's labels and of the reference
// book (`loadSignPictures`: one source for all).
//
// Signs lie over the whole scene (a rendering group of their own with a depth of its own),
// so that no neighbour's wall hides one; among themselves the nearer building's is in front.
//
// The layer is a mirror of the view. What stands where is worked out in `refresh` (events
// that name a building, and once a day); a frame only turns and sizes the plates again when
// the camera has turned or zoomed.

import { loadSignPictures, SIGN_FORMS, SIGN_PICTURES, type ContentDb, type SignForm, type SignKind, type SignPicture, type SignPictureKind, type ViewSignsDef } from "@rc/content";
import type { SlotName } from "@rc/asset-kit";
import type { SimView } from "@rc/sim-core";

import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { BuildingLayer } from "./buildingLayer.js";
import { CAMERA_TILT_DEG, ZOOM_STEPS_PIXELS_PER_UNIT, type PointerRay } from "./camera.js";
import { headingOf } from "./facing.js";
import { footprintTop, type GroundField } from "./groundMath.js";
import { InstanceSet, createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import { slotColor } from "./look.js";
import type { Projector } from "./peopleLayer.js";
import { planSigns, type PlannedSign } from "./signPlan.js";

const DEG = Math.PI / 180;
/** Over the ring of a message and the outline of a clearing, which have group 1. */
const RENDERING_GROUP = 2;
/** Tiles towards the eye between two shapes of one sign, and between two signs of equal depth. */
const SHAPE_STEP = 0.002;
const SIGN_STEP = 0.03;
/** Tiles by which the sign that is pointed at stands before the others. */
const LIT_STEP = 60;
/** Pixels between two signs of one building. */
const BESIDE_GAP = 2;

/** Stands in the place of a building's id for the sign over a caravan: no building has it. */
const OVER_VISITORS = -2;
/** Tiles above the ground at which that sign's pointer ends: clear of a person's head with a jar on it. */
const VISITORS_HEIGHT = 1.35;

interface Standing extends Omit<PlannedSign, "kind"> {
  readonly kind: SignPictureKind;
  /** The point of the roof, in world units. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A sign as it is on the screen now, in client pixels. */
export interface SignOnScreen {
  /** Below 0 for the sign over a caravan. */
  readonly building: number;
  readonly kind: SignPictureKind;
  readonly full: boolean;
  /** The tip of its pointer. */
  readonly x: number;
  readonly y: number;
  /** The upper edge of its plate, and the side of its face. */
  readonly top: number;
  readonly size: number;
}

/** The side of a full sign's face at a scale of the view, between the values of the zoom steps. */
export function signPixels(sizes: readonly number[], pixelsPerTile: number): number {
  const steps = ZOOM_STEPS_PIXELS_PER_UNIT;
  let i = 0;
  while (i < steps.length - 2 && pixelsPerTile > (steps[i + 1] ?? 0)) i += 1;
  const from = steps[i] ?? 1;
  const to = steps[i + 1] ?? from + 1;
  const share = Math.min(1, Math.max(0, (pixelsPerTile - from) / (to - from)));
  const at = (step: number): number => sizes[Math.min(step, sizes.length - 1)] ?? 0;
  return at(i) + (at(i + 1) - at(i)) * share;
}

function geometryOf(picture: SignPicture): SourceGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  picture.shapes.forEach((shape, layer) => {
    const first = positions.length / 3;
    const [r, g, b] = slotColor(shape.slot as SlotName);
    for (let i = 0; i < shape.points.length; i += 2) {
      positions.push(shape.points[i] ?? 0, shape.points[i + 1] ?? 0, layer);
      normals.push(0, 0, 1);
      colors.push(r, g, b, 1);
    }
    for (const corner of shape.triangles) indices.push(first + corner);
  });
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors), indices: new Uint32Array(indices), triangles: indices.length / 3 };
}

export class BuildingSigns {
  private readonly sets = {} as Record<SignPictureKind, Record<SignForm, InstanceSet>>;
  private readonly pointer: number;
  private readonly border: number;
  private signs: Standing[] = [];
  /** The building whose signs are shown in full and in front: the one that is pointed at. */
  private litBuilding = -1;
  private pixelsPerTile = 0;
  private headingDeg = Number.NaN;
  private stale = true;

  constructor(
    scene: Scene, private readonly content: ContentDb, private readonly field: GroundField, private readonly view: SimView,
    private readonly tuning: ViewSignsDef, private readonly buildings: Pick<BuildingLayer, "roofOf" | "heightOf">,
  ) {
    const material = new StandardMaterial("sign", scene);
    material.disableLighting = true;
    material.emissiveColor = Color3.White();
    material.specularColor = Color3.Black();
    material.backFaceCulling = false;
    const { pictures, pointer, border } = loadSignPictures();
    this.pointer = pointer;
    this.border = border;
    for (const kind of SIGN_PICTURES) {
      const forms = {} as Record<SignForm, InstanceSet>;
      for (const form of SIGN_FORMS) {
        const source = geometryOf(pictures[kind][form]);
        const mesh = createSourceMesh(scene, `sign:${kind}:${form}`, source, material);
        mesh.renderingGroupId = RENDERING_GROUP;
        // The plates change their size with the view: they are not measured again each time.
        mesh.alwaysSelectAsActiveMesh = true;
        forms[form] = new InstanceSet(`${kind}:${form}`, mesh, source.triangles, 8);
      }
      this.sets[kind] = forms;
    }
  }

  /** How many buildings carry a sign of a kind. */
  count(kind: SignPictureKind): number {
    return this.signs.reduce((sum, sign) => sum + (sign.kind === kind ? 1 : 0), 0);
  }

  /** How many signs are drawn in full now. */
  get full(): number {
    return SIGN_PICTURES.reduce((sum, kind) => sum + this.sets[kind].full.count, 0);
  }

  /** Re-reads every building. */
  refresh(): void {
    const { buildings, grid } = this.view;
    this.signs = [...this.overVisitors(), ...planSigns(this.view, this.content, this.tuning).flatMap((sign): Standing[] => {
      const roof = this.buildings.roofOf(sign.building);
      if (roof === null) return [];
      const x = buildings.x[sign.slot] ?? 0;
      const y = buildings.y[sign.slot] ?? 0;
      const w = buildings.w[sign.slot] ?? 1;
      const h = buildings.h[sign.slot] ?? 1;
      const turns = headingOf(grid, buildings, sign.slot);
      const c = turns === 0 ? 1 : turns === 2 ? -1 : 0;
      const s = turns === 1 ? 1 : turns === 3 ? -1 : 0;
      return [{
        ...sign,
        // As the building's own model is turned (`writeTurnedMatrix`).
        x: x + w / 2 + roof.x * c + roof.z * s, y: footprintTop(this.field, x, y, w, h) + roof.y, z: this.field.height - y - h / 2 - roof.x * s + roof.z * c,
      }];
    })];
    this.stale = true;
  }

  /** The sign over the caravan, or the guests from a far land, at the granary (D_visiting_caravan, D_far_guests); never both are there. It stands still there, so its tile is all that is asked. */
  private overVisitors(): Standing[] {
    const caravan = this.view.mission.visitors();
    const visit = caravan ?? this.view.mission.guests();
    if (visit?.stage !== "standing") return [];
    const { walkers } = this.view;
    const tile = walkers.fromTile[walkers.slotOf(visit.walker)] ?? -1;
    if (tile < 0) return [];
    const { width, height } = this.field;
    const x = tile % width;
    const y = (tile - x) / width;
    return [{ building: OVER_VISITORS, slot: -1, kind: caravan === null ? "guests" : "caravan", full: true, index: 0, of: 1, x: x + 0.5, y: footprintTop(this.field, x, y, 1, 1) + VISITORS_HEIGHT, z: height - y - 0.5 }];
  }

  /** Shows the signs of one building in full and before all others, or of none (-1). */
  light(building: number): void {
    if (building === this.litBuilding) return;
    this.litBuilding = building;
    this.stale = true;
  }

  private sizeOf(sign: Standing): number {
    const full = signPixels(this.tuning.signPixels, this.pixelsPerTile);
    return sign.full || sign.building === this.litBuilding ? full : (full * this.tuning.signSmallPercent) / 100;
  }

  /** How far a sign stands to the right of its roof's point, in pixels: two of one building stand side by side. */
  private beside(sign: Standing, size: number): number {
    return (sign.index - (sign.of - 1) / 2) * (size * (1 + 2 * this.border) + BESIDE_GAP);
  }

  /** Every frame: turns and sizes the plates when the camera did, or when they changed. Else nothing is written. */
  update(pixelsPerTile: number, headingDeg: number): void {
    if (!this.stale && pixelsPerTile === this.pixelsPerTile && headingDeg === this.headingDeg) return;
    this.stale = false;
    this.pixelsPerTile = pixelsPerTile;
    this.headingDeg = headingDeg;
    const alpha = headingDeg * DEG;
    const beta = CAMERA_TILT_DEG * DEG;
    // The screen's axes in the world, as in `GameCamera.pointerRay`.
    const right = [-Math.sin(alpha), 0, Math.cos(alpha)] as const;
    const up = [-Math.cos(alpha) * Math.cos(beta), Math.sin(beta), -Math.sin(alpha) * Math.cos(beta)] as const;
    const eye = [Math.cos(alpha) * Math.sin(beta), Math.cos(beta), Math.sin(alpha) * Math.sin(beta)] as const;
    for (const kind of SIGN_PICTURES) for (const form of SIGN_FORMS) this.sets[kind][form].clear();
    this.signs.forEach((sign, order) => {
      const lit = sign.building === this.litBuilding;
      const set = this.sets[sign.kind][sign.full || lit ? "full" : "small"];
      const pixels = this.sizeOf(sign);
      const size = pixels / pixelsPerTile;
      const aside = this.beside(sign, pixels) / pixelsPerTile;
      const nearer = (order % 8) * SIGN_STEP + (lit ? LIT_STEP : 0);
      const slot = set.add(sign.building, 0, 0, 0, 0, 0);
      const out = set.instancer.matrices;
      for (let axis = 0; axis < 3; axis++) {
        const r = right[axis] ?? 0;
        const u = up[axis] ?? 0;
        const e = eye[axis] ?? 0;
        out[slot * 16 + axis] = r * size;
        out[slot * 16 + 4 + axis] = u * size;
        out[slot * 16 + 8 + axis] = e * SHAPE_STEP;
        out[slot * 16 + 12 + axis] = (axis === 0 ? sign.x : axis === 1 ? sign.y : sign.z) + r * aside + e * nearer;
      }
    });
    for (const kind of SIGN_PICTURES) for (const form of SIGN_FORMS) this.sets[kind][form].flush();
  }

  /** Every sign as it is on the screen now. */
  onScreen(project: Projector): SignOnScreen[] {
    if (this.pixelsPerTile === 0) return [];
    const at: [number, number] = [0, 0];
    return this.signs.map((sign) => {
      const size = this.sizeOf(sign);
      project(sign.x, sign.y, sign.z, at);
      return { building: sign.building, kind: sign.kind, full: sign.full || sign.building === this.litBuilding, x: at[0] + this.beside(sign, size), y: at[1], top: at[1] - size * (1 + this.pointer + this.border), size };
    });
  }

  /** The sign under a point of the screen, `reach` pixels around each still counted to it: the one whose middle is nearest. */
  at(clientX: number, clientY: number, reach: number, project: Projector, overVisitors = false): SignOnScreen | null {
    let best: SignOnScreen | null = null;
    let bestAway = Number.POSITIVE_INFINITY;
    for (const sign of this.onScreen(project)) {
      if (overVisitors !== (sign.building === OVER_VISITORS)) continue;
      const half = sign.size * (0.5 + this.border);
      if (Math.abs(clientX - sign.x) > half + reach || clientY < sign.top - reach || clientY > sign.y + reach) continue;
      const away = Math.hypot(clientX - sign.x, clientY - (sign.top + sign.y) / 2);
      if (away >= bestAway) continue;
      best = sign;
      bestAway = away;
    }
    return best;
  }

  /** The kinds of sign a building carries. */
  of(building: number): SignKind[] {
    return this.signs.filter((sign) => sign.building === building).flatMap((sign) => (sign.kind === "caravan" || sign.kind === "guests" ? [] : [sign.kind]));
  }

  /**
   * The building whose body a ray of the pointer meets first, or -1. The tile under the
   * pointer is not enough here: over the top of a watch post lies the ground behind it. A
   * body is the box over the footprint, as high as the model.
   */
  bodyAt(ray: PointerRay): number {
    const { buildings } = this.view;
    let best = -1;
    let nearest = Number.POSITIVE_INFINITY;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1) continue;
      const id = buildings.idAt(slot);
      const x = buildings.x[slot] ?? 0;
      const y = buildings.y[slot] ?? 0;
      const w = buildings.w[slot] ?? 1;
      const h = buildings.h[slot] ?? 1;
      const ground = footprintTop(this.field, x, y, w, h);
      const met = meetsBox(ray, x, ground, this.field.height - y - h, x + w, ground + this.buildings.heightOf(id), this.field.height - y);
      if (met >= nearest) continue;
      nearest = met;
      best = id;
    }
    return best;
  }
}

/** What the game asks and tells the signs, in client pixels. */
export interface SignPort {
  /** The sign under a point, `reach` pixels around each still counted to it, or null. */
  at(clientX: number, clientY: number, reach: number): SignOnScreen | null;
  /** Whether the sign over a caravan is under a point; `at` never answers with it. */
  visitorsAt(clientX: number, clientY: number, reach: number): boolean;
  /** The building whose body is under a point, or -1; the ground behind its roof counts to it. */
  bodyAt(clientX: number, clientY: number): number;
  /** The kinds of sign a building carries. */
  of(building: number): readonly SignKind[];
  /** Every sign as it is on the screen now, the one over a caravan with them. */
  all(): readonly SignOnScreen[];
  /** Shows the signs of one building in full and before all others, or of none (-1). */
  light(building: number): void;
}

export function signPort(signs: BuildingSigns, startProjecting: () => void, project: Projector, rayAt: (clientX: number, clientY: number) => PointerRay): SignPort {
  return {
    at(clientX, clientY, reach) {
      startProjecting();
      return signs.at(clientX, clientY, reach, project);
    },
    visitorsAt(clientX, clientY, reach) {
      startProjecting();
      return signs.at(clientX, clientY, reach, project, true) !== null;
    },
    bodyAt: (clientX, clientY) => signs.bodyAt(rayAt(clientX, clientY)),
    of: (building) => signs.of(building),
    all() {
      startProjecting();
      return signs.onScreen(project);
    },
    light: (building) => signs.light(building),
  };
}

/** How far along a ray it enters a box; infinite when it passes by. */
export function meetsBox(ray: PointerRay, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
  let from = 0;
  let to = Number.POSITIVE_INFINITY;
  for (const [origin, direction, low, high] of [[ray.ox, ray.dx, x0, x1], [ray.oy, ray.dy, y0, y1], [ray.oz, ray.dz, z0, z1]] as const) {
    if (Math.abs(direction) < 1e-12) {
      if (origin < low || origin > high) return Number.POSITIVE_INFINITY;
      continue;
    }
    const a = (low - origin) / direction;
    const b = (high - origin) / direction;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
  }
  return from <= to ? from : Number.POSITIVE_INFINITY;
}
