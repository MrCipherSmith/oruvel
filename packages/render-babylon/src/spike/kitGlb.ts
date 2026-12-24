// Reader for the `.glb` files of this project's asset build (`pnpm assets`, docs/style-guide.md
// section 2). Pure TypeScript: no engine, no DOM, no Node API, so the same code runs in the
// page, in tests and in tools.
//
// It reads the narrow profile the asset lint guarantees and refuses anything else with a
// readable reason, instead of repairing it: one scene, mesh nodes without a transform,
// triangle primitives with POSITION, NORMAL and COLOR_0 as 32-bit floats and indices.
// `@babylonjs/loaders` is deliberately not used: it would bring the PBR material and a second
// material per file, and the spike needs one mesh on the shared palette-lit material.
//
// Conversions made here, all of them required by the formats and none specific to one file:
// - Handedness. glTF is right-handed (x right, y up, z towards the viewer; the kit's front is
//   +z). The spike scene is (east, up, north), which is left-handed. The true-shape mapping is
//   (x, y, z) -> (x, y, -z): the kit's front faces south. Positions and normals get the sign
//   change; the index order stays as it is, because the mirrored counter-clockwise triangles
//   are exactly what the left-handed engine treats as front faces.
// - Colour. COLOR_0 is linear light. The spike writes colours to the screen without a
//   colour-space step, so the values are converted to sRGB here and come out as the palette's
//   "#rrggbb" values.
// - Primitives. All primitives of all mesh nodes are merged into one vertex and index list, so
//   that one model is one draw call.

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const FLOAT = 5126;
const UNSIGNED_BYTE = 5121;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;
const TRIANGLES = 4;

export interface KitModel {
  /** Node name: the file name without its extension. */
  readonly name: string;
  /** Catalogue id, variant and footprint from the node extras `rc`. */
  readonly id: string;
  readonly variant: string | null;
  /** Footprint in tiles: [east-west, north-south]. */
  readonly footprint: readonly [number, number];
  /** Attach points in scene-local space (x east, y up, z north). */
  readonly attach: Readonly<Record<string, readonly [number, number, number]>>;
  /** Scene-local space: x east, y up, z north, origin on the ground at the footprint centre. */
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** RGBA per vertex, sRGB-encoded 0..1 (the spike's colour convention), alpha 1. */
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
  readonly triangles: number;
  /** Number of glTF primitives that were merged. */
  readonly primitives: number;
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
}

interface GltfAccessor {
  readonly bufferView?: number;
  readonly byteOffset?: number;
  readonly componentType: number;
  readonly normalized?: boolean;
  readonly count: number;
  readonly type: string;
  readonly sparse?: unknown;
}

interface GltfBufferView {
  readonly buffer: number;
  readonly byteOffset?: number;
  readonly byteLength: number;
  readonly byteStride?: number;
}

interface GltfPrimitive {
  readonly attributes: Readonly<Record<string, number>>;
  readonly indices?: number;
  readonly mode?: number;
}

interface GltfNode {
  readonly name?: string;
  readonly mesh?: number;
  readonly children?: readonly number[];
  readonly matrix?: unknown;
  readonly translation?: unknown;
  readonly rotation?: unknown;
  readonly scale?: unknown;
  readonly extras?: { readonly rc?: Readonly<Record<string, unknown>> };
}

interface GltfJson {
  readonly asset?: { readonly version?: string };
  readonly scene?: number;
  readonly scenes?: ReadonlyArray<{ readonly nodes?: readonly number[] }>;
  readonly nodes?: readonly GltfNode[];
  readonly meshes?: ReadonlyArray<{ readonly primitives: readonly GltfPrimitive[] }>;
  readonly accessors?: readonly GltfAccessor[];
  readonly bufferViews?: readonly GltfBufferView[];
}

const COMPONENTS: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

/** Linear light 0..1 to sRGB 0..1 (the standard piecewise curve). */
export function linearToSrgb(linear: number): number {
  const c = Math.min(1, Math.max(0, linear));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function fail(reason: string): never {
  throw new Error(`Kit model: ${reason}`);
}

class GlbReader {
  private readonly view: DataView;

  constructor(
    private readonly json: GltfJson,
    bin: Uint8Array,
  ) {
    this.view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  }

  /** Reads an accessor as plain numbers, `components` values per element. */
  read(index: number | undefined, what: string, allowedTypes: readonly string[], allowedComponents: readonly number[]): { values: Float64Array; components: number } {
    const accessor = index === undefined ? undefined : this.json.accessors?.[index];
    if (!accessor) {
      fail(`${what} is missing.`);
    }
    if (accessor.sparse !== undefined || accessor.bufferView === undefined) {
      fail(`${what} uses a sparse accessor, which the kit never writes.`);
    }
    const components = COMPONENTS[accessor.type] ?? 0;
    if (!allowedTypes.includes(accessor.type) || !allowedComponents.includes(accessor.componentType)) {
      fail(`${what} is ${accessor.type} of component type ${accessor.componentType}, which is outside the kit's file conventions.`);
    }
    const bufferView = this.json.bufferViews?.[accessor.bufferView];
    if (!bufferView || bufferView.buffer !== 0) {
      fail(`${what} does not point into the binary chunk.`);
    }
    const type = accessor.componentType;
    const size = type === FLOAT || type === UNSIGNED_INT ? 4 : type === UNSIGNED_SHORT ? 2 : 1;
    const stride = bufferView.byteStride ?? components * size;
    const start = (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    if (accessor.count > 0 && start + (accessor.count - 1) * stride + components * size > this.view.byteLength) {
      fail(`${what} reaches past the end of the binary chunk.`);
    }
    const scale = accessor.normalized === true ? (type === UNSIGNED_BYTE ? 1 / 255 : type === UNSIGNED_SHORT ? 1 / 65535 : 1) : 1;
    const values = new Float64Array(accessor.count * components);
    for (let i = 0; i < accessor.count; i++) {
      for (let c = 0; c < components; c++) {
        const at = start + i * stride + c * size;
        const raw =
          type === FLOAT
            ? this.view.getFloat32(at, true)
            : type === UNSIGNED_INT
              ? this.view.getUint32(at, true)
              : type === UNSIGNED_SHORT
                ? this.view.getUint16(at, true)
                : this.view.getUint8(at);
        values[i * components + c] = raw * scale;
      }
    }
    return { values, components };
  }
}

function splitChunks(bytes: Uint8Array): { json: GltfJson; bin: Uint8Array } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== GLB_MAGIC) {
    fail("the file is not a binary glTF (.glb).");
  }
  if (view.getUint32(4, true) !== 2) {
    fail(`binary glTF version ${view.getUint32(4, true)} is not supported.`);
  }
  let json: GltfJson | null = null;
  let bin: Uint8Array | null = null;
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const length = view.getUint32(offset, true);
    const kind = view.getUint32(offset + 4, true);
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (kind === CHUNK_JSON && json === null) {
      json = JSON.parse(new TextDecoder().decode(body)) as GltfJson;
    } else if (kind === CHUNK_BIN && bin === null) {
      bin = body;
    }
    offset += 8 + length;
  }
  if (json === null || bin === null) {
    fail("the file has no JSON chunk or no binary chunk.");
  }
  return { json, bin };
}

function vec3(value: unknown): [number, number, number] | null {
  if (Array.isArray(value) && value.length === 3 && value.every((item) => typeof item === "number")) {
    return [value[0] as number, value[1] as number, value[2] as number];
  }
  return null;
}

/** Parses one built kit `.glb` into scene-local vertex data. Throws with a readable reason. */
export function parseKitGlb(bytes: Uint8Array): KitModel {
  const { json, bin } = splitChunks(bytes);
  const reader = new GlbReader(json, bin);
  const scene = json.scenes?.[json.scene ?? 0];
  const nodes = (scene?.nodes ?? []).map((index) => json.nodes?.[index]);
  const first = nodes[0];
  if (!first) {
    fail("the file has no scene node.");
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let primitives = 0;
  for (const node of nodes) {
    if (!node) {
      continue;
    }
    if (node.matrix !== undefined || node.translation !== undefined || node.rotation !== undefined || node.scale !== undefined) {
      fail(`node "${node.name ?? "?"}" has a transform; kit files keep the mesh in footprint space with no transform.`);
    }
    if (node.children !== undefined && node.children.length > 0) {
      fail(`node "${node.name ?? "?"}" has child nodes; kit files are flat.`);
    }
    const mesh = node.mesh === undefined ? undefined : json.meshes?.[node.mesh];
    for (const primitive of mesh?.primitives ?? []) {
      if ((primitive.mode ?? TRIANGLES) !== TRIANGLES) {
        fail("a primitive is not a triangle list.");
      }
      const position = reader.read(primitive.attributes["POSITION"], "POSITION", ["VEC3"], [FLOAT]);
      const normal = reader.read(primitive.attributes["NORMAL"], "NORMAL", ["VEC3"], [FLOAT]);
      const color = reader.read(primitive.attributes["COLOR_0"], "COLOR_0", ["VEC3", "VEC4"], [FLOAT, UNSIGNED_BYTE, UNSIGNED_SHORT]);
      const index = reader.read(primitive.indices, "the index list", ["SCALAR"], [UNSIGNED_BYTE, UNSIGNED_SHORT, UNSIGNED_INT]);
      const vertexCount = position.values.length / 3;
      if (normal.values.length / 3 !== vertexCount || color.values.length / color.components !== vertexCount) {
        fail("the vertex attributes of a primitive have different lengths.");
      }
      const base = positions.length / 3;
      for (let v = 0; v < vertexCount; v++) {
        // Right-handed glTF to the scene's (east, up, north): z changes sign.
        positions.push(position.values[v * 3] ?? 0, position.values[v * 3 + 1] ?? 0, -(position.values[v * 3 + 2] ?? 0));
        normals.push(normal.values[v * 3] ?? 0, normal.values[v * 3 + 1] ?? 0, -(normal.values[v * 3 + 2] ?? 0));
        for (let c = 0; c < 3; c++) {
          colors.push(linearToSrgb(color.values[v * color.components + c] ?? 0));
        }
        colors.push(1);
      }
      for (const value of index.values) {
        if (value >= vertexCount) {
          fail("an index points past the vertex list.");
        }
        indices.push(base + value);
      }
      primitives++;
    }
  }
  if (primitives === 0 || indices.length === 0 || indices.length % 3 !== 0) {
    fail("the file has no triangles.");
  }

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    const axis = i % 3;
    const value = positions[i] ?? 0;
    min[axis] = Math.min(min[axis] ?? value, value);
    max[axis] = Math.max(max[axis] ?? value, value);
  }

  const rc = first.extras?.rc ?? {};
  const footprint = Array.isArray(rc["footprint"]) ? (rc["footprint"] as unknown[]) : [];
  const width = footprint[0];
  const depth = footprint[1];
  if (typeof width !== "number" || typeof depth !== "number") {
    fail("the node extras carry no footprint (extras.rc.footprint).");
  }
  const attach: Record<string, readonly [number, number, number]> = {};
  const attachSource = typeof rc["attach"] === "object" && rc["attach"] !== null ? (rc["attach"] as Record<string, unknown>) : {};
  for (const key of Object.keys(attachSource).sort()) {
    const point = vec3(attachSource[key]);
    if (point) {
      attach[key] = [point[0], point[1], -point[2]];
    }
  }
  return {
    name: first.name ?? "",
    id: typeof rc["id"] === "string" ? rc["id"] : (first.name ?? ""),
    variant: typeof rc["variant"] === "string" ? rc["variant"] : null,
    footprint: [width, depth],
    attach,
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    indices: new Uint32Array(indices),
    triangles: indices.length / 3,
    primitives,
    min,
    max,
  };
}

/**
 * Checks a parsed model against what the scene expects of the mesh it replaces: the same
 * square footprint in tiles (so 1 kit unit must equal 1 scene tile), everything inside that
 * footprint, standing on the ground, outward normals of unit length, and triangles wound so
 * that the engine sees their fronts. Returns one sentence per problem; an empty list means the
 * file can be used as it is.
 */
export function kitModelProblems(model: KitModel, footprintTiles: number): string[] {
  const problems: string[] = [];
  const [width, depth] = model.footprint;
  if (width !== footprintTiles || depth !== footprintTiles) {
    problems.push(`footprint ${width}x${depth} tiles, but the scene mesh it replaces is ${footprintTiles}x${footprintTiles}`);
  }
  const tolerance = 1e-3;
  if (model.min[0] < -width / 2 - tolerance || model.max[0] > width / 2 + tolerance || model.min[2] < -depth / 2 - tolerance || model.max[2] > depth / 2 + tolerance) {
    problems.push(`geometry reaches outside the footprint (x ${model.min[0]}..${model.max[0]}, z ${model.min[2]}..${model.max[2]})`);
  }
  if (Math.abs(model.min[1]) > tolerance) {
    problems.push(`lowest point at y = ${model.min[1]}, not on the ground`);
  }
  if (model.max[1] < 0.2 || model.max[1] > 12) {
    problems.push(`height ${model.max[1]} is not plausible for 1 unit = 1 tile`);
  }
  let badNormals = 0;
  let badWinding = 0;
  const p = model.positions;
  const n = model.normals;
  for (let i = 0; i < n.length; i += 3) {
    if (Math.abs(Math.hypot(n[i] ?? 0, n[i + 1] ?? 0, n[i + 2] ?? 0) - 1) > 0.01) {
      badNormals++;
    }
  }
  for (let i = 0; i < model.indices.length; i += 3) {
    const a = (model.indices[i] ?? 0) * 3;
    const b = (model.indices[i + 1] ?? 0) * 3;
    const c = (model.indices[i + 2] ?? 0) * 3;
    const ux = (p[b] ?? 0) - (p[a] ?? 0);
    const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0);
    const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0);
    const vx = (p[c] ?? 0) - (p[a] ?? 0);
    const vy = (p[c + 1] ?? 0) - (p[a + 1] ?? 0);
    const vz = (p[c + 2] ?? 0) - (p[a + 2] ?? 0);
    const gx = uy * vz - uz * vy;
    const gy = uz * vx - ux * vz;
    const gz = ux * vy - uy * vx;
    // Engine convention (docs/engine-api-notes.md): a front face has its plain cross product
    // pointing against the outward normal. Smooth normals differ per corner, so use their sum.
    const nx = (n[a] ?? 0) + (n[b] ?? 0) + (n[c] ?? 0);
    const ny = (n[a + 1] ?? 0) + (n[b + 1] ?? 0) + (n[c + 1] ?? 0);
    const nz = (n[a + 2] ?? 0) + (n[b + 2] ?? 0) + (n[c + 2] ?? 0);
    if (gx * nx + gy * ny + gz * nz > 0) {
      badWinding++;
    }
  }
  if (badNormals > 0) {
    problems.push(`${badNormals} normals are not unit length`);
  }
  if (badWinding > 0) {
    problems.push(`${badWinding} of ${model.triangles} triangles face inwards`);
  }
  return problems;
}
