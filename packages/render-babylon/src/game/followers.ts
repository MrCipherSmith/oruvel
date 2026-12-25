// Where those stand who follow a walker in file (pure): the pack donkeys behind their drover.
//
// The rules know only the drover. The renderer keeps the way he was drawn on (`Trail`), and this
// file answers for each follower: where, facing where, going or standing, and how much of it is
// to be seen. Nothing is remembered between two questions but the trail itself, so a frame
// asked twice gives the same answer, and a trail made up after a load is as good as one walked.
//
// - A follower is so far behind the drover ALONG his way, never across a corner of it.
// - Its body is turned by two points of that way, one under its shoulders and one under its
//   haunches: in a bend it goes round, it does not slide sideways.
// - When the drover turns about, the file does not run into him. Every follower stays where it is
//   until he, and those before it, have come past on the other side of the road; then it
//   crosses over to that side, turning as it goes, and is behind him again at its distance.
// - Where he came in there is no way behind him yet: a follower is seen once there is enough of it.
//   When he is gone, the way he left is walked to its end, and they vanish there one by one.
// - After a load nobody knows the way he came. `guessWay` finds a likely one along the road.
//
// All lengths are tiles; x to the east, y to the south.

export interface Trail {
  /** The points of the way, the oldest first, and how far along it each is. */
  readonly x: number[];
  readonly y: number[];
  readonly at: number[];
  /** Where on the way he turned about, the oldest first. */
  readonly turns: number[];
  /** The way of his last step, 0, 0 before the first. */
  stepX: number;
  stepY: number;
  /** How far the file has gone on by itself since he was last seen. */
  beyond: number;
}

export const newTrail = (): Trail => ({ x: [], y: [], at: [], turns: [], stepX: 0, stepY: 0, beyond: 0 });

export function clearTrail(trail: Trail): void {
  trail.x.length = 0;
  trail.y.length = 0;
  trail.at.length = 0;
  trail.turns.length = 0;
  trail.stepX = 0;
  trail.stepY = 0;
  trail.beyond = 0;
}

/** Two points of a trail are at least so far apart; the last one is always where he is. */
const GRAIN = 0.05;
/** So much of the way behind him is kept, beyond what the last follower can need at a turn about. */
const SPARE = 1.5;

const last = (list: readonly number[]): number => list[list.length - 1] ?? 0;
export const trailLength = (trail: Trail): number => last(trail.at) - (trail.at[0] ?? 0);
/** How far he is from the end of his trail; with it a jump is told from a step. */
export const trailGap = (trail: Trail, x: number, y: number): number => (trail.x.length === 0 ? 0 : Math.hypot(x - last(trail.x), y - last(trail.y)));

/**
 * The drover is at (x, y) now and his step goes along (stepX, stepY), or (0, 0) while he stands. `keep` is how
 * far behind him the last follower is.
 */
export function extendTrail(trail: Trail, x: number, y: number, stepX: number, stepY: number, keep: number): void {
  const { x: xs, y: ys, at } = trail;
  if (stepX !== 0 || stepY !== 0) {
    if (trail.stepX * stepX + trail.stepY * stepY < -0.5 && at.length > 0) trail.turns.push(last(at));
    trail.stepX = stepX;
    trail.stepY = stepY;
  }
  trail.beyond = 0;
  const n = at.length;
  if (n === 0) {
    xs.push(x);
    ys.push(y);
    at.push(0);
    return;
  }
  // The last point moves with him until it is a grain away from the one before it.
  const before = n > 1 ? n - 2 : n - 1;
  const way = Math.hypot(x - (xs[before] ?? x), y - (ys[before] ?? y));
  if (n > 1 && (at[n - 1] ?? 0) - (at[before] ?? 0) < GRAIN && trail.turns.at(-1) !== at[n - 1]) {
    xs[n - 1] = x;
    ys[n - 1] = y;
    // The rounding of a corner may take him a finger back: the way never grows shorter, or the file would step back.
    at[n - 1] = Math.max(at[n - 1] ?? 0, (at[before] ?? 0) + way);
  } else {
    const step = trailGap(trail, x, y);
    if (step > 1e-6) {
      xs.push(x);
      ys.push(y);
      at.push((at[n - 1] ?? 0) + step);
    }
  }
  const first = last(at) - 3 * keep - SPARE;
  let drop = 0;
  while (drop < at.length - 2 && (at[drop + 1] ?? 0) < first) drop++;
  // Seldom, and many at once.
  if (drop > 64) {
    xs.splice(0, drop);
    ys.splice(0, drop);
    at.splice(0, drop);
    while (trail.turns.length > 0 && (trail.turns[0] ?? 0) <= (at[0] ?? 0)) trail.turns.shift();
  }
}

export interface FollowerPlace {
  x: number;
  y: number;
  faceX: number;
  faceY: number;
  going: boolean;
  /** 0 where there is no way for it yet or any more, up to 1. */
  shown: number;
}

export const newPlace = (): FollowerPlace => ({ x: 0, y: 0, faceX: 0, faceY: 1, going: false, shown: 1 });

/** The way as one follower walks it: pieces of the trail, and straight lines where it crosses over. */
interface Piece {
  /** On the trail from `from` to `to`; or, with `line`, a line between two points of that length. */
  line: boolean;
  from: number;
  to: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const point: [number, number] = [0, 0];

/** The point of the trail at `at`, straight on beyond its ends, into `point`. */
function onTrail(trail: Trail, where: number): void {
  const { x, y, at } = trail;
  const n = at.length;
  let low = 0;
  let high = n - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if ((at[middle] ?? 0) <= where) low = middle;
    else high = middle;
  }
  const a = at[low] ?? 0;
  const span = (at[high] ?? 0) - a;
  const share = span > 0 ? (where - a) / span : 0;
  point[0] = (x[low] ?? 0) + ((x[high] ?? 0) - (x[low] ?? 0)) * share;
  point[1] = (y[low] ?? 0) + ((y[high] ?? 0) - (y[low] ?? 0)) * share;
}

const lengthOf = (piece: Piece | undefined): number => (piece === undefined ? 0 : piece.to - piece.from);

/** The point `back` behind the end of the pieces, into `point`; beyond their beginning the first one goes on straight. */
function alongPieces(trail: Trail, pieces: readonly Piece[], back: number): void {
  let left = back;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const piece = pieces[i];
    if (piece === undefined) continue;
    const length = lengthOf(piece);
    if (left <= length || i === 0) {
      const at = piece.to - left;
      if (!piece.line) onTrail(trail, at);
      else {
        const share = length > 0 ? (at - piece.from) / length : 0;
        point[0] = piece.x0 + (piece.x1 - piece.x0) * share;
        point[1] = piece.y0 + (piece.y1 - piece.y0) * share;
      }
      return;
    }
    left -= length;
  }
}

/** Half of the way over which a point is smoothed: a drover who keeps to the inside of a corner turns nearly on the spot, and an animal does not. */
const ROUND = 0.2;
const SAMPLES = 3;

/** As `alongPieces`, the mean of a short way on both sides of it. */
function roundPieces(trail: Trail, pieces: readonly Piece[], back: number): void {
  const half = Math.min(ROUND, back);
  let x = 0;
  let y = 0;
  for (let i = -SAMPLES; i <= SAMPLES; i++) {
    alongPieces(trail, pieces, back + (half * i) / SAMPLES);
    x += point[0];
    y += point[1];
  }
  point[0] = x / (2 * SAMPLES + 1);
  point[1] = y / (2 * SAMPLES + 1);
}

/** Cuts the last `back` of the way off. */
function shorten(trail: Trail, pieces: Piece[], back: number): void {
  let left = back;
  while (pieces.length > 0) {
    const piece = pieces[pieces.length - 1];
    if (piece === undefined) return;
    const length = lengthOf(piece);
    if (left < length || pieces.length === 1) {
      if (piece.line) {
        alongPieces(trail, pieces, left);
        piece.x1 = point[0];
        piece.y1 = point[1];
      }
      piece.to -= left;
      return;
    }
    left -= length;
    pieces.pop();
  }
}

/** Turning, he still goes on for so much of his way before he comes back: the rounding of his steps (`wayfarer.ts`). */
const SWING = 0.8;

/**
 * Where on the trail, between a turn and `to`, he came nearest to a point where somebody waits, or `to` while he is
 * still on his way there. It is looked for from where he was farthest on.
 */
function nearest(trail: Trail, turn: number, to: number, x: number, y: number): number {
  const { at } = trail;
  const away = (i: number): number => Math.hypot((trail.x[i] ?? 0) - x, (trail.y[i] ?? 0) - y);
  let from = turn;
  let most = 0;
  let best = to;
  let least = Infinity;
  for (let i = 0; i < at.length; i++) {
    const where = at[i] ?? 0;
    if (where < turn || where > to) continue;
    const way = away(i);
    if (where <= turn + SWING && way >= most) {
      most = way;
      from = where;
      least = Infinity;
    }
    if (where > from && way <= least) {
      least = way;
      best = where;
    }
  }
  return least === Infinity ? to : best;
}

/**
 * The place of a follower whose middle is `behind` the drover's. `reach` is half the length over
 * which its body turns, `appear` the way over which it comes to be seen. `moving`: whether the drover goes.
 */
export function followerPlace(trail: Trail, behind: number, reach: number, appear: number, moving: boolean, out: FollowerPlace): void {
  const end = last(trail.at);
  const start = trail.at[0] ?? 0;
  /** Where on its way it stood last, waiting. */
  let stood = 0;
  const pieces: Piece[] = [{ line: false, from: start, to: trail.turns[0] ?? end, x0: 0, y0: 0, x1: 0, y1: 0 }];
  /** How far the follower still is behind the end of its own way. */
  let back = behind;
  let parked = false;
  for (let i = 0; i < trail.turns.length; i++) {
    const turn = trail.turns[i] ?? end;
    const next = trail.turns[i + 1] ?? end;
    // Here it stood when he turned, and here he comes past it.
    shorten(trail, pieces, back);
    alongPieces(trail, pieces, 0);
    const [x, y] = point;
    const beside = nearest(trail, turn, Math.min(next, turn + 2 * behind + 1), x, y);
    onTrail(trail, beside);
    const across = Math.hypot(point[0] - x, point[1] - y);
    const past = next - beside;
    parked = past <= 0 || past + across <= behind;
    if (parked) {
      // Not yet: it stays, and the next turn begins from here.
      back = 0;
      continue;
    }
    pieces.push({ line: true, from: 0, to: across, x0: x, y0: y, x1: point[0], y1: point[1] }, { line: false, from: beside, to: next, x0: 0, y0: 0, x1: 0, y1: 0 });
    stood = 0;
    for (let k = 0; k < pieces.length - 2; k++) stood += lengthOf(pieces[k]);
    back = behind;
  }
  const ahead = parked ? 0 : Math.max(0, back - trail.beyond);
  let whole = 0;
  for (const piece of pieces) whole += lengthOf(piece);
  // Out of a stand its shoulders go first: they are never farther ahead than it has gone.
  roundPieces(trail, pieces, ahead - Math.min(reach, ahead, parked ? 0 : Math.max(0, whole - ahead - stood)));
  const frontX = point[0];
  const frontY = point[1];
  const rear = ahead + reach;
  roundPieces(trail, pieces, rear);
  const dx = frontX - point[0];
  const dy = frontY - point[1];
  const rearX = point[0];
  const rearY = point[1];
  const length = Math.hypot(dx, dy);
  if (length > 1e-4) {
    out.faceX = dx / length;
    out.faceY = dy / length;
  } else {
    const step = Math.hypot(trail.stepX, trail.stepY);
    out.faceX = step > 0 ? trail.stepX / step : 0;
    out.faceY = step > 0 ? trail.stepY / step : 1;
  }
  // The haunches keep to the way and the rest lies ahead of them: so it goes where its nose points.
  out.x = rearX + out.faceX * reach;
  out.y = rearY + out.faceY * reach;
  out.going = !parked && (moving || trail.beyond > 0);
  // At the beginning of the way it comes out of nothing, at its end it goes into nothing.
  const enough = (whole - ahead) / appear;
  const over = trail.beyond > 0 ? (parked ? 1 - trail.beyond / appear : (behind - trail.beyond) / appear) : 1;
  out.shown = Math.max(0, Math.min(1, enough, over));
}

/** What a tile is to somebody who looks for the way a drover came: nothing to walk on, open ground, or a road. */
export type Footing = 0 | 1 | 2;

const SIDES: readonly (readonly [number, number])[] = [[0, 1], [-1, 0], [0, -1], [1, 0]];

/**
 * A likely way that ends at a tile, for a drover of whom only the present is known: `tiles` tiles, the
 * oldest first, the last one the tile he leaves or stands on. (stepX, stepY) is his step or, while he stands, (0, 0). It keeps to roads, goes
 * straight on where it can, and never comes back to a tile. Null when there is nowhere to come from.
 */
export function guessWay(tileX: number, tileY: number, stepX: number, stepY: number, tiles: number, footing: (x: number, y: number) => Footing): readonly (readonly [number, number])[] | null {
  let best: (readonly [number, number])[] = [];
  let bestScore = -1;
  const way: [number, number][] = [[tileX, tileY]];
  const search = (score: number, backX: number, backY: number): void => {
    if (score > bestScore) {
      bestScore = score;
      best = [...way];
    }
    if (way.length >= tiles) return;
    const [x, y] = way[way.length - 1] ?? [tileX, tileY];
    for (const [dx, dy] of SIDES) {
      if (backX * dx + backY * dy < 0) continue;
      const straight = dx === backX && dy === backY;
      const ground = footing(x + dx, y + dy);
      if (ground === 0 || way.some(([ox, oy]) => ox === x + dx && oy === y + dy)) continue;
      way.push([x + dx, y + dy]);
      search(score + (ground === 2 ? 100 : 10) + (straight ? 1 : 0), dx, dy);
      way.pop();
    }
  };
  search(0, -stepX, -stepY);
  return best.length > 1 ? best.reverse() : null;
}

/**
 * The last `tiles` tiles of the lightest way from one tile to another, the oldest first: the way a drover who stands
 * has come, for it is known where people come into the map. A step over open ground weighs `open` steps on a road, as
 * in the rules of ways. Null when no way leads there. It looks at the whole map: ask it once, after a load.
 */
export function wayFrom(from: number, to: number, width: number, height: number, tiles: number, open: number, footing: (x: number, y: number) => Footing): readonly (readonly [number, number])[] | null {
  if (from < 0 || from === to) return null;
  // Counted from where he came in; `next` holds tiles whose neighbours have to be looked at (again).
  const weight = new Int32Array(width * height).fill(-1);
  const before = new Int32Array(width * height).fill(-1);
  weight[from] = 0;
  const next = [from];
  for (let i = 0; i < next.length; i++) {
    const tile = next[i] ?? from;
    const x = tile % width;
    const y = (tile - x) / width;
    for (const [dx, dy] of SIDES) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) continue;
      const ground = footing(x + dx, y + dy);
      if (ground === 0) continue;
      const side = tile + dx + dy * width;
      const sum = (weight[tile] ?? 0) + (ground === 2 ? 1 : open);
      const known = weight[side] ?? -1;
      if (known >= 0 && known <= sum) continue;
      weight[side] = sum;
      before[side] = tile;
      next.push(side);
    }
  }
  if ((weight[to] ?? -1) < 0) return null;
  const way: [number, number][] = [];
  for (let tile = to; tile >= 0 && way.length < tiles; tile = before[tile] ?? -1) way.push([tile % width, Math.floor(tile / width)]);
  return way.reverse();
}

/** So many points are laid on each tile of a guessed way. */
const FINE = 10;

/**
 * Lays a way over tiles into an empty trail, in the lane to the right of it, with round corners, up to
 * the drover at (x, y), whose step goes along (stepX, stepY) or is none. What of it would lie ahead of him is left out.
 */
export function layWay(trail: Trail, way: readonly (readonly [number, number])[], stepX: number, stepY: number, lane: number, x: number, y: number): void {
  clearTrail(trail);
  const count = way.length;
  const [lastTile, beforeTile] = [way[count - 1], way[count - 2]];
  if (lastTile === undefined || beforeTile === undefined) return;
  const stands = stepX === 0 && stepY === 0;
  const endX = stands ? lastTile[0] - beforeTile[0] : stepX;
  const endY = stands ? lastTile[1] - beforeTile[1] : stepY;
  for (let i = 0; i < count; i++) {
    const [tx, ty] = way[i] ?? [0, 0];
    const [px, py] = way[i - 1] ?? [2 * tx - (way[i + 1]?.[0] ?? tx), 2 * ty - (way[i + 1]?.[1] ?? ty)];
    const [nx, ny] = way[i + 1] ?? [tx + endX, ty + endY];
    const [inX, inY] = [tx - px, ty - py];
    const [outX, outY] = [nx - tx, ny - ty];
    for (let k = 0; k < FINE; k++) {
      const t = k / FINE;
      // From the middle of one side of the tile to the middle of the other, bent towards its middle.
      const dirX = inX * (1 - t) + outX * t;
      const dirY = inY * (1 - t) + outY * t;
      const length = Math.hypot(dirX, dirY) || 1;
      const midX = tx + 0.5 - (inX / 2) * (1 - t) ** 2 + (outX / 2) * t ** 2;
      const midY = ty + 0.5 - (inY / 2) * (1 - t) ** 2 + (outY / 2) * t ** 2;
      const lx = midX - (dirY / length) * lane;
      const ly = midY + (dirX / length) * lane;
      // Behind him, as he came.
      if (i === count - 1 && (x - lx) * endX + (y - ly) * endY < GRAIN) continue;
      const step = trailGap(trail, lx, ly);
      if (trail.at.length > 0 && step < 1e-6) continue;
      trail.at.push(trail.at.length === 0 ? 0 : last(trail.at) + step);
      trail.x.push(lx);
      trail.y.push(ly);
    }
  }
  const step = trailGap(trail, x, y);
  if (trail.at.length > 0 && step < 1e-6) return;
  trail.at.push(trail.at.length === 0 ? 0 : last(trail.at) + step);
  trail.x.push(x);
  trail.y.push(y);
  trail.stepX = endX;
  trail.stepY = endY;
}
