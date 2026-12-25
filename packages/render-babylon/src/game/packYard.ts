// Where the donkey a caravan has left stands in a store's yard (pure). Its place is content
// (`yards` of data/pack-animals.json), in the frame of the building's model; how the building is
// turned is `facing.ts`, as for everything that goes with a building.

import type { PackYard } from "@rc/content";

export interface YardPlace {
  /** Tile coordinates, and the way its nose points. */
  x: number;
  y: number;
  faceX: number;
  faceY: number;
}

/** Tile directions by quarter turns, clockwise as seen from above: south, west, north, east. */
const FACE: readonly (readonly [number, number])[] = [[0, 1], [-1, 0], [0, -1], [1, 0]];

/** `x`, `y`, `w`, `h`: the building's footprint on the map; `turns`: its heading (`headingOf`). */
export function yardPlace(yard: PackYard, x: number, y: number, w: number, h: number, turns: number, out: YardPlace): void {
  const [frontX, frontY] = FACE[turns & 3] ?? [0, 1];
  // The model's right, seen from above with its front to the south, is the east.
  const [rightX, rightY] = [frontY, -frontX];
  out.x = x + w / 2 + rightX * yard.right + frontX * yard.front;
  out.y = y + h / 2 + rightY * yard.right + frontY * yard.front;
  const [faceX, faceY] = FACE[(turns + yard.look) & 3] ?? [0, 1];
  out.faceX = faceX;
  out.faceY = faceY;
}
