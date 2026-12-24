// Reads the game's own models (`kit/*.glb`) for the title's picture. The title keeps no copy:
// whatever the kit holds under a name is what stands in the picture. The parts are found
// through the file's accessors, so a model may gain meshes or change its layout.

/** Position, normal and linear colour, nine numbers a corner. */
export interface KitModel {
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
}

export const MODEL_FLOATS = 9;

interface Accessor {
  readonly bufferView: number;
  readonly byteOffset?: number;
  readonly componentType: number;
  readonly count: number;
  readonly type: string;
  readonly normalized?: boolean;
}

interface GltfJson {
  readonly accessors: readonly Accessor[];
  readonly bufferViews: readonly { readonly byteOffset?: number; readonly byteStride?: number }[];
  readonly meshes: readonly { readonly primitives: readonly { readonly attributes: Readonly<Record<string, number>>; readonly indices?: number }[] }[];
}

const SIZES: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function readKitModel(data: ArrayBuffer): KitModel {
  const view = new DataView(data);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonLength))) as GltfJson;
  const start = 20 + jsonLength + 8;
  const read = (index: number | undefined): { readonly count: number; readonly at: (item: number, part: number) => number } | null => {
    const accessor = index === undefined ? undefined : json.accessors[index];
    const part = accessor === undefined ? undefined : json.bufferViews[accessor.bufferView];
    if (accessor === undefined || part === undefined) return null;
    const { componentType: kind, normalized = false } = accessor;
    const width = kind === 5126 || kind === 5125 ? 4 : kind === 5122 || kind === 5123 ? 2 : 1;
    const stride = part.byteStride ?? width * (SIZES[accessor.type] ?? 1);
    const from = start + (part.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    return {
      count: accessor.count,
      at(item, component) {
        const place = from + item * stride + component * width;
        switch (kind) {
          case 5126: return view.getFloat32(place, true);
          case 5125: return view.getUint32(place, true);
          case 5123: return view.getUint16(place, true) / (normalized ? 65535 : 1);
          case 5122: return view.getInt16(place, true) / (normalized ? 32767 : 1);
          case 5121: return view.getUint8(place) / (normalized ? 255 : 1);
          default: return view.getInt8(place) / (normalized ? 127 : 1);
        }
      },
    };
  };
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const mesh of json.meshes) {
    for (const { attributes, indices: order } of mesh.primitives) {
      const position = read(attributes["POSITION"]);
      const normal = read(attributes["NORMAL"]);
      if (position === null || normal === null) continue;
      const colour = read(attributes["COLOR_0"]);
      const first = vertices.length / MODEL_FLOATS;
      for (let i = 0; i < position.count; i++) {
        vertices.push(position.at(i, 0), position.at(i, 1), position.at(i, 2), normal.at(i, 0), normal.at(i, 1), normal.at(i, 2), colour?.at(i, 0) ?? 0.5, colour?.at(i, 1) ?? 0.5, colour?.at(i, 2) ?? 0.5);
      }
      const corners = read(order);
      const count = corners?.count ?? position.count;
      for (let i = 0; i < count; i++) indices.push(first + (corners?.at(i, 0) ?? i));
    }
  }
  if (indices.length === 0) throw new Error("a kit model without triangles");
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

/**
 * Fetches the named models. One that does not come is left out of the picture; when none
 * comes the picture has nothing to show and the promise fails.
 */
export async function loadKitModels(names: Iterable<string>, kitUrl: string): Promise<ReadonlyMap<string, KitModel>> {
  const models = new Map<string, KitModel>();
  let problem: unknown = null;
  await Promise.all([...new Set(names)].map(async (name) => {
    try {
      const response = await fetch(`${kitUrl}${name}.glb`);
      if (!response.ok) throw new Error(`${name}: ${String(response.status)}`);
      models.set(name, readKitModel(await response.arrayBuffer()));
    } catch (error) {
      problem = error;
    }
  }));
  if (models.size === 0) throw problem instanceof Error ? problem : new Error("no kit model came");
  return models;
}
