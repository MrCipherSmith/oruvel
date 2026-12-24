// The people of the title's picture: the walkers of the map, written by the build into one file
// (`tools/portraits/src/titlePeople.ts` tells its layout) with the mesh of each person and what
// their bones do over one loop of two steps. The mesh is bent here and not in the shader: it is a few
// thousand corners a frame, and the painted picture without WebGL bends them the same way.

import { MODEL_FLOATS } from "./kitModel";
import { linear } from "./paletteColours";
import type { ValleyHour } from "./valleyPlan";

export interface TitlePerson {
  /** The walker they belong to; a family has several people of one name. */
  readonly walker: string;
  /** Where they walk beside the walker, in heights of an adult. */
  readonly right: number;
  readonly behind: number;
  /** Heights covered by one loop: with it the feet do not slide. */
  readonly stride: number;
  /** As a kit model's: place, normal and linear colour, in the rest pose. */
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
  /** Two bones a vertex, and the share of the first. */
  readonly bones: Uint8Array;
  readonly shares: Float32Array;
  readonly boneCount: number;
  readonly frames: number;
  /** Seven numbers a bone and frame: the turn as a quaternion, then the shift. */
  readonly motion: Float32Array;
}

interface Table {
  readonly schema: number;
  readonly frames: number;
  readonly scale: number;
  readonly people: readonly { readonly walker: string; readonly right: number; readonly behind: number; readonly stride: number; readonly vertices: number; readonly corners: number; readonly bones: number }[];
}

const SCHEMA = 1;
const MOTION = 7;

export function readTitlePeople(data: ArrayBuffer): TitlePerson[] {
  const length = new DataView(data).getUint32(0, true);
  const { schema, frames, scale, people } = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length))) as Table;
  if (schema !== SCHEMA) throw new Error(`title people: schema ${String(schema)}`);
  const view = new DataView(data, 4 + length);
  let at = 0;
  const short = (): number => view.getInt16((at += 2) - 2, true);
  return people.map(({ walker, right, behind, stride, vertices: count, corners, bones: boneCount }) => {
    const vertices = new Float32Array(count * MODEL_FLOATS);
    for (let v = 0; v < count; v++) for (let k = 0; k < 3; k++) vertices[v * MODEL_FLOATS + k] = short() / scale;
    const motion = new Float32Array(frames * boneCount * MOTION);
    for (let m = 0; m < frames * boneCount; m++) for (let k = 0; k < 4; k++) motion[m * MOTION + k] = short() / 32767;
    for (let m = 0; m < frames * boneCount; m++) for (let k = 4; k < 7; k++) motion[m * MOTION + k] = short() / scale;
    const indices = Uint32Array.from({ length: corners }, () => view.getUint16((at += 2) - 2, true));
    for (let v = 0; v < count; v++) for (let k = 3; k < 6; k++) vertices[v * MODEL_FLOATS + k] = view.getInt8(at++) / 127;
    for (let v = 0; v < count; v++) vertices.set(linear([view.getUint8(at++), view.getUint8(at++), view.getUint8(at++)]), v * MODEL_FLOATS + 6);
    const bones = Uint8Array.from({ length: count * 2 }, () => view.getUint8(at++));
    const shares = Float32Array.from({ length: count }, () => view.getUint8(at++) / 255);
    at = Math.ceil(at / 4) * 4;
    return { walker, right, behind, stride, vertices, indices, bones, shares, boneCount, frames, motion };
  });
}

/** Fetches the people of an hour. Without them the valley is shown empty: they are no reason to have no picture. */
export async function loadTitlePeople(kitUrl: string, hour: ValleyHour): Promise<TitlePerson[]> {
  try {
    const response = await fetch(`${kitUrl}title/${hour === "leftEvening" ? "leaving" : "people"}.bin`);
    if (!response.ok) throw new Error(`the title's people: ${String(response.status)}`);
    return readTitlePeople(await response.arrayBuffer());
  } catch (error) {
    console.warn(error);
    return [];
  }
}

/** Twelve numbers a bone: the turn as three rows, then the shift. */
let bent = new Float32Array(0);

/**
 * Writes a person's places and normals at a point of the walk into `out`, a copy of their
 * `vertices`. `loops` counts loops of two steps; its whole part does not matter.
 */
export function poseInto({ vertices, bones, shares, boneCount, frames, motion }: TitlePerson, loops: number, out: Float32Array): void {
  const place = (loops - Math.floor(loops)) * frames;
  const frame = Math.floor(place) % frames;
  const share = place - Math.floor(place);
  if (bent.length < boneCount * 12) bent = new Float32Array(boneCount * 12);
  const m = bent;
  for (let b = 0; b < boneCount; b++) {
    const from = (frame * boneCount + b) * MOTION;
    const to = (((frame + 1) % frames) * boneCount + b) * MOTION;
    const between = (k: number, side = 1): number => (motion[from + k] ?? 0) * (1 - share) + (motion[to + k] ?? 0) * share * side;
    // Two quaternions of opposite sign are the same turn: go over by the short way.
    let near = 0;
    for (let k = 0; k < 4; k++) near += (motion[from + k] ?? 0) * (motion[to + k] ?? 0);
    const side = near < 0 ? -1 : 1;
    let x = between(0, side), y = between(1, side), z = between(2, side), w = between(3, side);
    const long = Math.hypot(x, y, z, w) || 1;
    x /= long;
    y /= long;
    z /= long;
    w /= long;
    m.set([
      1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
      2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
      2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y),
      between(4), between(5), between(6),
    ], b * 12);
  }
  const count = shares.length;
  for (let v = 0; v < count; v++) {
    const o = v * MODEL_FLOATS;
    const px = vertices[o] ?? 0, py = vertices[o + 1] ?? 0, pz = vertices[o + 2] ?? 0;
    const nx = vertices[o + 3] ?? 0, ny = vertices[o + 4] ?? 0, nz = vertices[o + 5] ?? 0;
    const first = shares[v] ?? 1;
    const a = (bones[v * 2] ?? 0) * 12;
    const c = (bones[v * 2 + 1] ?? 0) * 12;
    for (let k = 0; k < 3; k++) {
      const r = k * 3;
      const mx = (m[a + r] ?? 0) * first + (m[c + r] ?? 0) * (1 - first);
      const my = (m[a + r + 1] ?? 0) * first + (m[c + r + 1] ?? 0) * (1 - first);
      const mz = (m[a + r + 2] ?? 0) * first + (m[c + r + 2] ?? 0) * (1 - first);
      out[o + k] = px * mx + py * my + pz * mz + (m[a + 9 + k] ?? 0) * first + (m[c + 9 + k] ?? 0) * (1 - first);
      out[o + 3 + k] = nx * mx + ny * my + nz * mz;
    }
  }
}
