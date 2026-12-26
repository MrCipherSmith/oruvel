// The sapling the Dorruvan plant for the town (pure; D_far_guests, docs/design/far-guests.md): a young broad-leaved tree about as
// tall as an adult, its trunk tied to a stick. That it was a gift is told by what was left with it: a disc of
// woven bark on the stick, the givers' own hat in small, a pale ribbon round the trunk, and a ring of white stones.

import type { SourceGeometry } from "../instanceSet.js";
import { slotHex } from "../look.js";
import { bent, Builder, only, ring, type RingVertex } from "./builder.js";
import { treeColors } from "./guestBeasts.js";
import { youngTree } from "./guestTree.js";
import { plain } from "./wear.js";

/** From the ground to the top of the crown, in tiles; what stands on the ground is no wider than a sixth of a tile to a side. */
export const GIFT_TREE_TALL = 1.06;
const RING = 0.13;

export function giftTree(): SourceGeometry {
  const b = new Builder();
  const still = only(0);
  const level = (sides: number, x: number, y: number, z: number, r: number): RingVertex[] => ring(sides, x, y, z, r, r, still);
  // The dug earth, and the stones round it.
  const [soil, foot] = [level(8, 0, 0.022, 0, RING * 0.86), level(8, 0, -0.03, 0, RING)];
  b.sleeve(soil, foot, () => slotHex("soil_wet"), 0);
  b.lid(soil, slotHex("soil_wet"), true, 0);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + 0.2;
    const [x, z, r] = [Math.cos(angle) * RING, Math.sin(angle) * RING, i % 2 === 0 ? 0.036 : 0.029];
    const [top, low] = [level(4, x, 0.04, z, r * 0.6), level(4, x, -0.02, z, r)];
    b.sleeve(top, low, () => slotHex("lime_wash"), 0);
    b.lid(top, slotHex("lime_wash"), true, 0);
  }
  youngTree(b, 0, 0, 0, GIFT_TREE_TALL, treeColors(), still);
  // The stick stands before the trunk a little to the right, higher than where the crown begins; the disc hangs on it and looks ahead and up.
  const [sx, sz] = [0.052, 0.05];
  const tip = level(4, sx, 0.52, sz, 0.013);
  b.sleeve(tip, level(4, sx, 0, sz, 0.015), () => slotHex("wood_warm"), 0);
  b.lid(tip, slotHex("wood_warm"), true, 0);
  const disc = (r: number, out: number): RingVertex[] => bent(ring(10, 0, 0, 0, r, r, still), (x, _, z) => [sx + x, 0.37 - z * 0.78 + out * 0.63, sz + 0.04 + out * 0.78 + z * 0.63]);
  const [middle, half, edge, back] = [disc(0.026, 0.022), disc(0.06, 0.013), disc(0.094, 0.008), disc(0.094, -0.004)];
  const weave = (band: number) => (side: number): string => slotHex((side + band) % 2 === 0 ? "wood_warm" : "reed_dry");
  b.lid(middle, slotHex("reed_dry"), true, 0);
  b.sleeve(middle, half, weave(0), 0);
  b.sleeve(half, edge, weave(1), 0);
  b.sleeve(edge, back, () => slotHex("wood_dark"), 0);
  b.lid(back, slotHex("wood_dark"), false, 0);
  // The ribbon: a band about trunk and stick, and its two ends.
  const band = (y: number): RingVertex[] => bent(level(6, 0.024, y, 0.022, 0.056), (x, h, z) => [x, h, z]);
  b.sleeve(band(0.505), band(0.468), () => slotHex("linen_undyed"), 0);
  for (const [dx, dy] of [[-0.06, -0.085], [-0.022, -0.1]] as const) {
    const at = (x: number, y: number, z: number): RingVertex => ({ at: [x, y, z], weight: still });
    b.faceToward([at(-0.018, 0.487, 0.066), at(0.008, 0.487, 0.07), at(dx + 0.014, 0.487 + dy, 0.092), at(dx - 0.014, 0.487 + dy, 0.09)], [0, 0, 1], slotHex("linen_undyed"), 0);
  }
  // Built with its face ahead; it looks out over the corner it stands on, half way between the building's front and
  // its left, so that the disc is seen from three of the four sides the map can be turned to.
  const { positions, normals, ...rest } = plain(b);
  for (let i = 0; i < positions.length; i += 3) {
    for (const list of [positions, normals]) {
      const [x, z] = [list[i] ?? 0, list[i + 2] ?? 0];
      list[i] = (-x - z) * Math.SQRT1_2;
      list[i + 2] = (x - z) * Math.SQRT1_2;
    }
  }
  return { positions, normals, ...rest };
}
