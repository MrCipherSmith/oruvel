// A young broad-leaved tree (pure): the sapling the Dorruvan plant beside a bed or a granary, and those that
// stand on their cart (docs/design/far-guests.md). A slim trunk, a loose round crown in two greens, no palm.

import { bent, ring, type Builder, type RingVertex, type Weight } from "./builder.js";

export interface TreeColors {
  readonly trunk: string;
  readonly leaf: string;
  readonly light: string;
  readonly deep: string;
}

/** One round of leaves: wider than high, its rim uneven, light above and deep below. */
function leaves(b: Builder, x: number, y: number, z: number, r: number, weight: Weight, sides: number, top: string, middle: string, under: string, turn: number): void {
  const level = (dy: number, wide: number): RingVertex[] => {
    // Every second corner a little out and down, and each round turned another way: a crown is no ball.
    let i = turn;
    return bent(ring(sides, 0, 0, 0, r * wide, r * wide, weight), (px, _, pz) => {
      const out = i++ % 2 === 0 ? 1.1 : 0.9;
      return [x + px * out, y + dy * r - (out > 1 ? r * 0.07 : 0), z + pz * out];
    });
  };
  const [peak, upper, belly, foot] = [level(0.78, 0.34), level(0.42, 0.84), level(-0.14, 1), level(-0.62, 0.52)];
  b.lid(peak, top, true, 0);
  b.sleeve(peak, upper, () => top, -1);
  b.sleeve(upper, belly, () => middle, -1);
  b.sleeve(belly, foot, () => under, -1);
  b.lid(foot, under, false, 0);
}

/** Its foot at (x, y, z), `tall` from there to the top of the crown. */
export function youngTree(b: Builder, x: number, y: number, z: number, tall: number, colors: TreeColors, weight: Weight, simple = false): void {
  const trunk = (up: number, r: number): RingVertex[] => ring(simple ? 3 : 5, x + 0.012 * tall * Math.sin(up * 5), y + up * tall, z, r * tall, r * tall, weight);
  b.sleeve(trunk(0.78, 0.012), trunk(0, 0.024), () => colors.trunk, b.group());
  const sides = simple ? 5 : 7;
  const round = (dx: number, up: number, dz: number, r: number, light: boolean, turn: number): void => {
    leaves(b, x + dx * tall, y + up * tall, z + dz * tall, r * tall, weight, sides, light ? colors.light : colors.leaf, colors.leaf, colors.deep, turn);
  };
  if (simple) {
    round(-0.05, 0.64, 0.02, 0.19, false, 0);
    round(0.02, 0.85, 0.01, 0.17, true, 1);
    return;
  }
  // Loose: five rounds of leaves that overlap a little, no two of one size, the light ones on top.
  round(-0.125, 0.6, 0.05, 0.15, false, 0);
  round(0.125, 0.625, 0.03, 0.14, true, 1);
  round(0.0, 0.66, -0.12, 0.15, false, 0);
  round(-0.055, 0.775, 0.035, 0.15, true, 1);
  round(0.05, 0.865, -0.015, 0.13, true, 0);
}
