// Terrain: one mesh per 32x32-tile chunk (REN-S1), vertex colours from the tile kind.

import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { parseColor } from "./primitives.js";
import type { TerrainDescription } from "./sceneDescription.js";

function tileShade(gx: number, gy: number): number {
  // A fixed, tiny per-tile brightness change so that large flats do not look like one sheet.
  let h = Math.imul(gx, 73856093) ^ Math.imul(gy, 19349663);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return 0.97 + (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 0.06;
}

export function createTerrainChunks(scene: Scene, terrain: TerrainDescription, material: Material): Mesh[] {
  const { size, chunkSize, heightStep, heights, kinds } = terrain;
  const side = size + 1;
  const heightAt = (gx: number, gy: number): number => {
    const x = Math.min(size, Math.max(0, gx));
    const y = Math.min(size, Math.max(0, gy));
    return (heights[y * side + x] ?? 0) * heightStep;
  };
  const palette = terrain.kindColors.map(parseColor);
  const chunks: Mesh[] = [];
  for (let cy = 0; cy < size; cy += chunkSize) {
    for (let cx = 0; cx < size; cx += chunkSize) {
      const tiles = chunkSize * chunkSize;
      const positions = new Float32Array(tiles * 12);
      const normals = new Float32Array(tiles * 12);
      const colors = new Float32Array(tiles * 16);
      const indices = new Uint32Array(tiles * 6);
      let tile = 0;
      for (let gy = cy; gy < cy + chunkSize; gy++) {
        for (let gx = cx; gx < cx + chunkSize; gx++) {
          const color = palette[kinds[gy * size + gx] ?? 0] ?? [1, 0, 1];
          const shade = tileShade(gx, gy);
          for (let corner = 0; corner < 4; corner++) {
            const x = gx + (corner & 1);
            const y = gy + (corner >> 1);
            const p = tile * 12 + corner * 3;
            positions[p] = x;
            positions[p + 1] = heightAt(x, y);
            positions[p + 2] = y;
            // Normal from the height field gradient (central differences).
            const nx = heightAt(x - 1, y) - heightAt(x + 1, y);
            const nz = heightAt(x, y - 1) - heightAt(x, y + 1);
            const length = Math.hypot(nx, 2, nz);
            normals[p] = nx / length;
            normals[p + 1] = 2 / length;
            normals[p + 2] = nz / length;
            const c = tile * 16 + corner * 4;
            colors[c] = color[0] * shade;
            colors[c + 1] = color[1] * shade;
            colors[c + 2] = color[2] * shade;
            colors[c + 3] = 1;
          }
          // Corners: 0 = south-west, 1 = south-east, 2 = north-west, 3 = north-east.
          const v = tile * 4;
          const i = tile * 6;
          indices[i] = v;
          indices[i + 1] = v + 1;
          indices[i + 2] = v + 3;
          indices[i + 3] = v;
          indices[i + 4] = v + 3;
          indices[i + 5] = v + 2;
          tile++;
        }
      }
      const mesh = new Mesh(`terrain-${cx / chunkSize}-${cy / chunkSize}`, scene);
      const data = new VertexData();
      data.positions = positions;
      data.normals = normals;
      data.colors = colors;
      data.indices = indices;
      data.applyToMesh(mesh);
      mesh.hasVertexAlpha = false;
      mesh.material = material;
      mesh.isPickable = false;
      mesh.freezeWorldMatrix();
      chunks.push(mesh);
    }
  }
  return chunks;
}
