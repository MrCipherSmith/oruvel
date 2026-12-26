// How the people move (pure). Clips are not drawn by hand and not taken from anywhere: each is
// computed from the measures of the build (adult, child) and a few numbers of the content table
// `data/figures.json`.
//
// The walk is built from the feet up. A foot on the ground is given the place the ground
// has under a body that moves at a steady pace, so it cannot slide: it lands on the heel,
// lies flat, and leaves over the toes. The hips rise over the standing leg and
// sink after each landing, the knee angles follow from the two lengths of the leg, and the
// chest, arms and head answer the legs. One loop covers `stride` body heights, and the layer
// that draws people turns the loop by the distance covered, whatever the size of the figure.
//
// The numbers of a gait: `stride` body heights covered by one loop of two steps; `duty` the share
// of a loop a foot is on the ground (over a half, both feet are down for a moment; under it the
// body is in the air between two steps); `front` the share of a foot's way on the ground that lies
// ahead of the hip; `hipDrop` how far the hips ride under their standing height, `bob` how far
// they rise and fall about that and `bobPeak` the moment of a loop at which they are highest;
// `sway` how far they move over the standing leg; `lift` how high the ankle is lifted; `heelStrike`
// and `toeOff` the angles of the foot at landing and leaving; `lean` and `twist` of the chest;
// `armSwing`, `elbow` and `elbowFront` the swing of an arm and the bend of the elbow at rest and
// at the front of a swing.

import type { FigureGait, FigureMeasures } from "@rc/content";

import { CHEST, FOOT_L, FOOT_R, FOREARM_L, FOREARM_R, HEAD, HIPS, SHIN_L, SHIN_R, THIGH_L, THIGH_R, UPPER_ARM_L, UPPER_ARM_R } from "./body.js";
import { multiply, POSE_STRIDE, RX, RY, RZ, TX, TY, TZ, turnAndShift, type Pose } from "./rig.js";

/** What the arms do besides walking: a way of carrying. */
export const STYLES = ["free", "staff", "tray", "head", "shoulder", "arms", "yoke", "push", "lamp", "pull"] as const;
export type Style = (typeof STYLES)[number];

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const smooth = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const TAU = Math.PI * 2;

const foot = { z: 0, y: 0, pitch: 0 };
const turnA = new Float32Array(16);
const turnB = new Float32Array(16);
const turnC = new Float32Array(16);

/** The ankle of a foot on the ground, `u` of the way through its time there, in the body's frame. */
function grounded(m: FigureMeasures, gait: FigureGait, u: number): void {
  const travel = gait.duty * gait.stride;
  const flat = gait.front * travel - u * travel;
  const landing = 0.14;
  const leaving = 0.6;
  let pitch = 0;
  let pivot = 0;
  if (u < landing) {
    pitch = -gait.heelStrike * (1 - u / landing) ** 2;
    pivot = m.heel;
  } else if (u > leaving) {
    pitch = gait.toeOff * ((u - leaving) / (1 - leaving)) ** 2;
    pivot = m.toe;
  }
  // The foot turns about the point of its sole that stays on the ground.
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  foot.z = flat + pivot * (1 - c) + m.ankle * s;
  foot.y = m.ankle * c + pivot * s;
  foot.pitch = pitch;
}

/** The ankle of one leg, `p` of the way through the loop counted from its own landing. */
function footAt(m: FigureMeasures, gait: FigureGait, p: number): void {
  if (p < gait.duty) {
    grounded(m, gait, p / gait.duty);
    return;
  }
  const v = (p - gait.duty) / (1 - gait.duty);
  grounded(m, gait, 1);
  const z0 = foot.z;
  const y0 = foot.y;
  const pitch0 = foot.pitch;
  grounded(m, gait, 0);
  const z1 = foot.z;
  const y1 = foot.y;
  const pitch1 = foot.pitch;
  // Through the air: it leaves and arrives at the speed of the ground, so nothing jerks.
  const slope = -gait.stride * (1 - gait.duty);
  const v2 = v * v;
  const v3 = v2 * v;
  foot.z = (2 * v3 - 3 * v2 + 1) * z0 + (v3 - 2 * v2 + v) * slope + (-2 * v3 + 3 * v2) * z1 + (v3 - v2) * slope;
  foot.y = y0 + (y1 - y0) * smooth(v) + gait.lift * Math.sin(Math.PI * v) ** 2;
  // The toes hang at first and are pulled up before the landing.
  foot.pitch = pitch0 + (pitch1 - pitch0) * smooth((v - 0.1) / 0.75);
}

/**
 * Turns thigh, shin and foot so that the ankle of a leg is at a point given from the middle
 * of the standing figure's feet. `side` is -1 for the left leg. The hips must not be turned.
 */
function placeLeg(m: FigureMeasures, pose: Pose, side: number, ankleX: number, ankleY: number, ankleZ: number, footPitch: number): void {
  const thighLength = m.hip - m.knee;
  const shinLength = m.knee - m.ankle;
  const thigh = (side < 0 ? THIGH_L : THIGH_R) * POSE_STRIDE;
  const shin = (side < 0 ? SHIN_L : SHIN_R) * POSE_STRIDE;
  const footBone = (side < 0 ? FOOT_L : FOOT_R) * POSE_STRIDE;
  const hips = HIPS * POSE_STRIDE;
  const dx = ankleX - (side * m.legApart + (pose[hips + TX] ?? 0));
  const dy = ankleY - (m.hip + (pose[hips + TY] ?? 0));
  const dz = ankleZ - (pose[hips + TZ] ?? 0);
  const down = Math.hypot(dx, dy);
  const reach = clamp(Math.hypot(dz, down), Math.abs(thighLength - shinLength) + 1e-4, (thighLength + shinLength) * 0.9995);
  const forward = Math.atan2(dz, down) + Math.acos(clamp((thighLength * thighLength + reach * reach - shinLength * shinLength) / (2 * thighLength * reach), -1, 1));
  const bend = Math.PI - Math.acos(clamp((thighLength * thighLength + shinLength * shinLength - reach * reach) / (2 * thighLength * shinLength), -1, 1));
  pose[thigh + RX] = -forward;
  const aside = Math.atan2(dx, -dy);
  pose[thigh + RZ] = aside;
  pose[shin + RX] = bend;
  // The foot takes back all the turns of the leg over it, so that its sole lies flat also when
  // the leg leans to the side: foot x shin x thigh is the pitch alone.
  turnAndShift(footPitch, 0, 0, 0, 0, 0, turnA, 0);
  turnAndShift(0, 0, -aside, 0, 0, 0, turnB, 0);
  multiply(turnA, 0, turnB, 0, turnC, 0);
  turnAndShift(forward - bend, 0, 0, 0, 0, 0, turnA, 0);
  multiply(turnC, 0, turnA, 0, turnB, 0);
  pose[footBone + RX] = Math.atan2(turnB[6] ?? 0, turnB[10] ?? 1);
  pose[footBone + RY] = -Math.asin(clamp(turnB[2] ?? 0, -1, 1));
  pose[footBone + RZ] = Math.atan2(turnB[1] ?? 0, turnB[0] ?? 1);
}

function setArm(pose: Pose, side: number, swing: number, out: number, elbow: number): void {
  const upper = (side < 0 ? UPPER_ARM_L : UPPER_ARM_R) * POSE_STRIDE;
  const fore = (side < 0 ? FOREARM_L : FOREARM_R) * POSE_STRIDE;
  pose[upper + RX] = swing;
  pose[upper + RY] = 0;
  pose[upper + RZ] = side * out;
  pose[fore + RX] = -elbow;
  pose[fore + RY] = 0;
  pose[fore + RZ] = 0;
}

/** Turns a hanging limb to point along (x, y, z), a unit vector: a turn about x, then one about y. */
function aim(pose: Pose, at: number, x: number, y: number, z: number): void {
  pose[at + RX] = -Math.acos(clamp(-y, -1, 1));
  pose[at + RY] = Math.abs(x) + Math.abs(z) < 1e-6 ? 0 : Math.atan2(x, z);
  pose[at + RZ] = 0;
}

/**
 * Puts a hand at a point given in the frame of the chest at rest (the figure's own, before the
 * chest leans or turns). The elbow goes to the side `hint` points to. `side` is -1 for the left arm.
 */
function reachArm(m: FigureMeasures, pose: Pose, side: number, x: number, y: number, z: number, hintX: number, hintY: number, hintZ: number): void {
  const upper = (side < 0 ? UPPER_ARM_L : UPPER_ARM_R) * POSE_STRIDE;
  const fore = (side < 0 ? FOREARM_L : FOREARM_R) * POSE_STRIDE;
  const upperLength = m.shoulder - m.elbow;
  const foreLength = m.elbow - m.hand;
  let dx = x - side * m.shoulderOut;
  let dy = y - m.shoulder;
  let dz = z;
  const far = Math.hypot(dx, dy, dz) || 1;
  const reach = clamp(far, Math.abs(upperLength - foreLength) + 1e-3, (upperLength + foreLength) * 0.999);
  dx /= far;
  dy /= far;
  dz /= far;
  // The elbow lies on a circle about the line from shoulder to hand; the hint picks the point of it.
  const along = (upperLength * upperLength - foreLength * foreLength + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(0, upperLength * upperLength - along * along));
  const dot = hintX * dx + hintY * dy + hintZ * dz;
  let nx = hintX - dot * dx;
  let ny = hintY - dot * dy;
  let nz = hintZ - dot * dz;
  const length = Math.hypot(nx, ny, nz) || 1;
  nx /= length;
  ny /= length;
  nz /= length;
  const ex = (along * dx + off * nx) / upperLength;
  const ey = (along * dy + off * ny) / upperLength;
  const ez = (along * dz + off * nz) / upperLength;
  aim(pose, upper, ex, ey, ez);
  // The forearm's direction, taken back through the upper arm's two turns into its own frame.
  let fx = (reach * dx - upperLength * ex) / foreLength;
  let fy = (reach * dy - upperLength * ey) / foreLength;
  let fz = (reach * dz - upperLength * ez) / foreLength;
  const ry = -(pose[upper + RY] ?? 0);
  const rx = -(pose[upper + RX] ?? 0);
  // Against the turn about y: (x, z) -> (x cos + z sin, -x sin + z cos).
  const ux = fx * Math.cos(ry) + fz * Math.sin(ry);
  const uz = -fx * Math.sin(ry) + fz * Math.cos(ry);
  fx = ux;
  fz = uz;
  // Against the turn about x: (y, z) -> (y cos - z sin, y sin + z cos).
  const vy = fy * Math.cos(rx) - fz * Math.sin(rx);
  const vz = fy * Math.sin(rx) + fz * Math.cos(rx);
  fy = vy;
  fz = vz;
  aim(pose, fore, fx, fy, fz);
}


/**
 * `reachArm` for a point given in the frame of the feet, when the chest has already been leaned
 * (`RX`) and the hips shifted: what is held stands still in the world while the back bends.
 */
function reachOut(m: FigureMeasures, pose: Pose, side: number, x: number, y: number, z: number, hintX: number, hintY: number, hintZ: number): void {
  const hips = HIPS * POSE_STRIDE;
  const lean = pose[CHEST * POSE_STRIDE + RX] ?? 0;
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  const dy = y - m.waist - (pose[hips + TY] ?? 0);
  const dz = z - (pose[hips + TZ] ?? 0);
  // Against the turn about x at the waist: the inverse of (y, z) -> (y c - z s, y s + z c).
  reachArm(m, pose, side, x - (pose[hips + TX] ?? 0), m.waist + dy * c + dz * s, -dy * s + dz * c, hintX, hintY, hintZ);
}

/** Where a pole lies across the shoulders, and how far from the middle a hand holds it. */
export const YOKE = { y: 0.672, z: -0.1, hand: 0.27 } as const;
/** The middle of a tray's foot, the foot of a thing in both arms, and the hand that holds a handle over the shoulder. */
export const TRAY = { y: 0.42, z: 0.33 } as const;
export const IN_ARMS = { y: 0.37, z: 0.3 } as const;
export const ON_SHOULDER = { x: 0.215, y: 0.6, z: 0.17 } as const;
/** The hand on the handle of a cart, in the frame of the feet. */
export const HANDLE = { x: 0.235, y: 0.35, z: 0.2 } as const;
/** The hand on the bar of a cart that is drawn, behind the hips. */
export const PULL_BAR = { x: 0.185, y: 0.385, z: -0.1 } as const;

/** Both hands on the pole that lies across the shoulders: the arms make a W. */
function armsOnYoke(m: FigureMeasures, pose: Pose): void {
  for (const side of [-1, 1]) reachArm(m, pose, side, side * YOKE.hand, YOKE.y - 0.012, YOKE.z + 0.03, side, -1, 0.2);
}

/** The right hand holds a staff upright before the body. */
function armOnStaff(m: FigureMeasures, pose: Pose, lift: number): void {
  reachArm(m, pose, 1, 0.24, 0.5 + lift, 0.17, 0.4, -1, -0.3);
}

/** The arms of a way of carrying, over what the legs and the chest do. `beat` rises and falls by two steps, `swing` by one. */
function carryArms(m: FigureMeasures, pose: Pose, style: Style, beat: number, swing: number): void {
  switch (style) {
    case "yoke":
      armsOnYoke(m, pose);
      break;
    case "staff":
      armOnStaff(m, pose, 0.012 * beat);
      // The other hand has a bucket in it: a long arm that swings little.
      setArm(pose, -1, -0.22 * swing + 0.04, 0.12, 0.12);
      break;
    case "tray":
      for (const side of [-1, 1]) reachArm(m, pose, side, side * 0.21, TRAY.y - 0.01, 0.19, side * 0.6, -1, -0.4);
      break;
    case "arms":
      for (const side of [-1, 1]) reachArm(m, pose, side, side * 0.12, IN_ARMS.y + 0.05, 0.21, side, -0.7, 0);
      break;
    case "head":
      // One hand steadies what stands on the head, the other swings.
      reachArm(m, pose, 1, 0.225, 0.935, 0.02, 1, -0.2, 0.3);
      break;
    case "shoulder":
      reachArm(m, pose, 1, ON_SHOULDER.x, ON_SHOULDER.y + 0.006 * beat, ON_SHOULDER.z, 0.7, -1, -0.2);
      break;
    case "push":
      for (const side of [-1, 1]) reachOut(m, pose, side, side * HANDLE.x, HANDLE.y, HANDLE.z, side, -0.2, -0.9);
      break;
    case "lamp":
      // The lamp hangs from the right hand a little before the coat, so that it is seen against it; the arm keeps it quiet.
      reachArm(m, pose, 1, 0.24, 0.455 + 0.006 * beat, 0.17, 0.8, -1, -0.5);
      break;
    case "pull":
      for (const side of [-1, 1]) reachOut(m, pose, side, side * PULL_BAR.x, PULL_BAR.y, PULL_BAR.z, side, 0.1, -1);
      break;
    default:
  }
}

/** How far the chest leans over the gait's own lean when something is pushed. */
const PUSH_LEAN = 0.1;

/** One pose of a walk: `phase` 0 up to 1, the left foot lands at 0 and the right at a half. */
export function walkPose(m: FigureMeasures, gait: FigureGait, phase: number, style: Style, pose: Pose): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const turn = TAU * phase;
  // A walk is lowest just after a landing and highest over the standing leg; a trot is highest in the air.
  pose[hips + TY] = -gait.hipDrop + gait.bob * Math.cos(2 * (turn - gait.bobPeak * TAU));
  // Over the left leg (at -x) while it stands.
  pose[hips + TX] = -gait.sway * Math.sin(turn - 0.05 * TAU);
  for (const side of [-1, 1]) {
    const p = (phase + (side < 0 ? 0 : 0.5)) % 1;
    footAt(m, gait, p);
    placeLeg(m, pose, side, side * m.legApart * 0.72, foot.y, foot.z, foot.pitch);
  }
  const chest = CHEST * POSE_STRIDE;
  const head = HEAD * POSE_STRIDE;
  const lean = gait.lean + (style === "push" || style === "pull" ? PUSH_LEAN : 0);
  // The right shoulder comes forward with the left leg.
  const twist = style === "push" || style === "pull" ? 0 : -gait.twist * Math.cos(turn);
  pose[chest + RX] = lean + 0.012 * Math.cos(2 * turn);
  pose[chest + RY] = twist;
  pose[chest + RZ] = style === "push" ? 0 : 0.02 * Math.sin(turn);
  pose[head + RX] = -lean * 0.7;
  pose[head + RY] = -twist * 0.7;
  // The arms a little behind the legs, as loose things are.
  const armTurn = turn - 0.04 * TAU;
  for (const side of [-1, 1]) {
    const forward = -side * Math.cos(armTurn);
    setArm(pose, side, -gait.armSwing * forward + 0.05, 0.07, gait.elbow + gait.elbowFront * Math.max(0, forward));
  }
  carryArms(m, pose, style, Math.cos(2 * turn - 0.3), Math.cos(armTurn));
}

/** Both feet where they stand, a little apart, whatever the hips do. */
function plantFeet(m: FigureMeasures, pose: Pose, apart = 0): void {
  placeLeg(m, pose, -1, -m.legApart * 1.1, m.ankle, apart, 0);
  placeLeg(m, pose, 1, m.legApart * 1.1, m.ankle, -apart, 0);
}

/** Standing: the weight goes from one leg to the other and the chest breathes. `t` 0 up to 1. */
export function standPose(m: FigureMeasures, t: number, style: Style, pose: Pose): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const chest = CHEST * POSE_STRIDE;
  const head = HEAD * POSE_STRIDE;
  const shift = Math.sin(TAU * t);
  pose[hips + TX] = 0.014 * shift;
  pose[hips + TY] = -0.006 - 0.003 * Math.cos(2 * TAU * t);
  plantFeet(m, pose, 0.012);
  pose[chest + RX] = 0.02 + 0.012 * Math.sin(2 * TAU * t);
  pose[chest + RZ] = -0.03 * shift;
  pose[head + RZ] = 0.02 * shift;
  pose[head + RY] = 0.12 * Math.sin(TAU * t + 1);
  for (const side of [-1, 1]) setArm(pose, side, 0.04, 0.07 + 0.01 * shift * side, 0.14);
  carryArms(m, pose, style, 0, 0);
  if (style === "push") {
    // A rest at the cart: one hand keeps it, the other wipes the brow now and then.
    const wipe = smooth((t - 0.2) / 0.15) - smooth((t - 0.7) / 0.15);
    const at = (from: number, to: number): number => from + (to - from) * wipe;
    reachArm(m, pose, -1, at(-HANDLE.x, -0.08), at(HANDLE.y, 0.86), at(HANDLE.z, 0.17), -1, -0.4, 0.2);
  }
}

/**
 * The watch: the staff stands on the ground, the free hand shades the eyes and the head goes
 * slowly from one side to the other, with a stop at each end. `t` 0 up to 1.
 */
export function watchPose(m: FigureMeasures, t: number, pose: Pose): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const chest = CHEST * POSE_STRIDE;
  const head = HEAD * POSE_STRIDE;
  // Left, hold, right, hold.
  const look = t < 0.5 ? smooth((t - 0.05) / 0.3) * 2 - 1 : 1 - smooth((t - 0.55) / 0.3) * 2;
  pose[hips + TX] = 0.012 * look;
  pose[hips + TY] = -0.008 - 0.002 * Math.cos(2 * TAU * t);
  plantFeet(m, pose, 0.02);
  pose[chest + RY] = 0.22 * look;
  pose[chest + RX] = 0.015 * Math.sin(2 * TAU * t);
  pose[head + RY] = 0.5 * look;
  pose[head + RX] = -0.06;
  // The left hand shades the eyes and goes with the head; the elbow points out and down.
  const turned = 0.28 * look;
  const browX = -0.09;
  const browZ = 0.17;
  reachArm(m, pose, -1, browX * Math.cos(turned) + browZ * Math.sin(turned), 0.865, -browX * Math.sin(turned) + browZ * Math.cos(turned), -1, -0.5, 0.5);
  // The staff hand, out to the side and forward: the staff itself stands still on the ground.
  reachArm(m, pose, 1, 0.27, 0.51, 0.15, 0.5, -1, -0.2);
}

/** How deep a carrier has stooped, 0 (upright) to 1 (the jars stand on the ground). `t` 0 up to 1. */
export function stoopDepth(t: number): number {
  return t < 0.5 ? smooth((t - 0.08) / 0.2) : 1 - smooth((t - 0.6) / 0.22);
}

/** Setting the load down and taking it up again: the knees and the back bend, the feet stay. */
export function setDownPose(m: FigureMeasures, t: number, pose: Pose): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const depth = stoopDepth(t);
  pose[hips + TY] = -0.006 - 0.125 * depth;
  pose[hips + TZ] = -0.05 * depth;
  plantFeet(m, pose, 0.03);
  pose[CHEST * POSE_STRIDE + RX] = 0.03 + 0.42 * depth;
  pose[HEAD * POSE_STRIDE + RX] = -0.3 * depth;
  armsOnYoke(m, pose);
}

/** At the water's edge with a jar in both arms: down to the water, a while there, and up again. */
export function dipPose(m: FigureMeasures, t: number, pose: Pose): void {
  standPose(m, t, "arms", pose);
  const hips = HIPS * POSE_STRIDE;
  const depth = stoopDepth(t);
  pose[hips + TY] = -0.006 - 0.12 * depth;
  pose[hips + TZ] = -0.06 * depth;
  plantFeet(m, pose, 0.03);
  pose[CHEST * POSE_STRIDE + RX] = 0.02 + 0.75 * depth;
  pose[HEAD * POSE_STRIDE + RX] = -0.25 * depth;
}

/** Serving from the tray: the left arm holds it, the right hand takes something up and hands it over with a bow. */
export function servePose(m: FigureMeasures, t: number, pose: Pose): void {
  standPose(m, t, "tray", pose);
  const take = smooth((t - 0.1) / 0.15) - smooth((t - 0.8) / 0.15);
  const give = smooth((t - 0.32) / 0.16) - smooth((t - 0.6) / 0.16);
  pose[CHEST * POSE_STRIDE + RX] = 0.02 + 0.1 * give;
  pose[HEAD * POSE_STRIDE + RX] = 0.16 * take - 0.2 * give;
  pose[HEAD * POSE_STRIDE + RY] = 0;
  const at = (rest: number, taking: number, giving: number): number => rest + (taking - rest) * take + (giving - taking) * give * take;
  reachArm(m, pose, 1, at(0.21, 0.12, 0.3), at(TRAY.y - 0.01, 0.52, 0.6), at(0.19, 0.23, 0.26), 1, -0.8, -0.2);
}

/** A talk: one hand speaks, the head nods and turns. */
export function talkPose(m: FigureMeasures, t: number, pose: Pose): void {
  standPose(m, t, "free", pose);
  const speak = smooth(t / 0.12) - smooth((t - 0.6) / 0.14);
  const beat = Math.sin(TAU * 3 * t);
  pose[HEAD * POSE_STRIDE + RX] = 0.07 * Math.sin(TAU * 2 * t) * (1 - 0.6 * speak);
  pose[HEAD * POSE_STRIDE + RY] = 0.1 * Math.sin(TAU * t);
  pose[CHEST * POSE_STRIDE + RX] = 0.02 + 0.04 * speak;
  const at = (from: number, to: number): number => from + (to - from) * speak;
  reachArm(m, pose, 1, at(0.225, 0.25 + 0.03 * beat), at(0.37, 0.55 + 0.045 * beat), at(0.035, 0.21), 0.8, -1, -0.3);
  reachArm(m, pose, -1, at(-0.225, -0.19), at(0.37, 0.46), at(0.035, 0.16), -0.8, -1, -0.3);
}

/** Stands upright with the lamp before the coat in both hands; once in the loop it is lifted beside the face, held there, and lowered: the greeting of the Ilmeshta. */
export function lampPose(m: FigureMeasures, t: number, pose: Pose): void {
  standPose(m, t, "free", pose);
  const lift = smooth((t - 0.3) / 0.16) - smooth((t - 0.66) / 0.18);
  const at = (from: number, to: number): number => from + (to - from) * lift;
  pose[HEAD * POSE_STRIDE + RX] = -0.05 * lift;
  pose[HEAD * POSE_STRIDE + RY] = (pose[HEAD * POSE_STRIDE + RY] ?? 0) * (1 - lift);
  reachArm(m, pose, 1, at(0.035, 0.27), at(0.45, 0.865), at(0.225, 0.16), 1, at(-0.7, -0.5), at(-0.2, 0.3));
  reachArm(m, pose, -1, at(-0.035, -0.1), at(0.45, 0.4), at(0.225, 0.2), -1, -0.7, -0.2);
}

/** The greeting of the Dorruvan: a closed hand comes up, is held out and turned over, and in it lies a seed that has begun to grow. */
export function seedPose(m: FigureMeasures, t: number, pose: Pose): void {
  standPose(m, t, "free", pose);
  const out = smooth((t - 0.12) / 0.2) - smooth((t - 0.72) / 0.18);
  const at = (from: number, to: number): number => from + (to - from) * out;
  pose[CHEST * POSE_STRIDE + RX] = 0.02 + 0.06 * out;
  pose[HEAD * POSE_STRIDE + RX] = 0.1 * (smooth((t - 0.1) / 0.1) - smooth((t - 0.34) / 0.1));
  reachArm(m, pose, 1, at(0.16, 0.13), at(0.45, 0.54), at(0.15, 0.27), 1, -0.9, -0.2);
}

/** Leaning over the bed of the cart to look at what grows there: down, a hand among the leaves, and up again for a moment. */
export function tendPose(m: FigureMeasures, t: number, pose: Pose): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const down = 1 - 0.75 * (smooth((t - 0.7) / 0.12) - smooth((t - 0.86) / 0.12));
  pose[hips + TY] = -0.012 - 0.03 * down;
  pose[hips + TZ] = -0.05 * down;
  plantFeet(m, pose, 0.03);
  const stir = Math.sin(TAU * 3 * t) * down;
  pose[CHEST * POSE_STRIDE + RX] = 0.04 + 0.42 * down;
  pose[HEAD * POSE_STRIDE + RX] = -0.12 * down;
  pose[HEAD * POSE_STRIDE + RY] = 0.22 * Math.sin(TAU * t);
  reachOut(m, pose, -1, -HANDLE.x, HANDLE.y + 0.02, HANDLE.z, -1, -0.2, -0.9);
  reachOut(m, pose, 1, 0.12 + 0.04 * stir, 0.44 + 0.015 * Math.cos(TAU * 3 * t), 0.27 + 0.03 * stir, 1, -0.2, -0.6);
}

/** The greeting of the Berrolum: the cup is held out with one hand, and taken back. */
export function offerPose(m: FigureMeasures, t: number, pose: Pose): void {
  standPose(m, t, "free", pose);
  const out = smooth((t - 0.2) / 0.16) - smooth((t - 0.68) / 0.16);
  const at = (from: number, to: number): number => from + (to - from) * out;
  pose[CHEST * POSE_STRIDE + RX] = 0.02 + 0.05 * out;
  reachArm(m, pose, 1, at(0.1, 0.16), at(0.5, 0.575), at(0.22, 0.285), 0.25, -1, 0);
}

/** Squatting with a cup: it is filled low before the feet, brought to the mouth, tasted, and thought about. */
export function tastePose(m: FigureMeasures, t: number, pose: Pose): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const mouth = smooth((t - 0.3) / 0.16) - smooth((t - 0.74) / 0.18);
  pose[hips + TY] = -0.145 + 0.004 * Math.sin(TAU * 2 * t);
  pose[hips + TZ] = -0.075;
  plantFeet(m, pose, 0.045);
  pose[CHEST * POSE_STRIDE + RX] = 0.34 - 0.2 * mouth;
  pose[HEAD * POSE_STRIDE + RX] = -0.1 - 0.16 * mouth;
  pose[HEAD * POSE_STRIDE + RY] = 0.2 * (smooth((t - 0.5) / 0.08) - smooth((t - 0.66) / 0.08));
  const at = (from: number, to: number): number => from + (to - from) * mouth;
  reachOut(m, pose, 1, at(0.15, 0.09), at(0.27, 0.55), at(0.24, 0.2), 1, -0.5, -0.3);
  reachOut(m, pose, -1, -0.14, 0.3, 0.17, -1, -0.3, -0.4);
}

/** Sitting on a low seat, both hands on the stick before the knees; the head goes slowly from one side of the street to the other. */
export function sitPose(m: FigureMeasures, t: number, pose: Pose): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const breath = Math.sin(TAU * 2 * t);
  pose[hips + TY] = SEAT.y - m.hip;
  pose[hips + TZ] = SEAT.z;
  plantFeet(m, pose, 0.02);
  pose[CHEST * POSE_STRIDE + RX] = 0.16 + 0.012 * breath;
  pose[HEAD * POSE_STRIDE + RX] = -0.1;
  pose[HEAD * POSE_STRIDE + RY] = 0.42 * Math.sin(TAU * t);
  reachOut(m, pose, 1, STICK_HAND.x, STICK_HAND.y, STICK_HAND.z, 1, -0.8, -0.2);
  reachOut(m, pose, -1, STICK_HAND.x - 0.07, STICK_HAND.y - 0.02, STICK_HAND.z - 0.01, -1, -0.8, -0.2);
}

/** Where the hips of somebody who sits are, and the hands on their stick, in the frame of the feet. */
export const SEAT = { y: 0.255, z: -0.15 } as const;
const STICK_HAND = { x: 0.035, y: 0.4, z: 0.075 } as const;

/** A tool at work. The hoe: the angle of its handle from the upright, and the place of the blade's foot. */
export interface Tool {
  tilt: number;
  y: number;
  z: number;
  /** For a tool in the right hand alone, whose place is the hand's: its turns about its handle, down and to the right. */
  hand: { roll: number; pitch: number; yaw: number } | null;
}

/** The angle at which the kit's hoe at work is modelled (`work_hoe`: tilt 35 degrees). */
export const HOE_TILT = (35 * Math.PI) / 180;
const GRIP = 0.545;
const GRIP_UPPER = 0.72;

/** Hoeing: up slowly, down fast, a short pull through the soil. Writes the tool as well. */
export function hoePose(m: FigureMeasures, t: number, pose: Pose, tool: Tool): void {
  pose.fill(0);
  // 1 with the hoe up, 0 with the blade in the soil.
  const up = smooth((t - 0.18) / 0.4) - (t > 0.66 ? smooth((t - 0.66) / 0.14) : 0);
  const pull = smooth((t - 0.8) / 0.2) - smooth(t / 0.18);
  const hips = HIPS * POSE_STRIDE;
  pose[hips + TY] = -0.035 - 0.015 * (1 - up);
  pose[hips + TZ] = -0.02;
  placeLeg(m, pose, -1, -m.legApart * 1.2, m.ankle, 0.12, 0);
  placeLeg(m, pose, 1, m.legApart * 1.2, m.ankle, -0.1, 0);
  pose[CHEST * POSE_STRIDE + RX] = 0.42 - 0.3 * up;
  pose[HEAD * POSE_STRIDE + RX] = -0.12 + 0.1 * up;
  tool.tilt = 0.6 + 0.7 * up;
  const handY = 0.45 + 0.13 * up;
  const handZ = 0.22 - 0.035 * Math.max(0, pull);
  const sin = Math.sin(tool.tilt);
  const cos = Math.cos(tool.tilt);
  tool.y = Math.max(0, handY - GRIP * cos);
  tool.z = handZ + GRIP * sin;
  // Both hands on the handle, the right one lower.
  reachOut(m, pose, 1, 0.05, tool.y + GRIP * cos, tool.z - GRIP * sin, 1, -0.6, -0.2);
  reachOut(m, pose, -1, -0.02, tool.y + GRIP_UPPER * cos, tool.z - GRIP_UPPER * sin, -1, -0.6, -0.2);
}

/** One number of a loop by some of its moments: [time, value], rising in time, smooth between two and from the last to the first. */
function track(t: number, keys: readonly (readonly [number, number])[]): number {
  const first = keys[0] ?? [0, 0];
  const last = keys[keys.length - 1] ?? first;
  let from: readonly [number, number] = [last[0] - 1, last[1]];
  for (const to of [...keys, [first[0] + 1, first[1]] as const]) {
    if (t < to[0]) return from[1] + (to[1] - from[1]) * smooth((t - from[0]) / (to[0] - from[0]));
    from = to;
  }
  return from[1];
}

/**
 * Reaping: bent over the edge of the grain, the left hand gathers stalks and the right one draws
 * the sickle through them to the body, twice; then the back comes up, the handful is laid down at
 * the left, and the next is reached for. The feet stand. Writes the sickle as well.
 */
export function reapPose(m: FigureMeasures, t: number, pose: Pose, tool: Tool): void {
  pose.fill(0);
  const hips = HIPS * POSE_STRIDE;
  const chest = CHEST * POSE_STRIDE;
  const head = HEAD * POSE_STRIDE;
  const lean = track(t, [[0.1, 0.95], [0.24, 0.84], [0.4, 0.95], [0.54, 0.82], [0.7, 0.32], [0.8, 0.5], [0.9, 0.68]]);
  // The knees give as the back bends, and the weight stays over the feet.
  pose[hips + TY] = -0.012 - 0.09 * lean;
  pose[hips + TZ] = -0.055 * lean;
  pose[hips + TX] = track(t, [[0.1, 0.01], [0.54, 0.012], [0.78, -0.03]]);
  plantFeet(m, pose, 0.07);
  pose[chest + RX] = lean;
  pose[chest + RY] = track(t, [[0.1, -0.12], [0.24, 0.1], [0.4, -0.1], [0.54, 0.1], [0.78, -0.55]]);
  // The face stays up: seen from above, a hat would hide all of somebody who bends over with it.
  pose[head + RX] = -0.78 * lean + track(t, [[0.1, 0], [0.54, 0], [0.74, 0.2]]);
  const right = (axis: 0 | 1 | 2): number => track(t, RIGHT_HAND.map(([at, ...point]) => [at, point[axis]] as const));
  const left = (axis: 0 | 1 | 2): number => track(t, LEFT_HAND.map(([at, ...point]) => [at, point[axis]] as const));
  reachOut(m, pose, 1, right(0), right(1), right(2), 1, 0.2, -0.5);
  reachOut(m, pose, -1, left(0), left(1), left(2), -1, 0.1, -0.4);
  // The blade lies level, its hollow to the left, and turns inwards as it is drawn.
  tool.hand = {
    roll: track(t, [[0.1, 0], [0.54, 0], [0.72, 0.4]]),
    pitch: track(t, [[0.1, 0.05], [0.54, 0.05], [0.72, 0.5]]),
    yaw: track(t, [[0.1, 0.25], [0.24, -0.75], [0.4, 0.2], [0.54, -0.8], [0.72, 0]]),
  };
}

/** Where the hands of a reaper are at some moments of the loop: time, then the place in the frame of the feet. */
const RIGHT_HAND: readonly (readonly [number, number, number, number])[] = [
  [0.1, 0.25, 0.22, 0.35], [0.24, 0.07, 0.22, 0.22], [0.4, 0.21, 0.22, 0.35], [0.54, 0.03, 0.23, 0.2], [0.72, 0.25, 0.36, 0.14],
];
const LEFT_HAND: readonly (readonly [number, number, number, number])[] = [
  [0.1, -0.05, 0.28, 0.35], [0.24, -0.08, 0.28, 0.28], [0.4, -0.02, 0.28, 0.35], [0.54, -0.07, 0.3, 0.27], [0.69, -0.22, 0.43, 0.18], [0.8, -0.27, 0.22, 0.12],
];
