import { describe, expect, it } from "vitest";

import { BASE_SCENE, generateSpikeScene } from "./generateScene.js";
import { kitModelProblems, linearToSrgb, parseKitGlb } from "./kitGlb.js";
import { KIT_MODEL_SLOTS, checkRowStations, kitShowcase } from "./kitShowcase.js";

// A hand-made file in the kit's conventions: a 0.8 x 0.5 x 0.8 block without its bottom face,
// right-handed, counter-clockwise fronts, linear-light colours. The roof is a second primitive
// with normalised byte colours, to exercise the merge.

type Vec3 = readonly [number, number, number];

interface Face {
  readonly corners: readonly [Vec3, Vec3, Vec3, Vec3];
  readonly normal: Vec3;
}

const H = 0.5;
const R = 0.4;
const WALLS: readonly Face[] = [
  { corners: [[-R, 0, R], [R, 0, R], [R, H, R], [-R, H, R]], normal: [0, 0, 1] },
  { corners: [[-R, 0, -R], [R, 0, -R], [R, H, -R], [-R, H, -R]], normal: [0, 0, -1] },
  { corners: [[R, 0, -R], [R, 0, R], [R, H, R], [R, H, -R]], normal: [1, 0, 0] },
  { corners: [[-R, 0, -R], [-R, 0, R], [-R, H, R], [-R, H, -R]], normal: [-1, 0, 0] },
];
const ROOF: readonly Face[] = [{ corners: [[-R, H, -R], [R, H, -R], [R, H, R], [-R, H, R]], normal: [0, 1, 0] }];

/** Triangles in glTF order: (b - a) x (c - a) points along the outward normal. */
function triangulate(faces: readonly Face[], flip: boolean): { positions: number[]; normals: number[]; indices: number[] } {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const face of faces) {
    const base = positions.length / 3;
    for (const corner of face.corners) {
      positions.push(...corner);
      normals.push(...face.normal);
    }
    const [a, b, c] = face.corners;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const along = cross[0] * face.normal[0] + cross[1] * face.normal[1] + cross[2] * face.normal[2] > 0;
    const order = along !== flip ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    indices.push(...order.map((i) => base + i));
  }
  return { positions, normals, indices };
}

function makeGlb(options: { flip?: boolean; nodeExtra?: Record<string, unknown>; footprint?: readonly [number, number] } = {}): Uint8Array {
  const walls = triangulate(WALLS, options.flip ?? false);
  const roof = triangulate(ROOF, options.flip ?? false);
  const wallCount = walls.positions.length / 3;
  const roofCount = roof.positions.length / 3;
  // Walls: one interleaved view (position, normal, colour as floats: 36 bytes), 16-bit indices.
  const wallVertices = new DataView(new ArrayBuffer(wallCount * 36));
  for (let v = 0; v < wallCount; v++) {
    for (let c = 0; c < 3; c++) {
      wallVertices.setFloat32(v * 36 + c * 4, walls.positions[v * 3 + c] ?? 0, true);
      wallVertices.setFloat32(v * 36 + 12 + c * 4, walls.normals[v * 3 + c] ?? 0, true);
      wallVertices.setFloat32(v * 36 + 24 + c * 4, [0.5, 0.25, 1][c] ?? 0, true);
    }
  }
  const wallIndices = new Uint8Array(new Uint16Array(walls.indices).buffer);
  // Roof: separate tightly packed views, RGBA bytes (normalised), 32-bit indices.
  const roofPositions = new Uint8Array(new Float32Array(roof.positions).buffer);
  const roofNormals = new Uint8Array(new Float32Array(roof.normals).buffer);
  const roofColors = new Uint8Array(roofCount * 4).fill(255);
  const roofIndices = new Uint8Array(new Uint32Array(roof.indices).buffer);
  const parts = [new Uint8Array(wallVertices.buffer), wallIndices, roofPositions, roofNormals, roofColors, roofIndices];
  const offsets: number[] = [];
  let length = 0;
  for (const part of parts) {
    offsets.push(length);
    length += Math.ceil(part.byteLength / 4) * 4;
  }
  const bin = new Uint8Array(length);
  parts.forEach((part, index) => {
    bin.set(part, offsets[index] ?? 0);
  });
  const view = (index: number, extra: Record<string, number> = {}): Record<string, number> => ({
    buffer: 0,
    byteOffset: offsets[index] ?? 0,
    byteLength: parts[index]?.byteLength ?? 0,
    ...extra,
  });
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      {
        name: "test_block",
        mesh: 0,
        extras: { rc: { id: "test_block", variant: null, footprint: options.footprint ?? [1, 1], attach: { door: [0.1, 0, 0.5] } } },
        ...options.nodeExtra,
      },
    ],
    meshes: [
      {
        primitives: [
          { attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3, mode: 4 },
          { attributes: { POSITION: 4, NORMAL: 5, COLOR_0: 6 }, indices: 7 },
        ],
      },
    ],
    accessors: [
      { bufferView: 0, byteOffset: 0, componentType: 5126, count: wallCount, type: "VEC3" },
      { bufferView: 0, byteOffset: 12, componentType: 5126, count: wallCount, type: "VEC3" },
      { bufferView: 0, byteOffset: 24, componentType: 5126, count: wallCount, type: "VEC3" },
      { bufferView: 1, componentType: 5123, count: walls.indices.length, type: "SCALAR" },
      { bufferView: 2, componentType: 5126, count: roofCount, type: "VEC3" },
      { bufferView: 3, componentType: 5126, count: roofCount, type: "VEC3" },
      { bufferView: 4, componentType: 5121, normalized: true, count: roofCount, type: "VEC4" },
      { bufferView: 5, componentType: 5125, count: roof.indices.length, type: "SCALAR" },
    ],
    bufferViews: [view(0, { byteStride: 36 }), view(1), view(2), view(3), view(4), view(5)],
    buffers: [{ byteLength: bin.byteLength }],
  };
  let text = JSON.stringify(json);
  text += " ".repeat((4 - (text.length % 4)) % 4);
  const jsonBytes = new TextEncoder().encode(text);
  const file = new Uint8Array(12 + 8 + jsonBytes.byteLength + 8 + bin.byteLength);
  const header = new DataView(file.buffer);
  header.setUint32(0, 0x46546c67, true);
  header.setUint32(4, 2, true);
  header.setUint32(8, file.byteLength, true);
  header.setUint32(12, jsonBytes.byteLength, true);
  header.setUint32(16, 0x4e4f534a, true);
  file.set(jsonBytes, 20);
  header.setUint32(20 + jsonBytes.byteLength, bin.byteLength, true);
  header.setUint32(24 + jsonBytes.byteLength, 0x004e4942, true);
  file.set(bin, 28 + jsonBytes.byteLength);
  return file;
}

describe("kit .glb reader", () => {
  it("merges the primitives into one vertex and index list", () => {
    const model = parseKitGlb(makeGlb());
    expect(model.name).toBe("test_block");
    expect(model.primitives).toBe(2);
    expect(model.positions).toHaveLength(20 * 3);
    expect(model.colors).toHaveLength(20 * 4);
    expect(model.triangles).toBe(10);
    // The roof's indices follow the 16 wall vertices.
    expect(Math.min(...model.indices.slice(24))).toBe(16);
    expect(Math.max(...model.indices)).toBe(19);
  });

  it("converts right-handed glTF space to the scene's east, up, north", () => {
    const model = parseKitGlb(makeGlb());
    // First wall is the kit's front (+z): it becomes the south face, with a normal to the south.
    expect(Array.from(model.positions.slice(0, 3))).toEqual([-R, 0, -R].map(Math.fround));
    expect(Array.from(model.normals.slice(0, 3))).toEqual([0, 0, -1]);
    expect(model.attach["door"]).toEqual([0.1, 0, -0.5]);
    expect(model.footprint).toEqual([1, 1]);
    expect(model.min.map((value) => Math.round(value * 1000) / 1000)).toEqual([-R, 0, -R]);
    expect(model.max.map((value) => Math.round(value * 1000) / 1000)).toEqual([R, H, R]);
  });

  it("converts linear-light colours to sRGB", () => {
    const model = parseKitGlb(makeGlb());
    expect(model.colors[0]).toBeCloseTo(linearToSrgb(0.5), 6);
    expect(model.colors[1]).toBeCloseTo(linearToSrgb(0.25), 6);
    expect(Array.from(model.colors.slice(2, 4))).toEqual([1, 1]);
    // Normalised bytes of the roof: white stays white.
    expect(Array.from(model.colors.slice(16 * 4, 16 * 4 + 4))).toEqual([1, 1, 1, 1]);
    expect(Math.round(linearToSrgb(0.5) * 255)).toBe(188);
    expect(linearToSrgb(0)).toBe(0);
    expect(linearToSrgb(1)).toBeCloseTo(1, 12);
  });

  it("accepts a file in the kit's conventions as it is", () => {
    expect(kitModelProblems(parseKitGlb(makeGlb()), 1)).toEqual([]);
  });

  it("reports what does not fit instead of repairing it", () => {
    expect(kitModelProblems(parseKitGlb(makeGlb()), 2).join("; ")).toContain("footprint 1x1");
    expect(kitModelProblems(parseKitGlb(makeGlb({ flip: true })), 1).join("; ")).toContain("10 of 10 triangles face inwards");
    expect(kitModelProblems(parseKitGlb(makeGlb({ footprint: [0.5, 0.5] })), 0.5).join("; ")).toContain("outside the footprint");
  });

  it("refuses files outside the conventions", () => {
    expect(() => parseKitGlb(makeGlb({ nodeExtra: { scale: [2, 2, 2] } }))).toThrow(/has a transform/);
    expect(() => parseKitGlb(makeGlb({ nodeExtra: { children: [0] } }))).toThrow(/child nodes/);
    expect(() => parseKitGlb(new Uint8Array(64))).toThrow(/not a binary glTF/);
  });
});

describe("kit close-up layout", () => {
  const scene = generateSpikeScene(BASE_SCENE);

  it("replaces stand-ins of the right footprint class", () => {
    expect(KIT_MODEL_SLOTS.map((slot) => scene.buildingMeshes[slot.mesh]?.footprint)).toEqual([1, 2, 2, 2, 3]);
    expect(new Set(KIT_MODEL_SLOTS.map((slot) => slot.mesh)).size).toBe(KIT_MODEL_SLOTS.length);
  });

  it("puts one copy of each model on free tiles of the empty block", () => {
    const showcase = kitShowcase(scene, KIT_MODEL_SLOTS.map(() => null));
    expect(showcase.placements).toHaveLength(KIT_MODEL_SLOTS.length);
    const size = scene.terrain.size;
    const road = scene.terrain.kindNames.indexOf("road");
    const used = new Set<number>();
    for (let i = 0; i < scene.buildings.count; i++) {
      const footprint = scene.buildingMeshes[scene.buildings.mesh[i] ?? 0]?.footprint ?? 1;
      for (let y = 0; y < footprint; y++) {
        for (let x = 0; x < footprint; x++) {
          used.add(((scene.buildings.gy[i] ?? 0) + y) * size + (scene.buildings.gx[i] ?? 0) + x);
        }
      }
    }
    for (const placement of showcase.placements) {
      const footprint = scene.buildingMeshes[placement.mesh]?.footprint ?? 1;
      for (let y = 0; y < footprint; y++) {
        for (let x = 0; x < footprint; x++) {
          const tile = (placement.gy + y) * size + placement.gx + x;
          expect(used.has(tile)).toBe(false);
          expect(scene.terrain.kinds[tile]).not.toBe(road);
          used.add(tile);
        }
      }
    }
    // One walker per model plus one in the yard, at the scene's normal size.
    expect(showcase.stations).toHaveLength(KIT_MODEL_SLOTS.length + 1);
    expect(showcase.stations.every((station) => station.scale === 1)).toBe(true);
    expect(scene.camera.headingsDeg).toContain(showcase.camera.headingDeg);
  });

  it("describes the walker check row as stations", () => {
    const stations = checkRowStations(scene);
    const row = scene.walkers.checkRow;
    expect(stations).toHaveLength(row.count);
    expect(stations.map((station) => station.clip)).toEqual([...new Array<number>(row.count / 2).fill(0), ...new Array<number>(row.count / 2).fill(1)]);
    expect(stations[0]?.frameOffset).toBe(0);
    expect(stations[1]?.frameOffset).toBe(Math.floor((scene.figure.clips[0]?.frames ?? 0) / (row.count / 2)));
    expect((stations[0]?.gx ?? 0) + (stations[row.count - 1]?.gx ?? 0)).toBeCloseTo(2 * row.gx, 9);
  });

  it("keeps the stand-in figure at the style guide's walker height", () => {
    const top = Math.max(...scene.figure.parts.map((part) => part.center[1] + part.size[1] / 2));
    expect(top * scene.figure.scale).toBeCloseTo(0.45, 2);
  });
});
