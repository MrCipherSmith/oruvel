// How a walker of the rules is drawn between two ticks (pure). The simulation moves it from the
// middle of one tile to the middle of the next and turns it on the spot. Drawn, it keeps to a
// lane, takes corners in a curve and starts and stops without a jerk:
//
// - The drawn place is the mean of the places of the last `corner` tiles of its way. That is a
//   curve at a corner and an even pace on a straight, and never farther from the
//   simulation's place than half that length.
// - The lane lies to the right of the way, so two who meet pass each other.
//
// The simulation's place stays the truth; nothing is written back.

export interface WayState {
  /** The tile it left last, or -1. */
  from: number;
  /** The way it goes or went last, and the way before that one; 0, 0 before the first. */
  dirX: number;
  dirY: number;
  oldX: number;
  oldY: number;
  /** 1 when it came to this tile without a stop. */
  flow: number;
  /** When it came to rest, or NaN while it goes. */
  rest: number;
}

export const newWay = (): WayState => ({ from: -1, dirX: 0, dirY: 0, oldX: 0, oldY: 0, flow: 1, rest: Number.NaN });

export function resetWay(way: WayState): void {
  way.from = -1;
  way.dirX = 0;
  way.dirY = 0;
  way.oldX = 0;
  way.oldY = 0;
  way.flow = 1;
  way.rest = Number.NaN;
}

export interface Drawn {
  x: number;
  y: number;
  faceX: number;
  faceY: number;
  moving: boolean;
}

/**
 * `fromX`, `fromY` is the middle of the tile it left, `stepX`, `stepY` the way to the next one (0, 0
 * while it stands), `share` how far it has come. `sudden`: nothing is known of the time before this frame.
 */
export function drawWalker(way: WayState, tile: number, fromX: number, fromY: number, stepX: number, stepY: number, share: number, time: number, ticksPerTile: number, corner: number, lane: number, sudden: boolean, out: Drawn): void {
  const moving = stepX !== 0 || stepY !== 0;
  if (moving && (tile !== way.from || stepX !== way.dirX || stepY !== way.dirY)) {
    const first = sudden || (way.dirX === 0 && way.dirY === 0);
    way.oldX = first ? stepX : way.dirX;
    way.oldY = first ? stepY : way.dirY;
    // Out of a rest, or out of a door, it starts from where it stood.
    way.flow = sudden || (!first && Number.isNaN(way.rest)) ? 1 : 0;
    way.dirX = stepX;
    way.dirY = stepY;
    way.from = tile;
  }
  if (moving) way.rest = Number.NaN;
  else if (Number.isNaN(way.rest)) way.rest = sudden ? -Infinity : time;
  const { dirX, dirY, oldX, oldY, flow } = way;
  if (!moving) {
    // The mean catches up with the place it stands on.
    const left = Math.max(0, corner - Math.max(0, time - way.rest) / ticksPerTile);
    const back = (left * left) / (2 * corner);
    out.x = fromX - dirX * back - dirY * lane;
    out.y = fromY - dirY * back + dirX * lane;
    out.faceX = dirX;
    out.faceY = dirX === 0 && dirY === 0 ? 1 : dirY;
    out.moving = left > 0 && (dirX !== 0 || dirY !== 0);
    return;
  }
  const s = Math.max(0, share);
  if (s >= corner) {
    out.x = fromX + dirX * (s - corner / 2) - dirY * lane;
    out.y = fromY + dirY * (s - corner / 2) + dirX * lane;
    out.faceX = dirX;
    out.faceY = dirY;
  } else {
    const turn = s / corner;
    const ahead = (s * s) / (2 * corner);
    const back = (flow * (corner - s) * (corner - s)) / (2 * corner);
    let faceX = oldX * (1 - turn) + dirX * turn;
    let faceY = oldY * (1 - turn) + dirY * turn;
    out.x = fromX + dirX * ahead - oldX * back - faceY * lane;
    out.y = fromY + dirY * ahead - oldY * back + faceX * lane;
    if (oldX * dirX + oldY * dirY < -0.5) {
      // About turn: over the right shoulder, not through nothing.
      const aside = 4 * turn * (1 - turn);
      faceX -= oldY * aside;
      faceY += oldX * aside;
    }
    const length = Math.hypot(faceX, faceY) || 1;
    out.faceX = faceX / length;
    out.faceY = faceY / length;
  }
  out.moving = true;
}
