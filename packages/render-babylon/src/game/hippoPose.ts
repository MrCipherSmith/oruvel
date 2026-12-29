// How the hippos of the pen hold themselves (pure; D_hippo_pen): dozing, dancing on their hind legs, sitting tired. A pose
// is a handful of angles; `placeHippo` turns it into the matrices of the stiff parts an animal is put together from.
//
// The animal's frame: its feet on the ground at y 0, its nose along +z. Matrices are the engine's: sixteen numbers, a point
// is a row on their left, so a part's own turn comes first and its parent's last.

export interface HippoPose {
  /** Off the ground, in lengths of a full-grown animal. */
  lift: number;
  /** Leaning to the side, about the feet. */
  roll: number;
  /** How far it has turned itself round, besides the way it looks. */
  spin: number;
  /** 0 on all fours to 1 upright on its hind legs. */
  upright: number;
  /** 0 to 1: how far it looks at the player. */
  towards: number;
  head: number;
  headTurn: number;
  jaw: number;
  /** Front left, front right, hind left, hind right. */
  legs: [number, number, number, number];
}

export const newPose = (): HippoPose => ({ lift: 0, roll: 0, spin: 0, upright: 0, towards: 0, head: 0, headTurn: 0, jaw: 0, legs: [0, 0, 0, 0] });

const POSE_NUMBERS = ["lift", "roll", "spin", "upright", "towards", "head", "headTurn", "jaw"] as const;

export function copyPose(from: HippoPose, to: HippoPose): void {
  for (const key of POSE_NUMBERS) to[key] = from[key];
  from.legs.forEach((leg, i) => void (to.legs[i] = leg));
}

/** Goes from another pose over into this one: `share` 0 is the other, 1 is `pose` as it is. A turn goes on the shorter way. */
export function blendFrom(other: HippoPose, share: number, pose: HippoPose): void {
  const s = smooth(share);
  if (s >= 1) return;
  const away = other.spin - pose.spin;
  const spin = pose.spin + Math.atan2(Math.sin(away), Math.cos(away)) * (1 - s);
  for (const key of POSE_NUMBERS) pose[key] = other[key] + (pose[key] - other[key]) * s;
  pose.spin = spin;
  other.legs.forEach((leg, i) => void (pose.legs[i] = leg + ((pose.legs[i] ?? 0) - leg) * s));
}

/** Where the parts are joined, in the animal's frame. */
export const HIP = { x: 0.15, y: 0.2, z: -0.26 } as const;
export const SHOULDER = { x: 0.15, y: 0.2, z: 0.22 } as const;
export const NECK = { y: 0.4, z: 0.3 } as const;
/** In the frame of the head. */
export const JAW = { y: -0.05, z: 0.06 } as const;

const UPRIGHT = 1.25;
/** Seconds of one step to the left and one to the right. */
const BEAT = 0.96;
const smooth = (share: number): number => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
};

/** On all fours: it breathes, looks about, and yawns now and then. `own` makes each animal another one. */
export function dozing(seconds: number, own: number, pose: HippoPose): void {
  const t = seconds + own * 7.3;
  pose.lift = 0;
  pose.roll = 0;
  pose.spin = 0;
  pose.upright = 0;
  pose.towards = 0;
  pose.head = 0.12 + 0.1 * Math.sin(t * 0.7);
  pose.headTurn = 0.28 * Math.sin(t * 0.37 + own);
  const yawn = t % 11;
  const wide = smooth(yawn / 0.8) * smooth((2.6 - yawn) / 0.7);
  pose.jaw = 0.75 * wide;
  pose.head -= 0.35 * wide;
  pose.legs.fill(0);
}

/** `at` seconds into a dance of `length`; before 0 and after its end the pose is left as it is. */
export function dancing(at: number, length: number, pose: HippoPose): void {
  if (at <= 0 || at >= length) return;
  const up = smooth(at / 0.55) * smooth((length - at) / 0.6);
  const step = Math.sin((at / BEAT) * Math.PI * 2);
  pose.upright = up;
  pose.towards = up;
  pose.roll = 0.2 * step * up;
  pose.lift = 0.09 * Math.abs(step) * up;
  // One full turn in the middle of the dance.
  pose.spin = Math.PI * 2 * smooth((at - length * 0.42) / (length * 0.24));
  pose.head = pose.head * (1 - up) + (0.95 + 0.14 * Math.sin((at / BEAT) * Math.PI * 4)) * up;
  pose.headTurn = pose.headTurn * (1 - up) - 0.3 * step * up;
  pose.jaw = pose.jaw * (1 - up) + (0.3 + 0.22 * Math.abs(step)) * up;
  // The arms go up by turns, the feet step.
  pose.legs[0] = (-0.75 - 0.75 * step) * up;
  pose.legs[1] = (-0.75 + 0.75 * step) * up;
  pose.legs[2] = -0.4 * Math.max(0, step) * up;
  pose.legs[3] = -0.4 * Math.max(0, -step) * up;
}

/** Sat down after too many dances: it puffs, and its head sinks. */
export function resting(at: number, length: number, pose: HippoPose): void {
  if (at <= 0 || at >= length) return;
  const down = smooth(at / 0.6) * smooth((length - at) / 0.7);
  pose.upright = 0.52 * down;
  pose.towards = down;
  pose.roll = 0;
  pose.lift = -0.13 * down;
  pose.spin = 0;
  pose.head = pose.head * (1 - down) + (0.72 + 0.16 * Math.sin(at * 4.4)) * down;
  pose.headTurn *= 1 - down;
  pose.jaw = (0.2 + 0.14 * Math.sin(at * 4.4)) * down;
  pose.legs[0] = -0.2 * down;
  pose.legs[1] = -0.2 * down;
  pose.legs[2] = -1.35 * down;
  pose.legs[3] = -1.35 * down;
}

/** For who wants less movement: all fours stay on the ground, the head nods. */
export function nodding(at: number, length: number, pose: HippoPose): void {
  if (at <= 0 || at >= length) return;
  pose.head += 0.22 * Math.sin((at / BEAT) * Math.PI) * smooth(at / 0.5) * smooth((length - at) / 0.5);
}

type Matrix = Float32Array;

/** Turns about x, then z, then y, then moves. */
export function joint(turnX: number, turnZ: number, turnY: number, x: number, y: number, z: number, out: Matrix): Matrix {
  const [cx, sx, cz, sz, cy, sy] = [Math.cos(turnX), Math.sin(turnX), Math.cos(turnZ), Math.sin(turnZ), Math.cos(turnY), Math.sin(turnY)];
  // X then Z, row by row; then about y.
  const rows = [[cz, sz, 0], [-cx * sz, cx * cz, sx], [sx * sz, -sx * cz, cx]];
  rows.forEach(([a = 0, b = 0, c = 0], i) => {
    out[i * 4] = a * cy + c * sy;
    out[i * 4 + 1] = b;
    out[i * 4 + 2] = -a * sy + c * cy;
    out[i * 4 + 3] = 0;
  });
  out[12] = x;
  out[13] = y;
  out[14] = z;
  out[15] = 1;
  return out;
}

/** The part's own matrix first, its parent's after; written at `offset` of `out`, which is neither of them. */
export function times(own: Matrix, parent: Matrix, out: Matrix, offset = 0): Matrix {
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += (own[row * 4 + k] ?? 0) * (parent[k * 4 + column] ?? 0);
      out[offset + row * 4 + column] = sum;
    }
  }
  return out;
}

export interface HippoPlace { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly size: number }

const [own, root, sized, body, turned, head, scale] = Array.from({ length: 7 }, () => new Float32Array(16)) as [Matrix, Matrix, Matrix, Matrix, Matrix, Matrix, Matrix];

/** Writes the matrices of animal `index`: one of `bodies`, `heads` and `jaws`, four of `legs`. */
export function placeHippo(pose: HippoPose, place: HippoPlace, index: number, bodies: Matrix, heads: Matrix, jaws: Matrix, legs: Matrix): void {
  const { size } = place;
  joint(0, pose.roll, place.yaw + pose.spin, place.x, place.y + pose.lift * size, place.z, root);
  scale.fill(0);
  scale[0] = size;
  scale[5] = size;
  scale[10] = size;
  scale[15] = 1;
  times(scale, root, sized);
  // The trunk goes up about the hips.
  joint(0, 0, 0, 0, -HIP.y, -HIP.z, own);
  times(own, joint(-UPRIGHT * pose.upright, 0, 0, 0, HIP.y, HIP.z, turned), head);
  times(head, sized, body);
  bodies.set(body, index * 16);
  times(joint(pose.head, 0, pose.headTurn, 0, NECK.y, NECK.z, own), body, head);
  heads.set(head, index * 16);
  times(joint(pose.jaw, 0, 0, 0, JAW.y, JAW.z, own), head, jaws, index * 16);
  for (let leg = 0; leg < 4; leg++) {
    const front = leg < 2;
    const at = front ? SHOULDER : HIP;
    joint(pose.legs[leg] ?? 0, 0, 0, leg % 2 === 0 ? -at.x : at.x, at.y, at.z, own);
    times(own, front ? body : sized, legs, (index * 4 + leg) * 16);
  }
}
