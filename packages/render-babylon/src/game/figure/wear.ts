// Headwear (pure): cloths folded round the large head of `body.ts`. Each is one small mesh in the
// frame of the standing figure, white, because the wearer's own palette colour is multiplied into
// it. The outline tells who it is: a wrap with a hanging end, a veil down to the shoulders, a band.

import type { FigureMeasures } from "@rc/content";

import type { SourceGeometry } from "../instanceSet.js";
import { bent, Builder, HEAD, only, ring, type RingVertex } from "./body.js";

const WHITE = "#ffffff";
/** The inside of a veil and the fold of a wrap. */
const FOLD = "#c8c8c8";
const SIDES = 8;

export type Headwear = "wrap" | "veil" | "band";

export function headwear(name: Headwear, m: FigureMeasures): SourceGeometry {
  const b = new Builder();
  const tall = 1 - m.neck;
  const r = m.headWide;
  const up = (share: number): number => m.neck + tall * share;
  const round = (share: number, wide: number, z = -0.008, square = 1.3): RingVertex[] => ring(SIDES, 0, up(share), z, wide * r, wide * r, only(HEAD), square);
  /** Lower at the back than over the brow. */
  const slanted = (share: number, wide: number, fall: number): RingVertex[] => bent(round(share, wide), (x, y, z) => [x, y - tall * fall * (0.5 - z / (2 * r * wide)), z]);
  const loft = (rings: readonly RingVertex[][], color: string, group: number): void => {
    for (let i = 0; i + 1 < rings.length; i++) b.sleeve(rings[i] ?? [], rings[i + 1] ?? [], () => color, group);
  };
  /** The knotted end that hangs behind the left ear. */
  const tail = (from: number, to: number): void => {
    b.block([-r * 0.95, up(to), -r * 1.42], [-r * 0.45, up(from), -r * 1.08], WHITE, only(HEAD));
  };
  if (name === "wrap") {
    const cloth = b.group();
    const crown = round(1.09, 0.66);
    const rim = slanted(0.78, 1.17, 0.26);
    loft([crown, round(0.98, 1.1), rim], WHITE, cloth);
    b.lid(crown, WHITE, true, cloth);
    b.lid(rim, FOLD, false, 0);
    tail(0.62, 0.02);
  } else if (name === "band") {
    const top = slanted(0.86, 1.1, 0.16);
    const foot = slanted(0.66, 1.13, 0.16);
    loft([top, foot], WHITE, b.group());
    // The rim on top, so that the band has a thickness from above.
    b.sleeve(slanted(0.875, 1, 0.16), top, () => WHITE, 0);
    tail(0.6, 0.1);
  } else {
    // A veil: over the crown and down to the shoulders, open before the face.
    const cloth = b.group();
    const crown = round(1.07, 0.66);
    const brow = round(0.9, 1.13);
    const cheek = round(0.4, 1.27, -0.025);
    const foot = round(-0.2, 1.36, -0.05);
    loft([crown, brow], WHITE, cloth);
    b.lid(crown, WHITE, true, cloth);
    const lip = bent(brow, (x, y, z) => [x, y - tall * 0.12, z]);
    for (let s = 0; s < SIDES; s++) {
      const next = (s + 1) % SIDES;
      const band = (upper: readonly RingVertex[], lower: readonly RingVertex[]): void => {
        const [a, c, d, e] = [upper[s], upper[next], lower[next], lower[s]];
        if (!a || !c || !d || !e) return;
        const out: [number, number, number] = [a.at[0] + c.at[0], 0, a.at[2] + c.at[2]];
        b.faceToward([a, c, d, e], out, WHITE, cloth);
        b.faceToward([a, c, d, e], [-out[0], 0, -out[2]], FOLD, 0);
      };
      // Sides 2 to 4 are the front: there only a short edge over the brow.
      if (s >= 2 && s <= 4) band(brow, lip);
      else {
        band(brow, cheek);
        band(cheek, foot);
      }
    }
  }
  const { positions, normals, colors, indices, triangles } = b.build();
  for (let i = 3; i < colors.length; i += 4) colors[i] = 1;
  return { positions, normals, colors, indices, triangles };
}

/** The lid of a covered basket: a low cone of woven reed with a knob. */
export function basketLid(radius: number, y: number, color: string, knob: string): SourceGeometry {
  const b = new Builder();
  const level = (height: number, wide: number): RingVertex[] => ring(SIDES, 0, y + height, 0, wide, wide, only(HEAD));
  const rim = level(0, radius);
  const top = level(radius * 0.42, radius * 0.3);
  const peak = level(radius * 0.62, radius * 0.2);
  b.sleeve(top, rim, () => color, -1);
  b.sleeve(peak, top, () => knob, -1);
  b.lid(peak, knob, true, 0);
  b.lid(rim, knob, false, 0);
  const { positions, normals, colors, indices, triangles } = b.build();
  for (let i = 3; i < colors.length; i += 4) colors[i] = 1;
  return { positions, normals, colors, indices, triangles };
}
