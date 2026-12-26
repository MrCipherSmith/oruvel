// The town's cord (pure; D_families_street): a frame of two posts on the roof of the porch of the Steward's Hall, over its door, and the cord with
// the knots of the years hung over it. It has four lengths. Each adds one more bight, so that it is told from the
// map's own height how long the town has raised its own. It is a frame with a cord and no sign: no names, no number.

import type { SourceGeometry } from "../instanceSet.js";
import { slotHex } from "../look.js";
import { Builder, only, ring, type RingVertex } from "./builder.js";
import { plain } from "./wear.js";

export const CORD_LENGTHS = 4;
/** Half the width of the frame and its height, in tiles: no higher than the light room behind it. */
export const CORD_FRAME = { half: 0.44, tall: 0.92 } as const;
/** Where the bar lies, and how deep a bight hangs under it. */
const BAR = 0.86;
const DEEP = 0.5;
const THICK = 0.032;
const STEPS = 6;

/** The frame with a cord of 1 to 4 lengths, its front to +z. */
export function townCord(lengths: number): SourceGeometry {
  const b = new Builder();
  const still = only(0);
  const wood = slotHex("wood_dark");
  const level = (sides: number, x: number, y: number, z: number, r: number): RingVertex[] => ring(sides, x, y, z, r, r, still);
  for (const side of [-1, 1]) {
    const x = side * CORD_FRAME.half;
    const top = level(5, x, CORD_FRAME.tall, 0, 0.034);
    b.sleeve(top, level(5, x, -0.02, 0, 0.042), () => wood, 0);
    b.lid(top, wood, true, 0);
  }
  b.block([-CORD_FRAME.half - 0.07, BAR - 0.028, -0.028], [CORD_FRAME.half + 0.07, BAR + 0.028, 0.028], slotHex("wood_warm"), still);
  const wide = (2 * CORD_FRAME.half - 0.14) / CORD_LENGTHS;
  for (let n = 0; n < Math.min(CORD_LENGTHS, lengths); n++) {
    const from = -CORD_FRAME.half + 0.07 + n * wide;
    const at = (step: number): readonly [number, number] => {
      const t = step / STEPS;
      return [from + wide * (0.06 + 0.88 * t), BAR - DEEP * Math.sin(Math.PI * t) ** 0.6];
    };
    // A square cord along the bight: every piece ends where the next one begins.
    const cut = (step: number): RingVertex[] => {
      const [x, y] = at(step);
      const [ax, ay] = at(Math.max(0, step - 1));
      const [bx, by] = at(Math.min(STEPS, step + 1));
      const long = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [-(by - ay) / long, (bx - ax) / long];
      return ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).map(([out, ahead]) => ({ at: [x + nx * THICK * out, y + ny * THICK * out, 0.03 + THICK * ahead], weight: still }));
    };
    for (let step = 0; step < STEPS; step++) b.sleeve(cut(step), cut(step + 1), () => slotHex("terracotta"), 0);
    // The knots: one a year would be a crowd at this size, so three stand for all of them.
    for (const step of [1, 3, 5]) {
      const [x, y] = at(step);
      b.block([x - 0.046, y - 0.042, -0.014], [x + 0.046, y + 0.042, 0.074], slotHex(step === 3 ? "soil_wet" : "crop_gold"), still);
    }
  }
  return plain(b);
}
