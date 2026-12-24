// Buildings: one source mesh per description mesh, every placed copy a thin instance, so the
// draw-call count equals the number of source meshes that have instances (REN-M4, REN-X1).
//
// A source mesh is built from the description's grey-box part list, or, where a built kit
// model is given for its index, from that model's vertex data (already in scene-local space
// and merged into one primitive by `kitGlb.ts`). Either way it is one mesh on the shared
// palette-lit material, so the draw-call count does not change.

import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";

import type { KitModel } from "./kitGlb.js";
import { buildSoup } from "./primitives.js";
import type { BuildingInstances, BuildingMeshDescription } from "./sceneDescription.js";
import { ThinInstancer } from "./thinInstancer.js";

export interface Buildings {
  readonly instancers: readonly ThinInstancer[];
  readonly sourceMeshes: number;
  readonly instances: number;
  readonly trianglesPerMesh: readonly number[];
  /**
   * Places one more copy at run time: writes into the owned buffer and uploads it. Returns
   * true when the buffer had to grow (the only case that calls `thinInstanceSetBuffer`).
   */
  add(meshIndex: number, gx: number, gy: number, height: number, turns: number): boolean;
  count(): number;
}

/** Writes a quarter-turn rotation plus translation into a 16-float slot. */
export function writeTurnedMatrix(out: Float32Array, slot: number, x: number, y: number, z: number, turns: number): void {
  // Row-vector layout as Babylon stores it: v' = v * M, translation in elements 12..14.
  const quarter = ((turns % 4) + 4) % 4;
  const c = quarter === 0 ? 1 : quarter === 2 ? -1 : 0;
  const s = quarter === 1 ? 1 : quarter === 3 ? -1 : 0;
  const o = slot * 16;
  out[o] = c;
  out[o + 1] = 0;
  out[o + 2] = -s;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = 1;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = s;
  out[o + 9] = 0;
  out[o + 10] = c;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

export function createBuildings(
  scene: Scene,
  meshes: readonly BuildingMeshDescription[],
  instances: BuildingInstances,
  material: Material,
  kitModels: ReadonlyMap<number, KitModel> = new Map(),
): Buildings {
  const perMesh = meshes.map(() => 0);
  for (let i = 0; i < instances.count; i++) {
    const index = instances.mesh[i] ?? 0;
    perMesh[index] = (perMesh[index] ?? 0) + 1;
  }
  const trianglesPerMesh: number[] = [];
  const instancers = meshes.map((description, index) => {
    const kit = kitModels.get(index);
    // Babylon's front faces are wound the other way round from the soup's default order.
    const source = kit ?? buildSoup(description.parts, true);
    trianglesPerMesh.push(source.triangles);
    const mesh = new Mesh(kit ? `kit-${kit.name}` : description.name, scene);
    const data = new VertexData();
    data.positions = source.positions;
    data.normals = source.normals;
    data.colors = source.colors;
    data.indices = source.indices;
    data.applyToMesh(mesh);
    mesh.hasVertexAlpha = false;
    mesh.material = material;
    mesh.isPickable = false;
    // Pre-sized with headroom so that the first placements in a session do not grow the buffer.
    let capacity = 64;
    while (capacity < (perMesh[index] ?? 0)) {
      capacity *= 2;
    }
    return new ThinInstancer(mesh, capacity);
  });

  for (let i = 0; i < instances.count; i++) {
    const index = instances.mesh[i] ?? 0;
    const instancer = instancers[index];
    const description = meshes[index];
    if (!instancer || !description) {
      continue;
    }
    const half = description.footprint / 2;
    instancer.ensureCapacity(instancer.count + 1);
    writeTurnedMatrix(
      instancer.matrices,
      instancer.count,
      (instances.gx[i] ?? 0) + half,
      instances.height[i] ?? 0,
      (instances.gy[i] ?? 0) + half,
      instances.turns[i] ?? 0,
    );
    instancer.count++;
  }
  let sourceMeshes = 0;
  for (const instancer of instancers) {
    instancer.commit();
    // A structural change happened: refresh the bounds once (REN-M6).
    instancer.refreshBounds();
    if (instancer.count > 0) {
      sourceMeshes++;
    } else {
      instancer.mesh.setEnabled(false);
    }
  }
  let total = instances.count;
  return {
    instancers,
    sourceMeshes,
    instances: instances.count,
    trianglesPerMesh,
    add(meshIndex: number, gx: number, gy: number, height: number, turns: number): boolean {
      const instancer = instancers[meshIndex];
      const description = meshes[meshIndex];
      if (!instancer || !description) {
        return false;
      }
      const half = description.footprint / 2;
      const grew = instancer.ensureCapacity(instancer.count + 1);
      writeTurnedMatrix(instancer.matrices, instancer.count, gx + half, height, gy + half, turns);
      instancer.count++;
      instancer.mesh.setEnabled(true);
      instancer.commit();
      instancer.refreshBounds();
      total++;
      return grew;
    },
    count: () => total,
  };
}
