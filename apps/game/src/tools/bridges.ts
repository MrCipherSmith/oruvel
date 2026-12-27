// The footbridge in hand (decision D_footbridge): which crossing a tap or a drag means, and where the river is narrow enough.
//
// The core judges a path from bank to bank (`view.canPlaceRoad`). A hand rarely draws one: a finger taps the water, a drag ends in the
// middle of it or runs a little askew. So the straight line of the gesture is taken, and where it begins or ends on water it goes on to the bank. A tap on
// water means the shortest crossing through that tile. Whether the path may be laid stays the core's answer alone.

import type { BridgeDef, ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import type { Tile } from "../input/viewPort";

/** The tiles a bridge goes over, in the order they are walked: water only. Empty when the gesture meets no water. */
export function crossing(isWater: (x: number, y: number) => boolean, maxSpan: number, from: Tile, to: Tile): Tile[] {
  if (from.x === to.x && from.y === to.y) {
    if (!isWater(from.x, from.y)) return [];
    const across = stretch(isWater, maxSpan, from, from, 1, 0);
    const along = stretch(isWater, maxSpan, from, from, 0, 1);
    return along.length < across.length ? along : across;
  }
  const flat = Math.abs(to.x - from.x) >= Math.abs(to.y - from.y);
  return flat ? stretch(isWater, maxSpan, from, { x: to.x, y: from.y }, 1, 0) : stretch(isWater, maxSpan, from, { x: from.x, y: to.y }, 0, 1);
}

/** The water on the line between two tiles, gone on with at both ends while there is water; one tile more than a bridge spans is enough to see that it is too wide. */
function stretch(isWater: (x: number, y: number) => boolean, maxSpan: number, a: Tile, b: Tile, dx: number, dy: number): Tile[] {
  const steps = (b.x - a.x) * dx + (b.y - a.y) * dy;
  let first = Math.min(0, steps);
  let last = Math.max(0, steps);
  const at = (k: number): boolean => isWater(a.x + dx * k, a.y + dy * k);
  for (let more = 0; more <= maxSpan && at(first) && at(first - 1); more++) first--;
  for (let more = 0; more <= maxSpan && at(last) && at(last + 1); more++) last++;
  while (first <= last && !at(first)) first++;
  while (last >= first && !at(last)) last--;
  const tiles: Tile[] = [];
  for (let k = first; k <= last; k++) tiles.push({ x: a.x + dx * k, y: a.y + dy * k });
  return steps < 0 ? tiles.reverse() : tiles;
}

export function bridgeOf(content: ContentDb, roadId: string): BridgeDef | null {
  return content.roads.find((road) => road.id === roadId)?.bridge ?? null;
}

export function waterOf(view: SimView, bridge: BridgeDef): (x: number, y: number) => boolean {
  const { width, height, layers } = view.grid;
  return (x, y) => x >= 0 && y >= 0 && x < width && y < height && bridge.over.includes(layers.terrain[y * width + x] ?? -1);
}

/** 1 on every tile of a crossing the core would take now, and on its two banks: the water alone hides a mark on its bed. */
export function crossingMarks(view: SimView, bridge: BridgeDef, roadId: string): Uint8Array {
  const { width, height } = view.grid;
  const isWater = waterOf(view, bridge);
  const marks = new Uint8Array(width * height);
  for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    for (let y = dy; y < height; y++) {
      for (let x = dx; x < width; x++) {
        if (!isWater(x, y) || isWater(x - dx, y - dy)) continue;
        let span = 1;
        while (span <= bridge.maxSpan && isWater(x + dx * span, y + dy * span)) span++;
        if (span > bridge.maxSpan) continue;
        const path = [x - dx, y - dy];
        for (let k = 0; k < span; k++) path.push(x + dx * k, y + dy * k);
        const { reason } = view.canPlaceRoad(roadId, path);
        if (reason !== null && reason !== "reject.funds.short") continue;
        for (let k = -1; k <= span; k++) marks[(y + dy * k) * width + x + dx * k] = 1;
      }
    }
  }
  return marks;
}
