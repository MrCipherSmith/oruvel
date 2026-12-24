// The skeleton of the people and its poses as plain numbers (pure: no engine). A pose turns into
// one row of the pose texture that the walker material reads (REN-M7, figureMaterial.ts), and
// the same row places the carried things on the processor.
//
// Frame: the figure faces +z, y is up, x is to its right (left-handed, as the engine). Matrices
// are 16 numbers in the engine's row-vector layout: a point is multiplied from the left and
// the translation sits in elements 12 to 14.

export interface RigBone {
  readonly name: string;
  /** Index of the parent bone, or -1. Parents come before children. */
  readonly parent: number;
  /** The joint in figure space in the rest pose. */
  readonly pivot: readonly [number, number, number];
}

export interface Rig {
  readonly bones: readonly RigBone[];
}

/** Numbers per bone in a pose: turns about x, y and z in radians (applied in that order), then a shift. */
export const POSE_STRIDE = 6;
export const RX = 0;
export const RY = 1;
export const RZ = 2;
export const TX = 3;
export const TY = 4;
export const TZ = 5;

export type Pose = Float32Array;

export function emptyPose(rig: Rig): Pose {
  return new Float32Array(rig.bones.length * POSE_STRIDE);
}

/** out = a x b: first a, then b. `out` may be neither of them. */
export function multiply(a: ArrayLike<number>, ao: number, b: ArrayLike<number>, bo: number, out: Float32Array | number[], oo: number): void {
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (a[ao + row * 4 + k] ?? 0) * (b[bo + k * 4 + column] ?? 0);
      out[oo + row * 4 + column] = sum;
    }
  }
}

/** Turns about x, then y, then z, then a shift, as one matrix. */
export function turnAndShift(rx: number, ry: number, rz: number, tx: number, ty: number, tz: number, out: Float32Array | number[], oo: number): void {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  // Rx x Ry x Rz with Rx = [1 0 0; 0 c s; 0 -s c], Ry = [c 0 -s; 0 1 0; s 0 c], Rz = [c s 0; -s c 0; 0 0 1].
  out[oo] = cy * cz;
  out[oo + 1] = cy * sz;
  out[oo + 2] = -sy;
  out[oo + 3] = 0;
  out[oo + 4] = sx * sy * cz - cx * sz;
  out[oo + 5] = sx * sy * sz + cx * cz;
  out[oo + 6] = sx * cy;
  out[oo + 7] = 0;
  out[oo + 8] = cx * sy * cz + sx * sz;
  out[oo + 9] = cx * sy * sz - sx * cz;
  out[oo + 10] = cx * cy;
  out[oo + 11] = 0;
  out[oo + 12] = tx;
  out[oo + 13] = ty;
  out[oo + 14] = tz;
  out[oo + 15] = 1;
}

/** Numbers in one row: one matrix per bone. */
export function rowLength(rig: Rig): number {
  return rig.bones.length * 16;
}

const local = new Float32Array(16);
const shifted = new Float32Array(16);

/**
 * Writes the skinning matrices of a pose: for each bone the matrix that takes a point of the
 * rest pose to its place in the pose. `world` is scratch of 16 numbers per bone.
 */
export function skinMatrices(rig: Rig, pose: Pose, world: Float32Array, out: Float32Array, oo: number): void {
  const { bones } = rig;
  for (let b = 0; b < bones.length; b++) {
    const bone = bones[b];
    if (bone === undefined) continue;
    const p = b * POSE_STRIDE;
    const parent = bone.parent >= 0 ? bones[bone.parent] : undefined;
    const px = parent?.pivot[0] ?? 0;
    const py = parent?.pivot[1] ?? 0;
    const pz = parent?.pivot[2] ?? 0;
    turnAndShift(
      pose[p + RX] ?? 0, pose[p + RY] ?? 0, pose[p + RZ] ?? 0,
      bone.pivot[0] - px + (pose[p + TX] ?? 0), bone.pivot[1] - py + (pose[p + TY] ?? 0), bone.pivot[2] - pz + (pose[p + TZ] ?? 0),
      local, 0,
    );
    if (bone.parent >= 0) multiply(local, 0, world, bone.parent * 16, world, b * 16);
    else world.set(local, b * 16);
    // The rest pose puts the joint at its pivot, so "back to the joint" is a shift by -pivot.
    for (let i = 0; i < 16; i++) shifted[i] = i % 5 === 0 ? 1 : 0;
    shifted[12] = -bone.pivot[0];
    shifted[13] = -bone.pivot[1];
    shifted[14] = -bone.pivot[2];
    multiply(shifted, 0, world, b * 16, out, oo + b * 16);
  }
}

/** A point of the rest pose moved by one skinning matrix. */
export function movePoint(matrices: ArrayLike<number>, mo: number, x: number, y: number, z: number, out: [number, number, number]): void {
  out[0] = x * (matrices[mo] ?? 0) + y * (matrices[mo + 4] ?? 0) + z * (matrices[mo + 8] ?? 0) + (matrices[mo + 12] ?? 0);
  out[1] = x * (matrices[mo + 1] ?? 0) + y * (matrices[mo + 5] ?? 0) + z * (matrices[mo + 9] ?? 0) + (matrices[mo + 13] ?? 0);
  out[2] = x * (matrices[mo + 2] ?? 0) + y * (matrices[mo + 6] ?? 0) + z * (matrices[mo + 10] ?? 0) + (matrices[mo + 14] ?? 0);
}
