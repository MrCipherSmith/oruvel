// How the pack donkey moves (pure): a walk of four beats and a stand. Each hoof comes down by
// itself, left hind, left fore, right hind, right fore, a quarter of the loop apart, and stays where it
// stands until it is lifted; so two or three carry the animal at any moment.
//
// The sole of a hoof is what is planned; knee and hock follow from it. The knee of a foreleg
// bends ahead, the hock of a hind leg backwards. A leg that passes under the trunk slides up
// into it a little, as a shoulder blade does: the back stays level and the leg nearly straight.

import { BODY, DONKEY_LEGS, EAR, HOOF_HALF, LEG_KNEE, LEG_TOP, LEGS, MUZZLE, NECK, TAIL } from "./donkeyBody.js";
import { POSE_STRIDE, RX, RY, RZ, TX, TY, type Pose } from "./rig.js";

/** Ground covered in one loop of the walk, in heights of an adult, and the share of it a hoof stands. */
export const DONKEY_STRIDE = 0.78;
export const DONKEY_DUTY = 0.64;
/** Ticks of one loop of the stand: twelve seconds, so that what it does now and then is now and then. */
export const DONKEY_STAND_TICKS = 120;

const TAU = Math.PI * 2;
const wrap = (t: number): number => t - Math.floor(t);
const smooth = (t: number): number => t * t * (3 - 2 * t);
/** A bump from 0 up to 1 and back between two moments of the loop. */
export const between = (t: number, from: number, to: number): number => {
  const share = (t - from) / (to - from);
  return share <= 0 || share >= 1 ? 0 : Math.sin(share * Math.PI) ** 2;
};
/** A stay: up within `edge`, held, and down again. */
export const held = (t: number, from: number, to: number, edge: number): number => smooth(Math.max(0, Math.min(1, (t - from) / edge))) * (1 - smooth(Math.max(0, Math.min(1, (t - to + edge) / edge))));

/** How far a line from a joint down to the next is turned from hanging straight; ahead is less than 0. */
const hang = (dy: number, dz: number): number => Math.atan2(-dz, -dy);

/** Sets one leg so that its sole's middle is at (footY, footZ) and its joint in the trunk at `topY`. */
export function reach(pose: Pose, leg: number, topY: number, footY: number, footZ: number): void {
  const spec = DONKEY_LEGS[leg];
  if (spec === undefined) return;
  const [topZ, kneeZ, soleZ] = spec.z;
  const upper = Math.hypot(LEG_TOP - LEG_KNEE, kneeZ - topZ);
  const lower = Math.hypot(LEG_KNEE, soleZ - kneeZ);
  const dy = footY - topY;
  const dz = footZ - topZ;
  const way = Math.max(Math.abs(upper - lower) + 1e-4, Math.min(upper + lower - 1e-5, Math.hypot(dy, dz)));
  const straight = hang(dy, dz);
  const inner = Math.acos(Math.max(-1, Math.min(1, (upper * upper + way * way - lower * lower) / (2 * upper * way))));
  // The knee goes ahead of the line from joint to hoof, the hock behind it.
  const upperTurn = straight + (spec.fore ? -inner : inner);
  const kneeAtY = topY - Math.cos(upperTurn) * upper;
  const kneeAtZ = topZ - Math.sin(upperTurn) * upper;
  const lowerTurn = hang(topY + Math.cos(straight) * -way - kneeAtY, topZ - Math.sin(straight) * way - kneeAtZ);
  const first = (LEGS + leg * 2) * POSE_STRIDE;
  const second = first + POSE_STRIDE;
  const restUpper = hang(LEG_KNEE - LEG_TOP, kneeZ - topZ);
  const restLower = hang(-LEG_KNEE, soleZ - kneeZ);
  pose[first + RX] = upperTurn - restUpper;
  pose[first + TY] = topY - LEG_TOP;
  pose[second + RX] = lowerTurn - restLower - (upperTurn - restUpper);
}

/** The longest a leg is let be, a hair under straight. */
export const legLength = (leg: number): number => {
  const [topZ, kneeZ, soleZ] = DONKEY_LEGS[leg]?.z ?? [0, 0, 0];
  return (Math.hypot(LEG_TOP - LEG_KNEE, kneeZ - topZ) + Math.hypot(LEG_KNEE, soleZ - kneeZ)) * 0.992;
};

/** The walk at `t` of its loop, 0 up to 1. */
export function donkeyWalk(t: number, pose: Pose): void {
  pose.fill(0);
  const half = (DONKEY_STRIDE * DONKEY_DUTY) / 2;
  for (let leg = 0; leg < DONKEY_LEGS.length; leg++) {
    const spec = DONKEY_LEGS[leg];
    if (spec === undefined) continue;
    const phase = wrap(t - leg * 0.25);
    const rest = spec.z[2];
    const long = legLength(leg);
    if (phase < DONKEY_DUTY) {
      const dz = half - phase * DONKEY_STRIDE;
      const fromTop = rest + dz - spec.z[0];
      // The hoof rolls from heel to toe: its middle rises by as much as its edge would go into the ground.
      const roll = (HOOF_HALF * Math.abs(fromTop)) / long;
      reach(pose, leg, roll + Math.sqrt(long * long - fromTop * fromTop), roll, rest + dz);
      continue;
    }
    const swing = (phase - DONKEY_DUTY) / (1 - DONKEY_DUTY);
    // It leaves the ground with the pace of the ground under it, overtakes, and comes down with that pace.
    const slip = DONKEY_STRIDE * (1 - DONKEY_DUTY);
    const go = -half + (2 * half + slip) * smooth(swing) - slip * swing;
    const edge = Math.sqrt(long * long - Math.max(Math.abs(-half + rest - spec.z[0]), Math.abs(half + rest - spec.z[0])) ** 2);
    const ends = (at: number): number => Math.sqrt(long * long - (at + rest - spec.z[0]) ** 2);
    const top = ends(-half) * (1 - swing) + ends(half) * swing + (LEG_TOP - 0.012 - edge) * Math.sin(swing * Math.PI);
    const roll = (HOOF_HALF * Math.abs(go + rest - spec.z[0])) / long;
    reach(pose, leg, top + roll * (1 - Math.sin(swing * Math.PI)), roll + (spec.fore ? 0.085 : 0.07) * Math.sin(Math.PI * swing ** 0.85), rest + go);
  }
  const step = Math.cos(TAU * 2 * t);
  const side = Math.sin(TAU * t);
  const trunk = BODY * POSE_STRIDE;
  pose[trunk + TY] = 0.006 * step;
  pose[trunk + TX] = 0.007 * side;
  pose[trunk + RZ] = 0.035 * side;
  pose[trunk + RY] = 0.02 * Math.cos(TAU * t);
  // The head nods with every foreleg that comes down, against the neck, so that the muzzle goes down and ahead.
  pose[NECK * POSE_STRIDE + RX] = 0.05 + 0.065 * Math.cos(TAU * (2 * t - 0.6));
  pose[MUZZLE * POSE_STRIDE + RX] = -0.02 + 0.05 * Math.cos(TAU * (2 * t - 0.45));
  pose[NECK * POSE_STRIDE + RZ] = -0.02 * side;
  pose[TAIL * POSE_STRIDE + RZ] = 0.16 * Math.sin(TAU * (t - 0.15));
  pose[TAIL * POSE_STRIDE + RX] = 0.05 * step;
  pose[EAR * POSE_STRIDE + RX] = 0.1 * Math.cos(TAU * (2 * t - 0.35));
}

/** The stand at `t` of its loop: it shifts its weight, looks aside, lets the head sink, flicks an ear, swings the tail. */
export function donkeyStand(t: number, pose: Pose): void {
  pose.fill(0);
  for (let leg = 0; leg < DONKEY_LEGS.length; leg++) {
    const spec = DONKEY_LEGS[leg];
    if (spec === undefined) continue;
    // One hind leg rests: it is set a little ahead and bent.
    const eased = leg === 2 ? 0.035 : 0;
    const footZ = spec.z[2] + eased;
    const long = legLength(leg) - eased * 0.35;
    reach(pose, leg, Math.sqrt(long * long - (footZ - spec.z[0]) ** 2), 0, footZ);
  }
  const breath = Math.sin(TAU * 4 * t);
  const lean = Math.sin(TAU * t);
  const trunk = BODY * POSE_STRIDE;
  pose[trunk + TX] = 0.006 * lean;
  pose[trunk + TY] = -0.004 + 0.002 * breath;
  pose[trunk + RZ] = 0.018 * lean;
  const look = held(t, 0.08, 0.26, 0.05) - 0.7 * held(t, 0.8, 0.93, 0.05);
  const sink = held(t, 0.36, 0.72, 0.09);
  pose[NECK * POSE_STRIDE + RY] = 0.34 * look;
  pose[NECK * POSE_STRIDE + RX] = 0.04 + 0.34 * sink + 0.012 * breath;
  pose[MUZZLE * POSE_STRIDE + RY] = 0.22 * look;
  pose[MUZZLE * POSE_STRIDE + RX] = 0.1 * sink + 0.05 * between(t, 0.5, 0.56) + 0.05 * between(t, 0.57, 0.63);
  const flick = between(t, 0.12, 0.15) + between(t, 0.16, 0.19) + between(t, 0.44, 0.48) + between(t, 0.76, 0.79) + between(t, 0.795, 0.825);
  pose[EAR * POSE_STRIDE + RX] = 0.75 * flick;
  pose[EAR * POSE_STRIDE + RZ] = 0.45 * flick;
  const swish = held(t, 0.28, 0.42, 0.03) + held(t, 0.66, 0.76, 0.03);
  pose[TAIL * POSE_STRIDE + RZ] = 0.05 * lean + 0.62 * swish * Math.sin(TAU * 21 * t);
  pose[TAIL * POSE_STRIDE + RX] = 0.12 * swish;
}
