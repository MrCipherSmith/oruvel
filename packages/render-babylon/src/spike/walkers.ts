// Walkers: one low-poly skinned figure, its clips baked into a vertex-animation texture (VAT),
// drawn as thin instances with a per-instance clip, frame offset and tint (REN-M7, REN-X1).
//
// The figure is the description's procedural stand-in until the CC0 rig of M0-16 exists. It is
// a real skinned mesh (one skeleton, one bone index per vertex), so the bake and playback path
// is the one the final figure will use.

import { BakedVertexAnimationManager } from "@babylonjs/core/BakedVertexAnimation/bakedVertexAnimationManager.js";
import { VertexAnimationBaker } from "@babylonjs/core/BakedVertexAnimation/vertexAnimationBaker.js";
import { Bone } from "@babylonjs/core/Bones/bone.js";
import { Skeleton } from "@babylonjs/core/Bones/skeleton.js";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import { Matrix } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";

import { evaluateClipFrame } from "./figurePose.js";
import type { WalkerStation } from "./kitShowcase.js";
import { buildSoup, parseColor } from "./primitives.js";
import type { FigureDescription, MeshPart, WalkerInstances } from "./sceneDescription.js";
import { ThinInstancer } from "./thinInstancer.js";
import { TintMaskPlugin } from "./tintMaskPlugin.js";

/** The exact attribute name the engine's VAT shader reads for thin instances. */
const VAT_SETTINGS_KIND = "bakedVertexAnimationSettingsInstanced";
const EXTRA_VAT = 0;
const EXTRA_COLOR = 1;

export interface Walkers {
  readonly technique: "vat";
  readonly instancer: ThinInstancer;
  readonly triangles: number;
  readonly bakeMs: number;
  readonly vatTextureSize: { readonly width: number; readonly height: number };
  /** Moves every walker to its place at render time `t` and sets the animation time. */
  update(t: number): void;
}

export interface BakedClip {
  readonly firstRow: number;
  readonly lastRow: number;
  readonly framesPerSecond: number;
}

function createFigureMesh(scene: Scene, figure: FigureDescription): { mesh: Mesh; skeleton: Skeleton; triangles: number } {
  const parts: MeshPart[] = figure.parts.map((part) => ({
    shape: "box",
    center: part.center,
    size: part.size,
    color: part.color === "tint" ? "#ffffff" : part.color,
  }));
  const soup = buildSoup(parts, true);
  const vertexCount = soup.positions.length / 3;
  const boneIndices = new Float32Array(vertexCount * 4);
  const boneWeights = new Float32Array(vertexCount * 4);
  for (let v = 0; v < vertexCount; v++) {
    const part = figure.parts[soup.partOfVertex[v] ?? 0];
    boneIndices[v * 4] = part?.bone ?? 0;
    boneWeights[v * 4] = 1;
    // Tint mask for `TintMaskPlugin`: only the "tint" parts (clothing) take the walker's colour.
    soup.colors[v * 4 + 3] = part?.color === "tint" ? 1 : 0;
  }
  const mesh = new Mesh("walker-figure", scene);
  const data = new VertexData();
  data.positions = soup.positions;
  data.normals = soup.normals;
  data.colors = soup.colors;
  data.indices = soup.indices;
  data.matricesIndices = boneIndices;
  data.matricesWeights = boneWeights;
  data.applyToMesh(mesh);
  mesh.hasVertexAlpha = false;
  mesh.isPickable = false;

  const skeleton = new Skeleton(figure.name, figure.name, scene);
  const bones: Bone[] = [];
  figure.bones.forEach((description) => {
    const parent = description.parent >= 0 ? (bones[description.parent] ?? null) : null;
    const parentPivot = description.parent >= 0 ? (figure.bones[description.parent]?.pivot ?? [0, 0, 0]) : [0, 0, 0];
    const local = Matrix.Translation(
      description.pivot[0] - (parentPivot[0] ?? 0),
      description.pivot[1] - (parentPivot[1] ?? 0),
      description.pivot[2] - (parentPivot[2] ?? 0),
    );
    bones.push(new Bone(description.name, skeleton, parent, local));
  });
  mesh.skeleton = skeleton;
  mesh.numBoneInfluencers = 1;
  return { mesh, skeleton, triangles: soup.triangles };
}

/**
 * Bakes every clip into one Float32Array: one row per frame, (bones + 1) matrices per row, the
 * layout `VertexAnimationBaker.textureFromBakedVertexData` expects. Each clip gets frames + 1
 * rows; the last row repeats the first pose, because the engine's VAT shader skips a clip's
 * first row after the first loop.
 */
function bakeClips(figure: FigureDescription, mesh: Mesh, skeleton: Skeleton): { data: Float32Array; clips: BakedClip[] } {
  const boneCount = skeleton.bones.length;
  const floatsPerRow = (boneCount + 1) * 16;
  const rows = figure.clips.reduce((sum, clip) => sum + clip.frames + 1, 0);
  const data = new Float32Array(rows * floatsPerRow);
  const channels = new Float32Array(boneCount * 4);
  const clips: BakedClip[] = [];
  let row = 0;
  for (const clip of figure.clips) {
    const firstRow = row;
    for (let frame = 0; frame <= clip.frames; frame++) {
      evaluateClipFrame(figure, clip, frame % clip.frames, channels);
      skeleton.bones.forEach((bone, index) => {
        const description = figure.bones[index];
        if (!description) {
          return;
        }
        const parentPivot = description.parent >= 0 ? (figure.bones[description.parent]?.pivot ?? [0, 0, 0]) : [0, 0, 0];
        // Rotation order x, then y, then z, around the bone's own pivot; then the offset from
        // the parent's pivot. Row-vector convention: the leftmost factor is applied first.
        const local = Matrix.RotationX(channels[index * 4] ?? 0)
          .multiply(Matrix.RotationY(channels[index * 4 + 1] ?? 0))
          .multiply(Matrix.RotationZ(channels[index * 4 + 2] ?? 0));
        local.setTranslationFromFloats(
          description.pivot[0] - (parentPivot[0] ?? 0),
          description.pivot[1] - (parentPivot[1] ?? 0) + (channels[index * 4 + 3] ?? 0),
          description.pivot[2] - (parentPivot[2] ?? 0),
        );
        bone.getLocalMatrix().copyFrom(local);
        bone.markAsDirty();
      });
      // `prepare(true)`: without the flag the skeleton refuses to recompute twice in one frame.
      skeleton.prepare(true);
      data.set(skeleton.getTransformMatrices(mesh), row * floatsPerRow);
      row++;
    }
    clips.push({ firstRow, lastRow: row - 1, framesPerSecond: clip.framesPerSecond });
  }
  skeleton.returnToRest();
  return { data, clips };
}

/** A figure mesh with its clips baked into a vertex-animation texture, ready for thin instances. */
export interface BakedFigure {
  readonly mesh: Mesh;
  readonly manager: BakedVertexAnimationManager;
  readonly clips: readonly BakedClip[];
  readonly triangles: number;
  readonly bakeMs: number;
  readonly vatTextureSize: { readonly width: number; readonly height: number };
}

/**
 * Builds the skinned figure, bakes its clips and binds mesh, material and animation manager.
 * The mesh is set never to be culled: animated instances would need their bounds refreshed on
 * the CPU every frame (REN-M6).
 */
export function createBakedFigure(scene: Scene, figure: FigureDescription, material: Material): BakedFigure {
  const bakeStart = performance.now();
  const { mesh, skeleton, triangles } = createFigureMesh(scene, figure);
  const baked = bakeClips(figure, mesh, skeleton);
  const texture = new VertexAnimationBaker(scene, mesh).textureFromBakedVertexData(baked.data);
  const manager = new BakedVertexAnimationManager(scene);
  manager.texture = texture;
  mesh.bakedVertexAnimationManager = manager;
  // The per-instance colour reaches the clothing only; skin, cloth wrap and sandals keep their own.
  new TintMaskPlugin(material);
  mesh.material = material;
  mesh.alwaysSelectAsActiveMesh = true;
  const size = texture.getSize();
  return {
    mesh,
    manager,
    clips: baked.clips,
    triangles,
    bakeMs: performance.now() - bakeStart,
    vatTextureSize: { width: size.width, height: size.height },
  };
}

export function createWalkers(
  scene: Scene,
  figure: FigureDescription,
  walkers: WalkerInstances,
  material: Material,
  stations: readonly WalkerStation[],
): Walkers {
  const baked = createBakedFigure(scene, figure, material);
  const { mesh, manager, triangles, bakeMs } = baked;

  let capacity = 64;
  while (capacity < walkers.count) {
    capacity *= 2;
  }
  const instancer = new ThinInstancer(mesh, capacity, [
    { kind: VAT_SETTINGS_KIND, stride: 4 },
    { kind: VertexBuffer.ColorKind, stride: 4 },
  ]);
  instancer.count = walkers.count;
  const settings = instancer.extras[EXTRA_VAT];
  const colors = instancer.extras[EXTRA_COLOR];
  const tints = figure.tints.map(parseColor);
  // The first `stationCount` walkers stand at fixed places (check row, kit close-up).
  const stationCount = Math.min(stations.length, walkers.count);
  for (let i = 0; i < walkers.count; i++) {
    const station = i < stationCount ? stations[i] : undefined;
    const clipIndex = station?.clip ?? walkers.clip[i] ?? 0;
    const frameOffset = station?.frameOffset ?? walkers.frameOffset[i] ?? 0;
    const clip = baked.clips[clipIndex] ?? baked.clips[0];
    if (settings && clip) {
      settings[i * 4] = clip.firstRow;
      settings[i * 4 + 1] = clip.lastRow;
      settings[i * 4 + 2] = frameOffset;
      settings[i * 4 + 3] = clip.framesPerSecond;
    }
    const tint = tints[walkers.tint[i] ?? 0] ?? [1, 1, 1];
    if (colors) {
      colors[i * 4] = tint[0];
      colors[i * 4 + 1] = tint[1];
      colors[i * 4 + 2] = tint[2];
      colors[i * 4 + 3] = 1;
    }
  }
  instancer.commitExtra(EXTRA_VAT);
  instancer.commitExtra(EXTRA_COLOR);

  // Flattened paths: for path p, points start at pointStart[p] (x, z pairs) and the loop has
  // pointCount[p] points; segment lengths are stored next to them.
  const pathCount = walkers.paths.length;
  const pointStart = new Uint32Array(pathCount);
  const pointCount = new Uint32Array(pathCount);
  const pathLength = new Float32Array(pathCount);
  const pathHeight = new Float32Array(pathCount);
  const totalPoints = walkers.paths.reduce((sum, path) => sum + path.points.length / 2, 0);
  const pointX = new Float32Array(totalPoints);
  const pointZ = new Float32Array(totalPoints);
  const segmentLength = new Float32Array(totalPoints);
  let cursor = 0;
  walkers.paths.forEach((path, p) => {
    const count = path.points.length / 2;
    pointStart[p] = cursor;
    pointCount[p] = count;
    pathHeight[p] = path.height;
    let length = 0;
    for (let k = 0; k < count; k++) {
      pointX[cursor + k] = path.points[k * 2] ?? 0;
      pointZ[cursor + k] = path.points[k * 2 + 1] ?? 0;
    }
    for (let k = 0; k < count; k++) {
      const next = (k + 1) % count;
      const segment = Math.hypot(
        (pointX[cursor + next] ?? 0) - (pointX[cursor + k] ?? 0),
        (pointZ[cursor + next] ?? 0) - (pointZ[cursor + k] ?? 0),
      );
      segmentLength[cursor + k] = segment;
      length += segment;
    }
    pathLength[p] = length;
    cursor += count;
  });

  const walkerPath = Uint32Array.from(walkers.path);
  const walkerStart = Float32Array.from(walkers.start);
  const walkerSpeed = Float32Array.from(walkers.speed);
  const scale = figure.scale;

  const writeMatrix = (slot: number, x: number, y: number, z: number, dirX: number, dirZ: number, size: number): void => {
    // The figure faces +z; turn it to face (dirX, dirZ). Row-vector layout, see buildings.ts.
    const m = instancer.matrices;
    const o = slot * 16;
    m[o] = dirZ * size;
    m[o + 1] = 0;
    m[o + 2] = -dirX * size;
    m[o + 3] = 0;
    m[o + 4] = 0;
    m[o + 5] = size;
    m[o + 6] = 0;
    m[o + 7] = 0;
    m[o + 8] = dirX * size;
    m[o + 9] = 0;
    m[o + 10] = dirZ * size;
    m[o + 11] = 0;
    m[o + 12] = x;
    m[o + 13] = y;
    m[o + 14] = z;
    m[o + 15] = 1;
  };

  const update = (t: number): void => {
    for (let i = 0; i < instancer.count; i++) {
      const station = i < stationCount ? stations[i] : undefined;
      if (station) {
        writeMatrix(i, station.gx, station.height, station.gy, station.faceEast, station.faceNorth, scale * station.scale);
        continue;
      }
      const p = walkerPath[i] ?? 0;
      const length = pathLength[p] ?? 1;
      let distance = ((walkerStart[i] ?? 0) + (walkerSpeed[i] ?? 0) * t) % length;
      if (distance < 0) {
        distance += length;
      }
      const first = pointStart[p] ?? 0;
      const count = pointCount[p] ?? 1;
      let k = 0;
      while (k < count - 1 && distance >= (segmentLength[first + k] ?? 0)) {
        distance -= segmentLength[first + k] ?? 0;
        k++;
      }
      const next = first + ((k + 1) % count);
      const x0 = pointX[first + k] ?? 0;
      const z0 = pointZ[first + k] ?? 0;
      const segment = segmentLength[first + k] || 1;
      const dirX = ((pointX[next] ?? 0) - x0) / segment;
      const dirZ = ((pointZ[next] ?? 0) - z0) / segment;
      writeMatrix(i, x0 + dirX * distance, pathHeight[p] ?? 0, z0 + dirZ * distance, dirX, dirZ, scale);
    }
    instancer.commit();
    manager.time = t;
  };
  update(0);

  return {
    technique: "vat",
    instancer,
    triangles,
    bakeMs,
    vatTextureSize: baked.vatTextureSize,
    update,
  };
}
