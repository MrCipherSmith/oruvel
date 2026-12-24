// Writing and reading `.glb` with glTF-Transform in Node (AST-M1, AST-M2). No engine exporter
// is involved (AST-X4).
//
// File conventions (docs/style-guide.md, "File conventions"):
//   - +Y up, 1 unit = 1 tile, origin at the centre of the footprint on the ground, front +Z;
//   - one scene, one node with no transform, one mesh, one triangle primitive;
//   - one material named "palette-lit" with no textures (AST-X5);
//   - colour is a palette slot per vertex, written twice: COLOR_0 (linear light, the colour
//     source for now) and TEXCOORD_0 (the slot's place in the palette texture, kept so that the
//     S2 verdict can compare both without a rebuild);
//   - node extras `rc` carry the recipe id, variant, slice, category, footprint and attach points.

import { Document, NodeIO } from "@gltf-transform/core";
import {
  PALETTE_LIT_MATERIAL, PALETTE_VERSION, paletteUv, slotLinear, type AssetCategory, type Geometry, type Vec3,
} from "@rc/asset-kit";

export interface AssetMeta {
  /** Output name: recipe id plus variant and slice suffixes. */
  readonly name: string;
  /** Recipe id (the catalogue id). */
  readonly id: string;
  readonly variant: string | null;
  readonly slice: number | null;
  readonly category: AssetCategory;
  readonly footprint: readonly [number, number];
  /** Recipe path relative to the repository root. */
  readonly recipe: string;
  readonly attach: Readonly<Record<string, Vec3>>;
}

export const GENERATOR = "silt-and-sun asset-build";

export async function writeGlb(geometry: Geometry, meta: AssetMeta): Promise<Uint8Array> {
  const vertexCount = geometry.slots.length;
  const colours = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  for (let v = 0; v < vertexCount; v++) {
    const slot = geometry.slots[v] ?? 0;
    const [r, g, b] = slotLinear(slot);
    colours[v * 3] = r;
    colours[v * 3 + 1] = g;
    colours[v * 3 + 2] = b;
    const [s, t] = paletteUv(slot);
    uvs[v * 2] = s;
    uvs[v * 2 + 1] = t;
  }
  const indices = vertexCount <= 65535 ? Uint16Array.from(geometry.indices) : geometry.indices;

  const doc = new Document();
  doc.getRoot().getAsset().generator = GENERATOR;
  const buffer = doc.createBuffer();
  const accessor = (name: string, type: "SCALAR" | "VEC2" | "VEC3", array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>) =>
    doc.createAccessor(name).setType(type).setArray(array).setBuffer(buffer);
  const material = doc.createMaterial(PALETTE_LIT_MATERIAL)
    .setBaseColorFactor([1, 1, 1, 1])
    .setMetallicFactor(0)
    .setRoughnessFactor(1);
  const primitive = doc.createPrimitive()
    .setAttribute("POSITION", accessor("position", "VEC3", geometry.positions))
    .setAttribute("NORMAL", accessor("normal", "VEC3", geometry.normals))
    .setAttribute("COLOR_0", accessor("colour", "VEC3", colours))
    .setAttribute("TEXCOORD_0", accessor("palette_uv", "VEC2", uvs))
    .setIndices(accessor("indices", "SCALAR", indices))
    .setMaterial(material);
  const mesh = doc.createMesh(meta.name).addPrimitive(primitive);
  const node = doc.createNode(meta.name).setMesh(mesh).setExtras({
    rc: {
      id: meta.id,
      variant: meta.variant,
      slice: meta.slice,
      category: meta.category,
      footprint: [meta.footprint[0], meta.footprint[1]],
      recipe: meta.recipe,
      paletteVersion: PALETTE_VERSION,
      attach: meta.attach,
    },
  });
  const scene = doc.createScene(meta.name).addChild(node);
  doc.getRoot().setDefaultScene(scene);
  return new NodeIO().writeBinary(doc);
}

export function readGlbDocument(bytes: Uint8Array): Promise<Document> {
  return new NodeIO().readBinary(bytes);
}

export interface LoadedMesh {
  readonly name: string;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** Linear-light RGB per vertex. */
  readonly colours: Float32Array;
  readonly indices: Uint32Array;
  readonly category: string;
  readonly footprint: readonly [number, number];
}

function floats(array: ArrayLike<number> | null | undefined, what: string): Float32Array {
  if (array === null || array === undefined) throw new Error(`The mesh has no ${what}`);
  return Float32Array.from(array);
}

/** Loads the one mesh of a built `.glb` for the contact sheet. */
export async function loadGlbMesh(bytes: Uint8Array): Promise<LoadedMesh> {
  const doc = await readGlbDocument(bytes);
  const node = doc.getRoot().listNodes()[0];
  const primitive = node?.getMesh()?.listPrimitives()[0];
  if (node === undefined || primitive === undefined) throw new Error("The file has no mesh");
  const rc = (node.getExtras()["rc"] ?? {}) as { category?: unknown; footprint?: unknown };
  const fp = Array.isArray(rc.footprint) ? rc.footprint : [];
  const w = typeof fp[0] === "number" ? fp[0] : 1;
  const d = typeof fp[1] === "number" ? fp[1] : 1;
  const colourAccessor = primitive.getAttribute("COLOR_0");
  const colourSize = colourAccessor?.getElementSize() ?? 3;
  const rawColours = floats(colourAccessor?.getArray(), "COLOR_0");
  const colours = new Float32Array((rawColours.length / colourSize) * 3);
  for (let v = 0; v * colourSize < rawColours.length; v++) {
    for (let c = 0; c < 3; c++) colours[v * 3 + c] = rawColours[v * colourSize + c] ?? 0;
  }
  const indexArray = primitive.getIndices()?.getArray();
  if (indexArray === null || indexArray === undefined) throw new Error("The mesh has no indices");
  return {
    name: node.getName(),
    positions: floats(primitive.getAttribute("POSITION")?.getArray(), "POSITION"),
    normals: floats(primitive.getAttribute("NORMAL")?.getArray(), "NORMAL"),
    colours,
    indices: Uint32Array.from(indexArray),
    category: typeof rc.category === "string" ? rc.category : "",
    footprint: [w, d],
  };
}
