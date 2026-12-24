// A thin-instanced source mesh whose instances can be added and removed by slot (REN-M4,
// REN-M5). It builds on the spike's `ThinInstancer` (project-owned, pre-sized buffers that
// grow by doubling) and adds what a live city needs: swap-remove, an owner per slot so that
// the mirror of whoever was moved can be corrected, and one upload per batch of changes.

import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { writeTurnedMatrix } from "../spike/buildings.js";
import { ThinInstancer } from "../spike/thinInstancer.js";

export interface SourceGeometry {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
  readonly triangles: number;
}

/** One mesh on a shared material, from geometry already in the view's frame. */
export function createSourceMesh(scene: Scene, name: string, source: SourceGeometry, material: Material): Mesh {
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = source.positions;
  data.normals = source.normals;
  data.colors = source.colors;
  data.indices = source.indices;
  data.applyToMesh(mesh);
  mesh.hasVertexAlpha = false;
  mesh.material = material;
  mesh.isPickable = false;
  return mesh;
}

export class InstanceSet {
  readonly name: string;
  readonly instancer: ThinInstancer;
  readonly triangles: number;
  /** Who owns the instance in a slot (a building id, a tile index), and which of its parts. */
  owner: Int32Array;
  part: Int32Array;
  private dirty = false;

  constructor(name: string, mesh: Mesh, triangles: number, capacity = 32) {
    this.name = name;
    this.triangles = triangles;
    this.instancer = new ThinInstancer(mesh, capacity);
    this.owner = new Int32Array(this.instancer.capacity);
    this.part = new Int32Array(this.instancer.capacity);
    mesh.setEnabled(false);
  }

  get count(): number {
    return this.instancer.count;
  }

  /** Adds an instance turned by quarter turns (north towards east) and returns its slot. */
  add(owner: number, part: number, x: number, y: number, z: number, turns: number): number {
    const instancer = this.instancer;
    const slot = instancer.count;
    if (instancer.ensureCapacity(slot + 1)) {
      const owners = new Int32Array(instancer.capacity);
      owners.set(this.owner);
      this.owner = owners;
      const parts = new Int32Array(instancer.capacity);
      parts.set(this.part);
      this.part = parts;
    }
    writeTurnedMatrix(instancer.matrices, slot, x, y, z, turns);
    this.owner[slot] = owner;
    this.part[slot] = part;
    instancer.count = slot + 1;
    this.dirty = true;
    return slot;
  }

  /**
   * Removes the instance in a slot by moving the last one into its place. Returns true when
   * another instance now lives in `slot`: the caller reads `owner[slot]` and `part[slot]` and
   * corrects that owner's record.
   */
  removeAt(slot: number): boolean {
    const instancer = this.instancer;
    const last = instancer.count - 1;
    if (slot < 0 || slot > last) {
      return false;
    }
    const moved = slot !== last;
    if (moved) {
      instancer.matrices.copyWithin(slot * 16, last * 16, last * 16 + 16);
      this.owner[slot] = this.owner[last] ?? 0;
      this.part[slot] = this.part[last] ?? 0;
    }
    instancer.count = last;
    this.dirty = true;
    return moved;
  }

  clear(): void {
    if (this.instancer.count > 0) {
      this.instancer.count = 0;
      this.dirty = true;
    }
  }

  /** Uploads pending changes: once per batch of events, never per frame without a change. */
  flush(): void {
    if (!this.dirty) {
      return;
    }
    this.dirty = false;
    const instancer = this.instancer;
    // A mesh with zero thin instances would be drawn once as an ordinary mesh: switch it off.
    instancer.mesh.setEnabled(instancer.count > 0);
    if (instancer.count > 0) {
      instancer.commit();
      // A structural change happened: refresh the bounds once (REN-M6).
      instancer.refreshBounds();
    }
  }
}
