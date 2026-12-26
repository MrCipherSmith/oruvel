// The pack donkey as the drawing layers need it (pure): its body in several forms, its two clips as
// further rows of the people's pose table, and its colours looked up.

import type { PackBody } from "@rc/content";

import { slotHex } from "../look.js";
import type { SkinnedGeometry } from "./body.js";
import type { ClipTable } from "./clips.js";
import { donkeyBody, donkeyRig, type DonkeyColors, type DonkeyLoad } from "./donkeyBody.js";
import { DONKEY_STAND_TICKS, DONKEY_STRIDE, donkeyStand, donkeyWalk } from "./donkeyGait.js";
import { CART_STRIDE, cartRig, cartRoll, goatBody, goatStand, seedCart, woollyBody, woollyRest } from "./guestBeasts.js";
import { emptyPose, rowLength, skinMatrices, type Pose, type Rig } from "./rig.js";

export interface DonkeyClip {
  readonly frames: number;
  readonly firstRow: number;
  /** Adult heights covered by one loop; 0 for the stand. */
  readonly stride: number;
  /** Ticks of one loop of the stand. */
  readonly ticks: number;
  /** Its end looks like its beginning and is not the same pose: a row more closes it, and nothing blends across. */
  readonly open?: boolean;
}

export interface DonkeyForm {
  readonly full: SkinnedGeometry;
  readonly simple: SkinnedGeometry;
}

export interface Donkey {
  readonly rig: Rig;
  readonly walk: DonkeyClip;
  readonly stand: DonkeyClip;
  /** With baskets of jars, with sacks of grain, or with pots. */
  readonly loaded: Readonly<Record<DonkeyLoad, DonkeyForm>>;
  readonly bare: DonkeyForm;
}

/** What goes behind the guests from far lands, each with its own two clips; a cart that stands has its wheels as they were. */
export interface Beast {
  readonly walk: DonkeyClip;
  readonly stand: DonkeyClip;
  readonly form: DonkeyForm;
  /** The one that carries nothing, where there is one. */
  readonly free: DonkeyForm;
}
export type Beasts = Readonly<Record<PackBody, Beast>>;

const WALK_FRAMES = 32;
const STAND_FRAMES = 120;

export const donkeyColors = (): DonkeyColors => ({
  dark: slotHex("opening_dark"), pale: slotHex("lime_wash_shade"), hoof: slotHex("hair_dark"), eye: slotHex("hair_dark"),
  basket: slotHex("reed_dry"), rim: slotHex("reed_dark"), jar: slotHex("mud_brick_light"), stopper: slotHex("wood_dark"),
  sack: slotHex("linen_undyed"), tie: slotHex("reed_dark"), pot: slotHex("terracotta"), mouth: slotHex("opening_dark"),
});

/** Rows of the woolly animal at rest and its ticks, of the goat waiting, and of the wheels: a spoke's turn and the row that closes it. */
const REST_FRAMES = 24;
const REST_TICKS = 80;
const GOAT_FRAMES = 40;
const GOAT_TICKS = 60;
const ROLL_FRAMES = 12;

/** The people's table with the donkey's rows after theirs, and those of the guests' beasts after them. The clips of the people and their numbers stay as they are. */
export function withDonkey(table: ClipTable): { readonly table: ClipTable; readonly donkey: Donkey; readonly beasts: Beasts } {
  const rig = donkeyRig();
  const length = rowLength(rig);
  if (length !== table.rowLength) throw new Error("the donkey needs as many bones as a person: they share one table of poses");
  const walk: DonkeyClip = { frames: WALK_FRAMES, firstRow: table.rowCount, stride: DONKEY_STRIDE, ticks: 0 };
  const stand: DonkeyClip = { frames: STAND_FRAMES, firstRow: table.rowCount + WALK_FRAMES, stride: 0, ticks: DONKEY_STAND_TICKS };
  const rest: DonkeyClip = { frames: REST_FRAMES, firstRow: stand.firstRow + STAND_FRAMES, stride: 0, ticks: REST_TICKS };
  const wait: DonkeyClip = { frames: GOAT_FRAMES, firstRow: rest.firstRow + REST_FRAMES, stride: 0, ticks: GOAT_TICKS };
  const roll: DonkeyClip = { frames: ROLL_FRAMES, firstRow: wait.firstRow + GOAT_FRAMES, stride: CART_STRIDE, ticks: 0, open: true };
  const rowCount = roll.firstRow + ROLL_FRAMES + 1;
  const rows = new Float32Array(rowCount * length);
  rows.set(table.rows);
  const pose = emptyPose(rig);
  const world = new Float32Array(length);
  const bake = (clip: DonkeyClip, write: (t: number, pose: Pose) => void, bones = rig): void => {
    for (let frame = 0; frame < clip.frames + (clip.open === true ? 1 : 0); frame++) {
      write(frame / clip.frames, pose);
      skinMatrices(bones, pose, world, rows, (clip.firstRow + frame) * length);
    }
  };
  bake(walk, donkeyWalk);
  bake(stand, donkeyStand);
  bake(rest, woollyRest);
  bake(wait, goatStand);
  bake(roll, cartRoll, cartRig());
  const colors = donkeyColors();
  const form = (carried: DonkeyLoad | null): DonkeyForm => ({ full: donkeyBody(colors, carried, false), simple: donkeyBody(colors, carried, true) });
  const both = (body: (simple: boolean) => SkinnedGeometry): DonkeyForm => ({ full: body(false), simple: body(true) });
  const woolly = both(woollyBody);
  const cart = both(seedCart);
  const beasts: Beasts = {
    woolly: { walk, stand: rest, form: woolly, free: woolly },
    goat: { walk, stand: wait, form: both((simple) => goatBody(true, simple)), free: both((simple) => goatBody(false, simple)) },
    seedCart: { walk: roll, stand: roll, form: cart, free: cart },
  };
  return { table: { ...table, rows, rowCount }, beasts, donkey: { rig, walk, stand, loaded: { jars: form("jars"), sacks: form("sacks"), pots: form("pots") }, bare: form(null) } };
}
