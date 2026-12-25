// The lead between a drover's hand and his donkey, and from one donkey to the next (pure): a cord
// of a few straight pieces, one long along +z, that hangs through by one at its middle. The layer
// stretches it from point to point; its thickness is given across by the scale of x.

import { slotHex } from "../look.js";
import type { SourceGeometry } from "../instanceSet.js";
import { Builder, only, type RingVertex } from "./body.js";

const PIECES = 5;

export function leadRope(): SourceGeometry {
  const b = new Builder();
  const cord = slotHex("wood_dark");
  const at = (i: number): RingVertex[] => {
    const share = i / PIECES;
    const y = -4 * share * (1 - share);
    return ([[-1, 0.06], [1, 0.06], [0, -0.09]] as const).map(([x, up]) => ({ at: [x, y + up, share] as const, weight: only(0) }));
  };
  for (let i = 0; i < PIECES; i++) {
    const [near, far] = [at(i), at(i + 1)];
    for (const [p, q, out] of [[0, 1, [0, 1, 0]], [1, 2, [1, -0.3, 0]], [2, 0, [-1, -0.3, 0]]] as const) {
      const corners = [near[p], near[q], far[q], far[p]];
      if (corners.every((corner) => corner !== undefined)) b.faceToward(corners, out, cord, 0);
    }
  }
  const { positions, normals, colors, indices, triangles } = b.build();
  for (let i = 3; i < colors.length; i += 4) colors[i] = 1;
  return { positions, normals, colors, indices, triangles };
}
