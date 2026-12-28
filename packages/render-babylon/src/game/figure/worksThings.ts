// What the people of the third town and the teller of the fifth have with them (pure): the musician's drum, the tutor's board of knots, the bowl a
// shrine's keeper brings, the block a crew drags on its sledge and the levers it goes home with. Made by code like
// `tradeThings.ts`, in palette colours, after the buildings these people come out of. Places are in body heights, in
// the frame of the standing figure: x to its right, y up, z ahead.

import type { SourceGeometry } from "../instanceSet.js";
import { Builder, only, ring, type RingVertex, type Weight } from "./builder.js";
import { plain } from "./wear.js";

const STILL: Weight = only(0);
const level = (sides: number, y: number, r: number): RingVertex[] => ring(sides, 0, y, 0, r, r, STILL);

/** A drum as wide as its bearer's chest, held before the body. The origin is its middle. */
export function handDrum(colors: { readonly wood: string; readonly band: string; readonly skin: string }): SourceGeometry {
  const b = new Builder();
  const [foot, waist, shoulder, rim] = [level(8, -0.15, 0.13), level(8, -0.05, 0.1), level(8, 0.06, 0.17), level(8, 0.12, 0.185)];
  b.lid(foot, colors.wood, false, 0);
  b.sleeve(waist, foot, () => colors.wood, 0);
  b.sleeve(shoulder, waist, () => colors.wood, 0);
  b.sleeve(rim, shoulder, () => colors.band, 0);
  b.lid(rim, colors.skin, true, 0);
  return plain(b);
}

/** The tutor's board: a light wooden rail held before the chest, with the cords children learn on hung from it. The origin is the hands. */
export function knotBoard(colors: { readonly wood: string; readonly cords: readonly string[]; readonly knot: string }): SourceGeometry {
  const b = new Builder();
  b.block([-0.3, -0.025, 0.02], [0.3, 0.03, 0.07], colors.wood, STILL);
  [0.28, 0.36, 0.22, 0.32].forEach((length, i) => {
    const x = (i - 1.5) * 0.14;
    b.block([x - 0.026, -length, 0.032], [x + 0.026, 0, 0.058], colors.cords[i % colors.cords.length] ?? colors.wood, STILL, ["+y"]);
    b.block([x - 0.046, 0.05 - length, 0.015], [x + 0.046, 0.11 - length, 0.075], colors.knot, STILL);
  });
  return plain(b);
}

/** A wide white bowl with a heap in it, carried on the head to the shrine. The origin is its foot. */
export function offeringBowl(colors: { readonly bowl: string; readonly rim: string; readonly gift: string }): SourceGeometry {
  const b = new Builder();
  const [foot, belly, lip] = [level(8, 0, 0.09), level(8, 0.09, 0.21), level(8, 0.13, 0.225)];
  b.lid(foot, colors.bowl, false, 0);
  b.sleeve(belly, foot, () => colors.bowl, 0);
  b.sleeve(lip, belly, () => colors.rim, 0);
  const heap = level(6, 0.2, 0.1);
  b.sleeve(heap, level(6, 0.11, 0.2), () => colors.gift, 0);
  b.lid(heap, colors.gift, true, 0);
  return plain(b);
}

/** A block of chalkstone on its sledge behind the one who draws it, with the rope to the hands. The origin is the ground between them. */
export function blockSledge(colors: { readonly runner: string; readonly block: string; readonly top: string; readonly rope: string }): SourceGeometry {
  const b = new Builder();
  for (const side of [-1, 1]) {
    b.block([side * 0.26 - 0.04, 0, -0.72], [side * 0.26 + 0.04, 0.09, 0.42], colors.runner, STILL);
    b.block([side * 0.13 - 0.014, 0.3, 0.3], [side * 0.13 + 0.014, 0.328, 0.78], colors.rope, STILL);
  }
  b.block([-0.36, 0.09, -0.62], [0.36, 0.52, 0.3], colors.block, STILL, ["+y"]);
  b.block([-0.36, 0.52, -0.62], [0.36, 0.54, 0.3], colors.top, STILL, ["-y"]);
  return plain(b);
}

/** Two long levers over the shoulder. The origin is the hand that holds them. */
export function shoulderLevers(wood: string, tip: string): SourceGeometry {
  const b = new Builder();
  for (const x of [0, 0.07]) {
    b.block([x - 0.02, -0.02 + x, -0.85], [x + 0.02, 0.02 + x, 0.42], wood, STILL);
    b.block([x - 0.026, -0.026 + x, -0.95], [x + 0.026, 0.026 + x, -0.85], tip, STILL);
  }
  return plain(b);
}

/** The teller's staff: taller than a person, with a crossbar from which the cords of the tales hang in their colours. The foot stands at the origin. */
export function storyStaff(colors: { readonly wood: string; readonly cords: readonly string[]; readonly knot: string }): SourceGeometry {
  const b = new Builder();
  b.block([-0.016, 0, -0.016], [0.016, 1.24, 0.016], colors.wood, STILL, ["-y"]);
  b.block([-0.24, 1.14, -0.018], [0.24, 1.18, 0.018], colors.wood, STILL);
  [0.3, 0.42, 0.36, 0.26].forEach((length, i) => {
    const x = (i - 1.5) * 0.125 + (i < 2 ? -0.02 : 0.02);
    b.block([x - 0.03, 1.14 - length, -0.012], [x + 0.03, 1.14, 0.012], colors.cords[i % colors.cords.length] ?? colors.wood, STILL, ["+y"]);
    b.block([x - 0.04, 1.11 - length, -0.024], [x + 0.04, 1.16 - length, 0.024], colors.knot, STILL);
  });
  return plain(b);
}
