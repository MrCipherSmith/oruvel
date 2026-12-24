// What a clearing would remove, shown on the things themselves (FR-ROAD-07): a translucent
// tint over each model and the outline of its footprint on the ground. The outline is drawn
// over everything, so it also shows where the model hides the ground.
//
// There is no mesh per building. The tint is one overlay mesh per model in use, made the
// first time it is needed, whose thin instances copy the matrices of the highlighted ones;
// the outline is two shared strips, one instance per footprint tile edge. All of it is
// written only when the things, the town or the zoom step change, never per frame.

import { Constants } from "@babylonjs/core/Engines/constants.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { ThinInstancer } from "../spike/thinInstancer.js";
import type { BuildingLayer } from "./buildingLayer.js";
import { footprintTop, tileTop, type GroundField } from "./groundMath.js";
import { createSourceMesh, type InstanceSet, type SourceGeometry } from "./instanceSet.js";
import type { GameLook, Rgb } from "./look.js";
import { clearedEdges, outlineWidth, writeEdgeMatrix } from "./outline.js";
import type { RoadLayer } from "./roadLayer.js";

/** One thing a clearing would remove: a building with its footprint, or one road tile. */
export interface DemolishThing {
  /** Building id, or -1 for a road tile. */
  readonly building: number;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const TINT_ALPHA = 0.62;
/** The light line inside the outline, as a share of the outline's width. */
const EDGE_SHARE = 1.5;
/** Above the ground by less than a road piece is thick; the outline ignores depth anyway. */
const LIFT = 0.02;

/** A strip of one tile's length along x and of width 1 towards +z, facing up. */
const STRIP: SourceGeometry = {
  positions: new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 0, 1, -0.5, 0, 1]),
  normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  colors: new Float32Array(16).fill(1),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  triangles: 2,
};

export class DemolishOverlay {
  /** Things that are drawn now. */
  shown = 0;
  private things: readonly DemolishThing[] = [];
  private readonly scene: Scene;
  private readonly field: GroundField;
  private readonly buildings: BuildingLayer;
  private readonly roads: RoadLayer;
  private readonly tint: StandardMaterial;
  private readonly tints = new Map<InstanceSet, ThinInstancer>();
  /** The light line first: the outline is drawn over its corners. */
  private readonly strips: readonly { readonly instancer: ThinInstancer; readonly share: number }[];
  /** Per tile: 0, or a number that all tiles of one outline share. */
  private readonly owner: Int32Array;
  private pixelsPerUnit = 36;

  constructor(scene: Scene, field: GroundField, look: GameLook, buildings: BuildingLayer, roads: RoadLayer) {
    this.scene = scene;
    this.field = field;
    this.buildings = buildings;
    this.roads = roads;
    this.owner = new Int32Array(field.width * field.height);
    const tint = new StandardMaterial("demolish-tint", scene);
    tint.diffuseColor = new Color3(...look.demolish);
    tint.emissiveColor = new Color3(...look.demolish).scaleInPlace(0.35);
    tint.specularColor = Color3.Black();
    tint.alpha = TINT_ALPHA;
    tint.maxSimultaneousLights = 2;
    // The overlay lies exactly on its model: a hair towards the camera.
    tint.zOffset = -1;
    this.tint = tint;
    this.strips = [
      { instancer: this.strip("demolish-edge", look.demolishEdge), share: EDGE_SHARE },
      { instancer: this.strip("demolish-outline", look.demolish), share: 1 },
    ];
  }

  /** Highlights these things and no others. */
  show(things: readonly DemolishThing[]): void {
    if (things.length === 0 && this.things.length === 0) return;
    this.things = things;
    this.write();
  }

  /** After the town changed: models and slots may be others, and a thing may be gone. */
  refresh(): void {
    if (this.things.length > 0) this.write();
  }

  /** Keeps the outline about as wide on the screen at every zoom step. */
  fitZoom(pixelsPerUnit: number): void {
    if (pixelsPerUnit === this.pixelsPerUnit) return;
    this.pixelsPerUnit = pixelsPerUnit;
    if (this.things.length > 0) this.write();
  }

  private stands(thing: DemolishThing): boolean {
    return thing.building < 0 ? this.roads.has(thing.x, thing.y) : this.buildings.sizeOf(thing.building) !== null;
  }

  private readonly addTint = (set: InstanceSet, slot: number): void => {
    let instancer = this.tints.get(set);
    if (!instancer) {
      instancer = new ThinInstancer(this.tintMesh(set), 8);
      this.tints.set(set, instancer);
    }
    const at = instancer.count;
    instancer.ensureCapacity(at + 1);
    const from = set.instancer.matrices;
    for (let i = 0; i < 16; i++) instancer.matrices[at * 16 + i] = from[slot * 16 + i] ?? 0;
    instancer.count = at + 1;
  };

  private readonly addEdge = (x: number, y: number, side: number, thing: DemolishThing): void => {
    // The outline lies where the thing stands: a building is level also on stepped ground.
    const level = thing.building >= 0 && this.buildings.isLevel(thing.building);
    const top = (level ? footprintTop(this.field, thing.x, thing.y, thing.w, thing.h) : tileTop(this.field, x, y)) + LIFT;
    const width = outlineWidth(this.pixelsPerUnit);
    for (const { instancer, share } of this.strips) {
      const at = instancer.count;
      instancer.ensureCapacity(at + 1);
      writeEdgeMatrix(instancer.matrices, at, x + 0.5, top, this.field.height - y - 0.5, side, width * share);
      instancer.count = at + 1;
    }
  };

  private write(): void {
    for (const instancer of this.tints.values()) instancer.count = 0;
    for (const { instancer } of this.strips) instancer.count = 0;
    this.shown = 0;
    for (const thing of this.things) {
      if (!this.stands(thing)) continue;
      this.shown++;
      if (thing.building < 0) this.roads.visit(thing.x, thing.y, this.addTint);
      else this.buildings.visit(thing.building, this.addTint);
    }
    clearedEdges(this.things, (thing) => this.stands(thing), this.field.width, this.field.height, this.owner, this.addEdge);
    for (const instancer of this.tints.values()) commit(instancer);
    for (const { instancer } of this.strips) commit(instancer);
  }

  private tintMesh(set: InstanceSet): Mesh {
    const from = set.instancer.mesh;
    const data = (kind: string): Float32Array => new Float32Array(from.getVerticesData(kind) ?? []);
    const source: SourceGeometry = {
      positions: data("position"), normals: data("normal"), colors: data("color"),
      indices: new Uint32Array(from.getIndices() ?? []), triangles: set.triangles,
    };
    const mesh = createSourceMesh(this.scene, `demolish:${set.name}`, source, this.tint);
    // One flat colour, whatever the model's own are; only the light tells its sides apart.
    mesh.useVertexColors = false;
    return mesh;
  }

  private strip(name: string, color: Rgb): ThinInstancer {
    const material = new StandardMaterial(name, this.scene);
    material.disableLighting = true;
    material.emissiveColor = new Color3(...color);
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    material.depthFunction = Constants.ALWAYS;
    const mesh = createSourceMesh(this.scene, name, STRIP, material);
    // After everything else, water and tints included.
    mesh.renderingGroupId = 1;
    const instancer = new ThinInstancer(mesh, 64);
    mesh.setEnabled(false);
    return instancer;
  }
}

function commit(instancer: ThinInstancer): void {
  // A mesh with zero thin instances would be drawn once as an ordinary mesh: switch it off.
  instancer.mesh.setEnabled(instancer.count > 0);
  if (instancer.count === 0) return;
  instancer.commit();
  instancer.refreshBounds();
}
