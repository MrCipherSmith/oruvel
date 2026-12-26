// What goes behind the guests from far lands (pure; docs/design/far-guests.md): the woolly animal of the Ilmeshta,
// the goats of the Berrolum, and the cart of the Dorruvan with what grows on it. All three are laid out here by code,
// after the project's own sheet alone; no picture, scan or model of an animal was measured, traced or converted.
//
// The two animals stand on the bones of the pack donkey (`donkeyBody.ts`), so that they walk with
// its four beats, but their bodies are their own. The woolly one is a loaf of hair that hangs to the
// knees, with the head low before it; the goat is narrow, high on its legs, with two straight horns.
// The cart has a rig of its own of as many bones, of which two are used: the bed, and the axle with both wheels.
//
// Lengths are heights of an adult at the size 1; it faces +z and stands at 0.

import { slotHex } from "../look.js";
import { bent, Builder, only, ring, type Point, type RingVertex, type SkinnedGeometry, type Weight } from "./builder.js";
import { BODY, DONKEY_LEGS, EAR, hoop, LEG_KNEE, LEGS, MUZZLE, NECK, TAIL } from "./donkeyBody.js";
import { between, held, legLength, reach } from "./donkeyGait.js";
import { youngTree, type TreeColors } from "./guestTree.js";
import { POSE_STRIDE, RX, RY, RZ, TX, TY, type Pose, type Rig } from "./rig.js";

const TAU = Math.PI * 2;
const trunk = only(BODY);
const at = (x: number, y: number, z: number, weight: Weight): RingVertex => ({ at: [x, y, z], weight });
const aside = (corners: readonly RingVertex[], dx: number): RingVertex[] => bent(corners, (x, y, z) => [x + dx, y, z]);

/** Four legs over the bones of the donkey's: how far out they stand, how thick they are, and their colours. */
function legs(b: Builder, out: number, thick: number, hair: string, hoof: string, simple: boolean): void {
  DONKEY_LEGS.forEach(({ side, z }, i) => {
    const [upper, lower] = [LEGS + i * 2, LEGS + i * 2 + 1];
    const part = (y: number, dz: number, r: number, weight: Weight): RingVertex[] => ring(simple ? 3 : 5, side * out, y, dz, r * thick, r * thick * 1.1, weight);
    const foot = part(0.055, z[2], 0.03, only(lower));
    const sole = part(0, z[2] + 0.004, 0.038, only(lower));
    const group = b.group();
    const knee = part(LEG_KNEE, z[1], 0.036, [upper, lower, 0.5]);
    b.sleeve(part(0.43, z[0], 0.056, only(upper)), knee, () => "cloth", group);
    b.sleeve(knee, simple ? sole : foot, () => hair, group);
    if (simple) return;
    b.sleeve(foot, sole, () => hoof, 0);
    b.lid(sole, hoof, false, 0);
  });
}

// ------------------------------------------------------------------ the woolly animal

/** Under the chin, where its rope is tied. */
export const WOOLLY_CHIN: Point = [0, 0.4, 0.63];

export function woollyBody(simple: boolean): SkinnedGeometry {
  const b = new Builder();
  const [pale, dark, frame, horn, light, edge] = [slotHex("lime_wash_shade"), slotHex("hair_dark"), slotHex("hair_dark"), slotHex("crop_gold"), slotHex("lime_wash"), slotHex("reed_dry")];
  legs(b, 0.12, 1.5, "cloth-dim", dark, simple);

  // ---- The hair: a loaf, high over the shoulders, its sides nearly upright.
  const sides = simple ? 6 : 8;
  const loaf = [
    hoop(sides, 0.5, 0.4, 0, 0.13, 0.14, trunk, 1.4),
    hoop(sides, 0.5, 0.29, 0, 0.222, 0.225, trunk, 1.5),
    ...(simple ? [] : [hoop(sides, 0.485, 0.02, 0, 0.25, 0.212, trunk, 1.6)]),
    hoop(sides, 0.47, -0.28, 0, 0.238, 0.208, trunk, 1.5),
    hoop(sides, 0.47, -0.41, 0, 0.14, 0.14, trunk, 1.4),
  ];
  const coat = b.group();
  for (let i = 0; i + 1 < loaf.length; i++) b.sleeve(loaf[i] ?? [], loaf[i + 1] ?? [], () => "cloth", coat);
  b.lid(loaf[0] ?? [], "cloth", true, coat);
  b.lid(loaf.at(-1) ?? [], "cloth", false, coat);
  // Two rounds of long locks, the lower one down to the knees, each with a ragged edge.
  const skirt = (y: number, wide: number, long: number, ragged: number): RingVertex[] => {
    let i = 0;
    return bent(ring(simple ? 8 : 14, 0, y, -0.005, wide, long, trunk, 1.7), (x, height, z) => [x, height - (i++ % 2 === 0 ? ragged : 0), z]);
  };
  b.sleeve(skirt(0.5, 0.236, 0.375, 0), skirt(0.32, 0.272, 0.415, 0.05), () => "cloth", -1);
  b.sleeve(skirt(0.36, 0.252, 0.392, 0), skirt(0.19, 0.27, 0.41, 0.065), () => "cloth-dim", -1);
  b.lid(skirt(0.24, 0.255, 0.395, 0), "cloth-dim", false, 0);

  // ---- The head: carried low before the chest, broad, a mop of hair over the brow down to the eyes.
  const throat = simple ? 5 : 7;
  const neck = b.group();
  b.sleeve(hoop(throat, 0.53, 0.5, 0.35, 0.125, 0.12, [NECK, MUZZLE, 0.5]), hoop(throat, 0.53, 0.32, 0.2, 0.185, 0.18, [BODY, NECK, 0.4]), () => "cloth", neck);
  const head = only(MUZZLE);
  const down = -0.5;
  const skull = [
    hoop(throat, 0.365, 0.735, down, 0.052, 0.05, head, 1.4),
    hoop(throat, 0.395, 0.69, down, 0.072, 0.066, head, 1.4),
    hoop(throat, 0.45, 0.6, down, 0.084, 0.09, head, 1.4),
    hoop(throat, 0.52, 0.47, down, 0.1, 0.11, head, 1.4),
  ];
  for (let i = 0; i + 1 < skull.length; i++) b.sleeve(skull[i] ?? [], skull[i + 1] ?? [], () => (i === 0 ? pale : "cloth-dim"), i === 0 ? 0 : neck);
  b.lid(skull[0] ?? [], pale, true, 0);
  const mop = (y: number, z: number, r: number): RingVertex[] => ring(simple ? 5 : 7, 0, y, z, r, r * 0.92, head, 1.2);
  const [crown, brow, fringe] = [mop(0.69, 0.5, 0.05), mop(0.62, 0.52, 0.125), mop(0.525, 0.545, 0.128)];
  b.lid(crown, "cloth", true, 0);
  b.sleeve(crown, brow, () => "cloth", -1);
  b.sleeve(brow, fringe, () => "cloth", -1);
  b.lid(fringe, "cloth-dim", false, 0);
  // Short ears that hang to the sides.
  for (const side of [-1, 1] as const) {
    const bone = only(side < 0 ? EAR : MUZZLE);
    const leaf = [at(side * 0.1, 0.62, 0.5, bone), at(side * 0.175, 0.6, 0.485, bone), at(side * 0.195, 0.535, 0.49, bone), at(side * 0.12, 0.55, 0.51, bone)];
    b.faceToward(leaf, [side * 0.3, 0.5, 1], "cloth-dim", 0);
    b.faceToward(leaf, [-side * 0.3, -0.5, -1], "cloth-dim", 0);
  }
  if (!simple) for (const side of [-1, 1] as const) b.block([side * 0.08 - 0.009, 0.475, 0.615], [side * 0.08 + 0.009, 0.505, 0.64], dark, head);
  const tail = (y: number, z: number, r: number): RingVertex[] => ring(simple ? 3 : 5, 0, y, z, r, r, only(TAIL));
  b.sleeve(tail(0.56, -0.4, 0.045), tail(0.27, -0.47, 0.06), () => "cloth-dim", b.group());
  b.lid(tail(0.27, -0.47, 0.06), "cloth-dim", false, 0);

  // ---- The cloth over its back in the colour of the coats, with a pale edge, and a lamp on each side, larger than those the people carry.
  const across: readonly (readonly [number, number])[] = [[-0.29, 0.36], [-0.262, 0.62], [-0.13, 0.722], [0.13, 0.722], [0.262, 0.62], [0.29, 0.36]];
  const strip = (from: number, to: number, color: string): void => {
    const group = b.group();
    for (let i = 0; i + 1 < across.length; i++) {
      const [p, q] = [across[i] ?? [0, 0], across[i + 1] ?? [0, 0]];
      b.faceToward([at(p[0], p[1], from, trunk), at(p[0], p[1], to, trunk), at(q[0], q[1], to, trunk), at(q[0], q[1], from, trunk)], [(p[0] + q[0]) * 3, 1, 0], color, group);
    }
  };
  strip(-0.2, 0.18, "accent");
  strip(-0.25, -0.2, edge);
  strip(0.18, 0.23, edge);
  for (const side of [-1, 1] as const) {
    const level = (y: number, r: number): RingVertex[] => ring(simple ? 4 : 6, side * 0.375, y, -0.01, r, r, trunk);
    const [peak, lid, top, high, low, foot, end] = [level(0.655, 0.03), level(0.6, 0.105), level(0.59, 0.084), level(0.545, 0.09), level(0.455, 0.09), level(0.41, 0.084), level(0.375, 0.1)];
    b.lid(peak, frame, true, 0);
    b.sleeve(peak, lid, () => frame, 0);
    if (simple) b.sleeve(top, foot, () => horn, 0);
    else {
      b.sleeve(top, high, () => horn, 0);
      b.sleeve(high, low, () => light, 0);
      b.sleeve(low, foot, () => horn, 0);
    }
    b.sleeve(foot, end, () => frame, 0);
    b.lid(end, frame, false, 0);
  }
  return b.build();
}

/** Lying with its legs folded under it, chewing: `t` of the loop. The hair spreads on the ground. */
export function woollyRest(t: number, pose: Pose): void {
  pose.fill(0);
  const drop = -0.2;
  DONKEY_LEGS.forEach(({ fore, z }, leg) => {
    reach(pose, leg, 0.455 + drop, 0.03, z[2] + (fore ? -0.03 : 0.06));
  });
  const breath = Math.sin(TAU * 2 * t);
  pose[BODY * POSE_STRIDE + TY] = drop + 0.004 * breath;
  pose[NECK * POSE_STRIDE + RX] = -0.16 + 0.03 * breath;
  pose[NECK * POSE_STRIDE + RY] = 0.3 * Math.sin(TAU * t);
  pose[MUZZLE * POSE_STRIDE + RX] = 0.06 + 0.05 * Math.sin(TAU * 4 * t);
  pose[EAR * POSE_STRIDE + RZ] = -0.5 * between(t, 0.55, 0.75);
}

// ------------------------------------------------------------------ the goat

export function goatBody(skins: boolean, simple: boolean): SkinnedGeometry {
  const b = new Builder();
  const [dark, horn, skin, tie, pale] = [slotHex("hair_dark"), slotHex("soil_wet"), slotHex("wood_warm"), slotHex("lime_wash"), slotHex("lime_wash_shade")];
  legs(b, 0.062, 0.82, "cloth-dim", dark, simple);
  const sides = simple ? 5 : 7;
  const barrel = [
    hoop(sides, 0.52, 0.31, 0, 0.055, 0.075, trunk),
    hoop(sides, 0.5, 0.22, 0, 0.088, 0.115, trunk),
    hoop(sides, 0.495, -0.2, 0, 0.096, 0.112, trunk),
    hoop(sides, 0.53, -0.34, 0, 0.058, 0.066, trunk),
  ];
  const coat = b.group();
  for (let i = 0; i + 1 < barrel.length; i++) b.sleeve(barrel[i] ?? [], barrel[i + 1] ?? [], () => "cloth", coat);
  b.lid(barrel[0] ?? [], "cloth", true, coat);
  b.lid(barrel.at(-1) ?? [], "cloth", false, coat);
  // A neck held high, a short wedge of a head.
  const throat = simple ? 4 : 6;
  b.sleeve(hoop(throat, 0.79, 0.41, 1.05, 0.045, 0.058, [NECK, MUZZLE, 0.5]), hoop(throat, 0.53, 0.24, 0.8, 0.066, 0.092, [BODY, NECK, 0.35]), () => "cloth", b.group());
  const head = only(MUZZLE);
  const skull = [hoop(throat, 0.7, 0.605, -0.6, 0.034, 0.036, head), hoop(throat, 0.725, 0.565, -0.6, 0.044, 0.046, head), hoop(throat, 0.8, 0.44, -0.6, 0.062, 0.072, head, 1.3), hoop(throat, 0.825, 0.375, -0.6, 0.04, 0.05, head)];
  const face = b.group();
  b.sleeve(skull[0] ?? [], skull[1] ?? [], () => pale, 0);
  b.sleeve(skull[1] ?? [], skull[2] ?? [], () => "cloth", face);
  b.sleeve(skull[2] ?? [], skull[3] ?? [], () => "cloth", face);
  b.lid(skull[0] ?? [], pale, true, 0);
  b.lid(skull[3] ?? [], "cloth", false, face);
  for (const side of [-1, 1] as const) {
    // Straight horns, up and back; ears out to the sides; dark eyes.
    const root = (dx: number, dz: number): RingVertex => at(side * (0.03 + dx), 0.855, 0.415 + dz, head);
    const tip = at(side * 0.062, 1.06, 0.27, head);
    const foot = [root(-0.016, 0.018), root(0.016, 0.018), root(0, -0.022)];
    for (let i = 0; i < 3; i++) {
      const [p, q] = [foot[i], foot[(i + 1) % 3]];
      if (p && q) b.faceToward([p, q, tip], [p.at[0] + q.at[0] - side * 0.06, 0.02, p.at[2] + q.at[2] - 0.83], horn, 0);
    }
    const bone = only(side < 0 ? EAR : MUZZLE);
    const leaf = [at(side * 0.045, 0.835, 0.4, bone), at(side * 0.09, 0.85, 0.375, bone), at(side * 0.155, 0.815, 0.37, bone), at(side * 0.09, 0.805, 0.4, bone)];
    b.faceToward(leaf, [0, 0.7, 1], "cloth", 0);
    b.faceToward(leaf, [0, -0.7, -1], "cloth-dim", 0);
    if (!simple) b.block([side * 0.058 - 0.008, 0.785, 0.47], [side * 0.058 + 0.008, 0.81, 0.492], dark, head);
  }
  // A short tail, held up.
  const tail = [at(-0.028, 0.56, -0.345, only(TAIL)), at(0.028, 0.56, -0.345, only(TAIL)), at(0.018, 0.675, -0.42, only(TAIL)), at(-0.018, 0.675, -0.42, only(TAIL))];
  b.faceToward(tail, [0, 0.6, 1], "cloth", 0);
  b.faceToward(tail, [0, -0.6, -1], pale, 0);
  if (!skins) return b.build();

  // ---- A full skin of water on each flank, slack at its tied neck, which looks ahead and up, and the band that holds the two.
  for (const side of [-1, 1] as const) {
    const slice = (z: number, share: number, rise = 0): RingVertex[] => aside(hoop(simple ? 5 : 6, 0.475 + rise, z, 0, 0.088 * share, 0.125 * share, trunk, 1.1), side * 0.168);
    const [neck, shoulder, belly, end] = [slice(0.235, 0.24, 0.075), slice(0.13, 0.72, 0.02), slice(-0.05, 1), slice(-0.21, 0.46)];
    const full = b.group();
    b.sleeve(neck, shoulder, () => skin, full);
    b.sleeve(shoulder, belly, () => skin, full);
    b.sleeve(belly, end, () => skin, full);
    b.lid(neck, tie, true, 0);
    b.lid(end, skin, false, full);
  }
  b.block([-0.17, 0.592, -0.05], [0.17, 0.622, 0.03], tie, trunk, ["-y"]);
  return b.build();
}

/** The goat waiting, which it does not do well: it nibbles, throws up its head, stamps, looks to both sides. */
export function goatStand(t: number, pose: Pose): void {
  pose.fill(0);
  const stamp = between(t, 0.52, 0.6) + between(t, 0.61, 0.69);
  DONKEY_LEGS.forEach((spec, leg) => {
    const footZ = spec.z[2];
    const long = legLength(leg);
    const up = leg === 1 ? stamp : 0;
    reach(pose, leg, Math.sqrt(long * long - (footZ - spec.z[0]) ** 2), 0.09 * up, footZ + 0.05 * up);
  });
  const nibble = held(t, 0.08, 0.4, 0.08);
  const toss = between(t, 0.42, 0.52);
  const look = held(t, 0.54, 0.74, 0.05) - held(t, 0.78, 0.97, 0.05);
  pose[BODY * POSE_STRIDE + TY] = -0.004;
  pose[BODY * POSE_STRIDE + TX] = 0.006 * Math.sin(TAU * t);
  pose[NECK * POSE_STRIDE + RX] = 1.0 * nibble - 0.3 * toss;
  pose[NECK * POSE_STRIDE + RY] = 0.55 * look;
  pose[MUZZLE * POSE_STRIDE + RX] = 0.12 * nibble + 0.12 * Math.sin(TAU * 10 * t) * nibble - 0.3 * toss;
  pose[MUZZLE * POSE_STRIDE + RY] = 0.3 * look;
  pose[EAR * POSE_STRIDE + RZ] = 0.5 * between(t, 0.7, 0.8);
  pose[TAIL * POSE_STRIDE + RZ] = 0.55 * Math.sin(TAU * 8 * t) * (held(t, 0.05, 0.3, 0.05) + held(t, 0.75, 0.95, 0.05));
}

// ------------------------------------------------------------------ the cart

const WHEEL = { r: 0.25, x: 0.272, thick: 0.022, spokes: 6 } as const;
/** From the middle of the axle to the bar the first one draws it by, and to the rail the other one steers it by. */
export const CART_BAR = 0.92;
export const CART_RAIL = -0.42;
/** One loop of its clip is a turn of the wheels by one spoke: after it they look as before. */
export const CART_STRIDE = (WHEEL.r * TAU) / WHEEL.spokes;

export const cartRig = (): Rig => ({
  bones: Array.from({ length: 13 }, (_, i) => ({ name: i === 0 ? "bed" : i === 1 ? "axle" : `none.${String(i)}`, parent: -1, pivot: i === 1 ? ([0, WHEEL.r, 0] as const) : ([0, 0, 0] as const) })),
});

export function cartRoll(t: number, pose: Pose): void {
  pose.fill(0);
  pose[POSE_STRIDE + RX] = (TAU / WHEEL.spokes) * t;
}

export const treeColors = (): TreeColors => ({ trunk: slotHex("wood_dark"), leaf: slotHex("palm_green"), light: slotHex("reed_green"), deep: slotHex("palm_green_dark") });

export function seedCart(simple: boolean): SkinnedGeometry {
  const b = new Builder();
  const bed = only(0);
  const axle = only(1);
  const [wood, dark, soil, linen, leaf, light, bark] = [slotHex("wood_warm"), slotHex("wood_dark"), slotHex("soil_wet"), slotHex("linen_undyed"), slotHex("palm_green"), slotHex("reed_green"), slotHex("reed_dry")];
  // ---- The wheels: a rim, a hub, six spokes, all plain.
  const rims = simple ? 7 : 11;
  for (const side of [-1, 1] as const) {
    const circle = (r: number, dx: number): RingVertex[] => Array.from({ length: rims }, (_, i) => {
      const angle = (i / rims) * TAU;
      return at(side * WHEEL.x + dx, WHEEL.r + Math.cos(angle) * r, Math.sin(angle) * r, axle);
    });
    const [outer, inner] = [[circle(WHEEL.r, WHEEL.thick), circle(WHEEL.r, -WHEEL.thick)], [circle(WHEEL.r * 0.8, WHEEL.thick), circle(WHEEL.r * 0.8, -WHEEL.thick)]] as const;
    for (let i = 0; i < rims; i++) {
      const j = (i + 1) % rims;
      const quad = (p: readonly RingVertex[], q: readonly RingVertex[], out: Point, color: string): void => {
        const corners = [p[i], p[j], q[j], q[i]];
        if (corners.every((corner) => corner !== undefined)) b.faceToward(corners, out, color, 0);
      };
      const angle = ((i + 0.5) / rims) * TAU;
      quad(outer[0] ?? [], outer[1] ?? [], [0, Math.cos(angle), Math.sin(angle)], dark);
      quad(outer[0] ?? [], inner[0] ?? [], [1, 0, 0], wood);
      quad(outer[1] ?? [], inner[1] ?? [], [-1, 0, 0], wood);
    }
    for (let i = 0; i < WHEEL.spokes / 2; i++) {
      const angle = (i / WHEEL.spokes) * TAU;
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const [long, wide] = [WHEEL.r * 0.84, 0.021];
      for (const dx of [-0.012, 0.012]) {
        const corner = (along: number, off: number): RingVertex => at(side * WHEEL.x + dx, WHEEL.r + c * along - s * off, s * along + c * off, axle);
        b.faceToward([corner(-long, -wide), corner(-long, wide), corner(long, wide), corner(long, -wide)], [dx, 0, 0], wood, 0);
      }
    }
    if (simple) continue;
    const hub = (dx: number): RingVertex[] => bent(ring(6, 0, 0, 0, 0.05, 0.05, axle), (x, _, z) => [side * (WHEEL.x + dx), WHEEL.r + x, z * side]);
    b.sleeve(hub(0.05), hub(-0.04), () => dark, 0);
    b.lid(hub(0.05), dark, true, 0);
  }
  // ---- The bed with low sides, the two shafts with the bar before, the rail behind, a prop to stand on.
  b.block([-0.21, 0.315, -0.36], [0.21, 0.35, 0.32], wood, bed);
  for (const side of [-1, 1] as const) {
    const x = side * 0.212;
    b.block([x - 0.013, 0.35, -0.36], [x + 0.013, 0.415, 0.32], dark, bed, ["-y"]);
    b.block([x - 0.016, 0.33, 0.32], [x + 0.016, 0.362, CART_BAR], dark, bed, ["-z"]);
    b.block([x - 0.014, 0.32, CART_RAIL], [x + 0.014, 0.35, -0.36], dark, bed, ["+z"]);
  }
  b.block([-0.24, 0.355, CART_BAR - 0.018], [0.24, 0.39, CART_BAR + 0.018], wood, bed);
  b.block([-0.25, 0.345, CART_RAIL - 0.018], [0.25, 0.378, CART_RAIL + 0.018], wood, bed);
  if (!simple) b.block([-0.02, 0.02, 0.27], [0.02, 0.315, 0.31], dark, bed, ["+y"]);
  // ---- What it carries: young trees with their roots tied in cloth, two trays of seedlings, small tied bags of seeds.
  const tree = treeColors();
  for (const [x, z, tall] of simple ? ([[0, 0.18, 0.86]] as const) : ([[-0.09, 0.2, 0.9], [0.105, 0.11, 0.66]] as const)) {
    const ball = (y: number, r: number): RingVertex[] => ring(simple ? 4 : 5, x, y, z, r, r, bed);
    const cloth = b.group();
    b.sleeve(ball(0.47, 0.035), ball(0.41, 0.08), () => linen, cloth);
    b.sleeve(ball(0.41, 0.08), ball(0.35, 0.062), () => linen, cloth);
    youngTree(b, x, 0.46, z, tall, tree, bed, true);
  }
  for (const [i, x] of [-0.1, 0.1].entries()) {
    b.block([x - 0.09, 0.35, -0.23], [x + 0.09, 0.405, 0.02], bark, bed, ["-y", "+y"]);
    b.block([x - 0.082, 0.35, -0.222], [x + 0.082, 0.395, 0.012], soil, bed, ["-x", "+x", "-y", "-z", "+z"]);
    for (const [n, z] of (simple ? [-0.1] : [-0.18, -0.105, -0.03]).entries()) {
      // A row of seedlings: a ridge of leaves with a light top.
      const color = (n + i) % 2 === 0 ? leaf : light;
      const wide = simple ? 0.1 : 0.032;
      const [low, high] = [0.395, 0.475];
      const [p, q, r, s] = [at(x - 0.075, low, z, bed), at(x + 0.075, low, z, bed), at(x + 0.055, high, z + 0.008, bed), at(x - 0.055, high, z - 0.008, bed)];
      const shift = (v: RingVertex, dz: number): RingVertex => at(v.at[0], v.at[1], v.at[2] + dz, bed);
      b.faceToward([shift(p, wide), shift(q, wide), r, s], [0, 0.4, 1], color, 0);
      b.faceToward([shift(p, -wide), shift(q, -wide), r, s], [0, 0.4, -1], color, 0);
    }
  }
  for (const x of [-0.1, 0.1]) {
    const bag = (y: number, r: number): RingVertex[] => ring(simple ? 4 : 5, x, y, -0.3, r, r, bed);
    const full = b.group();
    if (!simple) b.sleeve(bag(0.5, 0.034), bag(0.47, 0.018), () => linen, 0);
    b.sleeve(bag(0.47, 0.018), bag(0.42, 0.066), () => linen, full);
    b.sleeve(bag(0.42, 0.066), bag(0.35, 0.05), () => linen, full);
    b.lid(bag(simple ? 0.47 : 0.5, simple ? 0.018 : 0.034), bark, true, 0);
  }
  return b.build();
}
