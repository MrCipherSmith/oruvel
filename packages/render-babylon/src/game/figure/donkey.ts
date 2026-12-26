// The pack donkey as the drawing layers need it (pure): its body in several forms, its two clips as
// further rows of the people's pose table, and its colours looked up.

import { slotHex } from "../look.js";
import type { SkinnedGeometry } from "./body.js";
import type { ClipTable } from "./clips.js";
import { donkeyBody, donkeyRig, type DonkeyColors, type DonkeyLoad } from "./donkeyBody.js";
import { DONKEY_STAND_TICKS, DONKEY_STRIDE, donkeyStand, donkeyWalk } from "./donkeyGait.js";
import { emptyPose, rowLength, skinMatrices, type Pose, type Rig } from "./rig.js";

export interface DonkeyClip {
  readonly frames: number;
  readonly firstRow: number;
  /** Adult heights covered by one loop; 0 for the stand. */
  readonly stride: number;
  /** Ticks of one loop of the stand. */
  readonly ticks: number;
}

export interface DonkeyForm {
  readonly full: SkinnedGeometry;
  readonly simple: SkinnedGeometry;
}

export interface Donkey {
  readonly rig: Rig;
  readonly walk: DonkeyClip;
  readonly stand: DonkeyClip;
  /** With baskets of jars, with sacks of grain, with pots, and with the loads of the guests from far lands. */
  readonly loaded: Readonly<Record<DonkeyLoad, DonkeyForm>>;
  readonly bare: DonkeyForm;
}

const WALK_FRAMES = 32;
const STAND_FRAMES = 120;

export const donkeyColors = (): DonkeyColors => ({
  dark: slotHex("opening_dark"), pale: slotHex("lime_wash_shade"), hoof: slotHex("hair_dark"), eye: slotHex("hair_dark"),
  basket: slotHex("reed_dry"), rim: slotHex("reed_dark"), jar: slotHex("mud_brick_light"), stopper: slotHex("wood_dark"),
  sack: slotHex("linen_undyed"), tie: slotHex("reed_dark"), pot: slotHex("terracotta"), mouth: slotHex("opening_dark"), horn: slotHex("crop_gold"), frame: slotHex("hair_dark"), skin: slotHex("wood_warm"),
});

/** The people's table with the donkey's rows after theirs. The clips of the people and their numbers stay as they are. */
export function withDonkey(table: ClipTable): { readonly table: ClipTable; readonly donkey: Donkey } {
  const rig = donkeyRig();
  const length = rowLength(rig);
  if (length !== table.rowLength) throw new Error("the donkey needs as many bones as a person: they share one table of poses");
  const walk: DonkeyClip = { frames: WALK_FRAMES, firstRow: table.rowCount, stride: DONKEY_STRIDE, ticks: 0 };
  const stand: DonkeyClip = { frames: STAND_FRAMES, firstRow: table.rowCount + WALK_FRAMES, stride: 0, ticks: DONKEY_STAND_TICKS };
  const rowCount = stand.firstRow + STAND_FRAMES;
  const rows = new Float32Array(rowCount * length);
  rows.set(table.rows);
  const pose = emptyPose(rig);
  const world = new Float32Array(length);
  const bake = (clip: DonkeyClip, write: (t: number, pose: Pose) => void): void => {
    for (let frame = 0; frame < clip.frames; frame++) {
      write(frame / clip.frames, pose);
      skinMatrices(rig, pose, world, rows, (clip.firstRow + frame) * length);
    }
  };
  bake(walk, donkeyWalk);
  bake(stand, donkeyStand);
  const colors = donkeyColors();
  const form = (carried: DonkeyLoad | null): DonkeyForm => ({ full: donkeyBody(colors, carried, false), simple: donkeyBody(colors, carried, true) });
  return { table: { ...table, rows, rowCount }, donkey: { rig, walk, stand, loaded: { jars: form("jars"), sacks: form("sacks"), pots: form("pots"), lamps: form("lamps"), skins: form("skins") }, bare: form(null) } };
}
