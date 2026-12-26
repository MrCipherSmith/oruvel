// The pack donkey (pure): an animal of this project's own design, made by code like the people
// and in their manner: sleeves laid round a skeleton, chunky, flat palette colours, the parts
// that say what it is (the ears, the long muzzle) larger than life. No picture, scan or model of
// an animal was measured, traced or converted.
//
// Its skeleton has as many bones as a person's. So its poses are rows of the same table, and the same
// material draws it: one mesh with a load, one without, each with a simple form.
//
// Lengths are in heights of an adult, so that it is as large beside its drover as it should be:
// the back at a little over half a man. It faces +z, its left side is at -x, the hooves stand at 0.
//
// The coat takes the first colour of the instance (the people's cloth), the blanket and the
// headstall the second (their accent).

import { bent, Builder, only, ring, type RingVertex, type SkinnedGeometry } from "./body.js";
import type { Rig } from "./rig.js";

export const BODY = 0;
export const NECK = 1;
export const MUZZLE = 2;
export const TAIL = 3;
export const EAR = 4;
/** The first of the four pairs of leg bones, upper and lower: left hind, left fore, right hind, right fore, the order in which they step. */
export const LEGS = 5;

export interface DonkeyLeg {
  /** -1 left, 1 right. */
  readonly side: -1 | 1;
  readonly fore: boolean;
  /** z of the joints at rest: under the trunk, the knee or the hock, the middle of the hoof. */
  readonly z: readonly [number, number, number];
}

const FORE: DonkeyLeg["z"] = [0.2, 0.208, 0.205];
const HIND: DonkeyLeg["z"] = [-0.235, -0.268, -0.25];
export const DONKEY_LEGS: readonly DonkeyLeg[] = [
  { side: -1, fore: false, z: HIND }, { side: -1, fore: true, z: FORE }, { side: 1, fore: false, z: HIND }, { side: 1, fore: true, z: FORE },
];
export const LEG_OUT = 0.082;
/** Heights of the joint in the trunk and of the knee; a leg slides up into the trunk as it passes under it. */
export const LEG_TOP = 0.455;
export const LEG_KNEE = 0.222;
export const HOOF_HALF = 0.04;

/** How far the animal reaches ahead of its middle, behind it and to a side: without a load, and with one. */
export const DONKEY_REACH = { ahead: 0.7, behind: 0.42, aside: 0.15, loaded: 0.27 } as const;
/** Where the lead is tied, under the chin, in the frame of the standing animal. */
export const DONKEY_CHIN: readonly [number, number, number] = [0, 0.655, 0.5];

export const donkeyRig = (): Rig => ({
  bones: [
    { name: "trunk", parent: -1, pivot: [0, 0.46, 0] },
    { name: "neck", parent: BODY, pivot: [0, 0.5, 0.24] },
    { name: "head", parent: NECK, pivot: [0, 0.76, 0.41] },
    { name: "tail", parent: BODY, pivot: [0, 0.555, -0.37] },
    { name: "ear.l", parent: MUZZLE, pivot: [-0.045, 0.81, 0.405] },
    ...DONKEY_LEGS.flatMap(({ side, fore, z }, i) => {
      const name = `${fore ? "fore" : "hind"}.${side < 0 ? "l" : "r"}`;
      return [
        { name: `upper_${name}`, parent: -1, pivot: [side * LEG_OUT, LEG_TOP, z[0]] as const },
        { name: `lower_${name}`, parent: LEGS + i * 2, pivot: [side * LEG_OUT, LEG_KNEE, z[1]] as const },
      ];
    }),
  ],
});

/** The colours that are the same on every donkey, as "#rrggbb" from the palette. */
export interface DonkeyColors {
  /** The sacks of the other load, and the cord they are tied with. */
  readonly sack: string;
  readonly tie: string;
  /** Mane, tuft, tips of the ears. */
  readonly dark: string;
  /** Muzzle, belly, the inside of the ears. */
  readonly pale: string;
  readonly hoof: string;
  readonly eye: string;
  readonly basket: string;
  readonly rim: string;
  readonly jar: string;
  readonly stopper: string;
  /** The pots of the third load: fired clay, and the dark inside that their mouths show. */
  readonly pot: string;
  readonly mouth: string;
  /** The lamp of horn: its pane and its frame. */
  readonly horn: string;
  readonly frame: string;
  /** The skins of water. */
  readonly skin: string;
}

type Weight = readonly [number, number, number];
type Point = readonly [number, number, number];

/** An upright hoop about (0, y, z): its corners run from the top over the right side. `pitch` leans the way it looks up from +z. */
function hoop(sides: number, y: number, z: number, pitch: number, rx: number, ry: number, weight: Weight, square = 1.25): RingVertex[] {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  // A level ring stood on end: its back is the top. The turn keeps the order of the corners.
  return bent(ring(sides, 0, 0, 0, rx, ry, weight, square), (x, _, back) => [x, y - back * c, z + back * s]);
}

/** What it carries: jars in two baskets, sacks, pots in slings, a lamp on each side, or skins of water. */
export type DonkeyLoad = "jars" | "sacks" | "pots" | "lamps" | "skins";
/** Whoever carries these is no donkey: placeholders for the animals of the guests from far lands (D_far_guests), told by short ears. */
const SHORT_EARS: readonly (DonkeyLoad | null)[] = ["lamps", "skins"];
const SHORT = 0.45;

/** The animal. `simple` is the form for the far zoom steps: about half of the triangles, the same outline. */
export function donkeyBody(colors: DonkeyColors, carried: DonkeyLoad | null, simple: boolean): SkinnedGeometry {
  const b = new Builder();
  const all = (color: string) => (): string => color;
  const loft = (rings: readonly (readonly RingVertex[])[], colorOf: (band: number, side: number) => string, group = b.group()): void => {
    for (let i = 0; i + 1 < rings.length; i++) b.sleeve(rings[i] ?? [], rings[i + 1] ?? [], (side) => colorOf(i, side), group);
  };
  const trunk = only(BODY);

  // ---- The trunk, from the chest to the rump: a barrel with its belly low, a dark line down the back.
  const sides = simple ? 6 : 8;
  const topSide = sides - 1;
  const underSide = sides / 2 - 1;
  const barrel = [
    hoop(sides, 0.485, 0.315, 0, 0.07, 0.085, trunk),
    hoop(sides, 0.472, 0.235, 0, 0.118, 0.122, trunk),
    ...(simple ? [] : [hoop(sides, 0.452, 0.02, 0, 0.14, 0.132, trunk)]),
    hoop(sides, 0.465, -0.22, 0, 0.138, 0.13, trunk),
    hoop(sides, 0.485, -0.35, 0, 0.088, 0.088, trunk),
  ];
  loft(barrel, (_, side) => (side === topSide ? colors.dark : side === underSide ? colors.pale : "cloth"));
  b.lid(barrel[0] ?? [], "cloth", true, 0);
  b.lid(barrel.at(-1) ?? [], "cloth", false, 0);

  // ---- Neck and head. The head hangs from the poll, long, with a pale muzzle.
  const throat = simple ? 4 : 6;
  // Of six sides the last is the top, of four the last two meet there.
  const crest = (side: number): boolean => side === throat - 1;
  loft([
    hoop(throat, 0.735, 0.4, 0.95, 0.052, 0.075, [NECK, MUZZLE, 0.5]),
    hoop(throat, 0.62, 0.325, 0.95, 0.062, 0.092, only(NECK)),
    hoop(throat, 0.5, 0.215, 0.75, 0.085, 0.115, [BODY, NECK, 0.35]),
  ], (_, side) => (crest(side) ? colors.dark : "cloth"));
  const head = only(MUZZLE);
  const down = -0.62;
  const skull = [
    hoop(throat, 0.612, 0.665, down, 0.036, 0.038, head),
    hoop(throat, 0.632, 0.632, down, 0.052, 0.054, head),
    hoop(throat, 0.68, 0.565, down, 0.047, 0.055, head),
    hoop(throat, 0.752, 0.455, down, 0.066, 0.08, head, 1.4),
    hoop(throat, 0.782, 0.38, down, 0.05, 0.058, head),
  ];
  loft(simple ? [skull[1] ?? [], skull[2] ?? [], skull[3] ?? [], skull[4] ?? []] : skull, (band) => (band < (simple ? 1 : 2) ? colors.pale : "cloth"));
  b.lid(simple ? (skull[1] ?? []) : (skull[0] ?? []), colors.pale, true, 0);
  b.lid(skull[4] ?? [], "cloth", false, 0);
  const at = (x: number, y: number, z: number, weight: Weight): RingVertex => ({ at: [x, y, z], weight });
  if (!simple) {
    // The dark eyes, and the headstall: a band of the blanket's colour round the nose.
    for (const side of [-1, 1] as const) {
      const eye = (dy: number, dz: number): RingVertex => at(side * 0.0655, 0.757 + dy, 0.478 + dz, head);
      b.faceToward([eye(-0.018, -0.012), eye(-0.008, 0.02), eye(0.02, 0.012), eye(0.012, -0.018)], [side, 0, 0], colors.eye, 0);
    }
  }

  // ---- The ears: long leaves, pale within, dark at the tip. The left one can turn by itself.
  const long = SHORT_EARS.includes(carried) ? SHORT : 1;
  for (const side of [-1, 1] as const) {
    const bone = only(side < 0 ? EAR : MUZZLE);
    // From the poll up, a little out and back.
    const leaf = (share: number, wide: number, deep: number): RingVertex[] => {
      const x = side * (0.04 + share * 0.05);
      const y = 0.795 + share * 0.26 * long;
      const z = 0.405 - share * 0.05;
      return [at(x, y, z - deep, bone), at(x + wide, y, z, bone), at(x, y, z + deep * 0.4, bone), at(x - wide, y, z, bone)];
    };
    const foot = leaf(0, 0.022, 0.02);
    const middle = leaf(0.45, 0.043, 0.024);
    const upper = leaf(0.8, 0.03, 0.016);
    const tip = leaf(1, 0.006, 0.005);
    // Sides 1 and 2 of a leaf look ahead.
    const paint = (band: number, one: number): string => (band === 0 ? colors.dark : one === 1 || one === 2 ? colors.pale : "cloth");
    loft(simple ? [tip, middle, foot] : [tip, upper, middle, foot], paint, -1);
  }

  // ---- The mane, upright and short, and the tail with its tuft.
  const ridge = (y: number, z: number, high: number, weight: Weight): RingVertex[] => {
    const wide = 0.017;
    return [at(-wide, y, z, weight), at(wide, y, z, weight), at(wide * 0.6, y + high * 0.6, z - high * 0.8, weight), at(-wide * 0.6, y + high * 0.6, z - high * 0.8, weight)];
  };
  if (!simple) {
    const mane = [ridge(0.815, 0.375, 0.035, only(MUZZLE)), ridge(0.685, 0.255, 0.05, only(NECK)), ridge(0.585, 0.15, 0.02, trunk)];
    for (let i = 0; i + 1 < mane.length; i++) {
      const [up, low] = [mane[i] ?? [], mane[i + 1] ?? []];
      for (const [p, q, out] of [[0, 3, [-1, 0, 0]], [3, 2, [0, 0.7, -0.7]], [2, 1, [1, 0, 0]]] as const) {
        const corners = [up[p], up[q], low[q], low[p]];
        if (corners.every((corner) => corner !== undefined)) b.faceToward(corners, out as Point, colors.dark, 0);
      }
    }
  }
  const tail = (y: number, z: number, r: number): RingVertex[] => ring(simple ? 3 : 4, 0, y, z, r, r, only(TAIL));
  const tuftEnd = tail(0.2, -0.43, 0.014);
  loft([tail(0.57, -0.355, 0.02), tail(0.37, -0.425, 0.014), tail(0.31, -0.432, 0.034), tuftEnd], (band) => (band > 0 ? colors.dark : "cloth"));
  b.lid(tuftEnd, colors.dark, false, 0);

  // ---- The legs: a strong upper part, a dry lower one, darker towards the hoof.
  DONKEY_LEGS.forEach(({ side, fore, z }, i) => {
    const upper = LEGS + i * 2;
    const lower = upper + 1;
    const x = side * LEG_OUT;
    const part = (y: number, dz: number, rx: number, rz: number, weight: Weight): RingVertex[] => ring(simple ? 4 : 5, x, y, dz, rx, rz, weight);
    const thigh = fore ? part(LEG_TOP - 0.03, z[0], 0.045, 0.06, only(upper)) : part(LEG_TOP - 0.02, z[0] - 0.01, 0.05, 0.085, only(upper));
    const knee = part(LEG_KNEE, z[1], 0.034, fore ? 0.036 : 0.042, [upper, lower, 0.5]);
    const pastern = part(0.062, z[2] - 0.004, 0.028, 0.03, only(lower));
    const hoof = part(0, z[2] + 0.004, 0.04, HOOF_HALF, only(lower));
    const group = b.group();
    b.sleeve(thigh, knee, all("cloth"), group);
    b.sleeve(knee, pastern, all("cloth-dim"), group);
    b.sleeve(pastern, hoof, all(colors.hoof), 0);
    if (!simple) b.lid(hoof, colors.hoof, false, 0);
  });

  if (carried !== null) blanket(b, carried === "pots" ? colors.sack : "accent");
  if (carried === "jars") jars(b, colors, simple);
  if (carried === "sacks") sacks(b, colors, simple);
  if (carried === "pots") pots(b, colors, simple);
  if (carried === "lamps") lamps(b, colors, simple);
  if (carried === "skins") skins(b, colors, simple);
  return b.build();
}

/** The blanket over the back, under any load: undyed under the pots, whose clay has the colour of the others' blanket. */
function blanket(b: Builder, color: string): void {
  const trunk = only(BODY);
  // The blanket is a bent cloth from flank to flank: five corners across, drawn from above and outside.
  const across: readonly (readonly [number, number])[] = [[-0.158, 0.36], [-0.15, 0.53], [-0.06, 0.602], [0.06, 0.602], [0.15, 0.53], [0.158, 0.36]];
  const [back, front] = [-0.215, 0.165];
  const cloth = b.group();
  const corner = (i: number, z: number): RingVertex => ({ at: [across[i]?.[0] ?? 0, across[i]?.[1] ?? 0, z], weight: trunk });
  for (let i = 0; i + 1 < across.length; i++) {
    const middle = ((across[i]?.[0] ?? 0) + (across[i + 1]?.[0] ?? 0)) / 2;
    b.faceToward([corner(i, back), corner(i, front), corner(i + 1, front), corner(i + 1, back)], [middle * 6, 1, 0], color, cloth);
  }
}

/** A sack of grain on each flank and one along the back between them, tied at the end that looks ahead. */
function sacks(b: Builder, colors: DonkeyColors, simple: boolean): void {
  const trunk = only(BODY);
  const sides = simple ? 5 : 7;
  for (const [x, y, wide, high] of [[-0.19, 0.465, 0.074, 0.115], [0.19, 0.465, 0.074, 0.115], [0, 0.665, 0.098, 0.066]] as const) {
    // Full in the middle, slack towards the tied neck, whose end stands out like a frill.
    const slice = (z: number, share: number, drop = 0): RingVertex[] => hoop(sides, y - drop, z, 0, wide * share, high * share, trunk, 1.3).map((corner) => ({ ...corner, at: [corner.at[0] + x, corner.at[1], corner.at[2]] }));
    const frill = slice(0.2, 0.52);
    const neck = slice(0.165, 0.24);
    const shoulder = slice(0.115, 0.8);
    const belly = slice(-0.06, 1, 0.006);
    const end = slice(-0.215, 0.7);
    const sack = b.group();
    if (!simple) b.sleeve(frill, neck, () => colors.tie, 0);
    b.sleeve(neck, shoulder, () => colors.sack, sack);
    b.sleeve(shoulder, belly, () => colors.sack, sack);
    b.sleeve(belly, end, () => colors.sack, sack);
    b.lid(simple ? neck : frill, simple ? colors.tie : colors.sack, true, 0);
    b.lid(end, colors.sack, false, 0);
  }
}

/** Empty pots for sale: two hang on each flank in a sling of reed cord, and one stands on the back. Their open mouths, dark within, tell them from the jars. */
function pots(b: Builder, colors: DonkeyColors, simple: boolean): void {
  const trunk = only(BODY);
  const sides = simple ? 5 : 6;
  const pot = (x: number, y: number, z: number, size: number): void => {
    const level = (up: number, r: number): RingVertex[] => ring(sides, x, y + up * size, z, r * size, r * size, trunk);
    const lip = level(0.245, 0.064);
    const neck = level(0.205, 0.046);
    const belly = level(0.105, 0.088);
    const foot = level(0, 0.046);
    const clay = b.group();
    if (!simple) b.sleeve(lip, neck, () => colors.pot, 0);
    b.sleeve(simple ? lip : neck, belly, () => colors.pot, clay);
    b.sleeve(belly, foot, () => colors.pot, clay);
    b.lid(lip, colors.mouth, true, 0);
  };
  for (const side of [-1, 1] as const) {
    const x = side * 0.185;
    for (const z of [-0.115, 0.07]) pot(x, 0.36, z, 1);
    if (simple) continue;
    // The sling: a band of cord along the flank under their widest part.
    const cord = (y: number): RingVertex[] => ring(6, x, y, -0.022, 0.082, 0.182, trunk, 1.6);
    b.sleeve(cord(0.452), cord(0.41), () => colors.rim, b.group());
  }
  pot(0, 0.6, -0.022, 1.15);
}

/** One lamp of horn on each flank: a pale pane between a dark lid and a dark foot. */
function lamps(b: Builder, colors: DonkeyColors, simple: boolean): void {
  const trunk = only(BODY);
  const sides = simple ? 4 : 6;
  for (const side of [-1, 1] as const) {
    const level = (y: number, r: number): RingVertex[] => ring(sides, side * 0.215, y, -0.02, r, r, trunk);
    const [top, lid, pane, foot, end] = [level(0.6, 0.02), level(0.55, 0.07), level(0.545, 0.058), level(0.4, 0.058), level(0.375, 0.066)];
    b.sleeve(top, lid, () => colors.frame, 0);
    b.sleeve(pane, foot, () => colors.horn, b.group());
    b.sleeve(foot, end, () => colors.frame, 0);
    b.lid(top, colors.frame, true, 0);
    b.lid(end, colors.frame, false, 0);
  }
}

/** A full skin of water on each flank, slack at its tied neck, which looks ahead. */
function skins(b: Builder, colors: DonkeyColors, simple: boolean): void {
  const trunk = only(BODY);
  const sides = simple ? 5 : 7;
  for (const side of [-1, 1] as const) {
    const slice = (z: number, share: number, drop = 0): RingVertex[] =>
      hoop(sides, 0.47 - drop, z, 0, 0.09 * share, 0.12 * share, trunk, 1.1).map((corner) => ({ ...corner, at: [corner.at[0] + side * 0.2, corner.at[1], corner.at[2]] }));
    const neck = slice(0.23, 0.22, -0.05);
    const shoulder = slice(0.13, 0.7);
    const belly = slice(-0.06, 1, 0.02);
    const end = slice(-0.23, 0.45);
    const skin = b.group();
    b.sleeve(neck, shoulder, () => colors.skin, skin);
    b.sleeve(shoulder, belly, () => colors.skin, skin);
    b.sleeve(belly, end, () => colors.skin, skin);
    b.lid(neck, colors.tie, true, 0);
    b.lid(end, colors.skin, false, 0);
  }
}

/** A basket on each side, and what looks out of them: jars with stoppers. */
function jars(b: Builder, colors: DonkeyColors, simple: boolean): void {
  const trunk = only(BODY);
  for (const side of [-1, 1] as const) {
    // A basket, wider at its mouth, hung on the flank.
    const sides = simple ? 5 : 7;
    const x = side * 0.19;
    const z = -0.025;
    const mouth = ring(sides, x, 0.56, z, 0.088, 0.15, trunk, 1.2);
    const rim = ring(sides, x, 0.525, z, 0.09, 0.153, trunk, 1.2);
    const foot = ring(sides, x - side * 0.012, 0.325, z, 0.06, 0.112, trunk, 1.2);
    b.sleeve(mouth, rim, () => colors.rim, 0);
    b.sleeve(rim, foot, () => colors.basket, b.group());
    b.lid(mouth, colors.rim, true, 0);
    if (!simple) b.lid(foot, colors.rim, false, 0);
    // Two jars side by side in it, as seen from above and from the side: shoulders and a stopper.
    for (const dz of [-0.07, 0.068]) {
      const jarSides = simple ? 4 : 6;
      const jar = b.group();
      const shoulder = ring(jarSides, x, 0.565, z + dz, 0.058, 0.058, trunk);
      const neck = ring(jarSides, x, 0.625, z + dz, 0.032, 0.032, trunk);
      const top = ring(jarSides, x, 0.655, z + dz, 0.037, 0.037, trunk);
      b.sleeve(neck, shoulder, () => colors.jar, jar);
      if (!simple) b.sleeve(top, neck, () => colors.stopper, 0);
      b.lid(simple ? neck : top, colors.stopper, true, 0);
    }
  }
  if (!simple) {
    // The cords that hold the two together over the back.
    for (const z of [-0.12, 0.07]) b.block([-0.11, 0.6, z - 0.011], [0.11, 0.613, z + 0.011], colors.rim, trunk, ["-y"]);
  }
}
