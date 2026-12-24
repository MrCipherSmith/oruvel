// How a road follows the terraced ground (pure): which pieces a road tile is made of, given
// the levels of the road tiles around it, and how high a figure stands anywhere on them.
//
// The rule
// - A ramp always stands on the LOWER of two joined road tiles and climbs to their common
//   edge, so it covers the riser there; the upper tile stays flat.
// - A straight tile that climbs on one side only is one ramp over the whole tile.
// - Every other tile that climbs somewhere (a corner, a T, a crossing, a dead end, a straight
//   tile between two higher ones) keeps its flat piece and gets a short ramp on each climbing
//   arm, from the middle of the tile to the edge. The through road of a T thus stays level,
//   and a tile's pieces depend on its four neighbours only.
// - A step of several levels takes the same ramp, steeper (`steepenRamp`).
//
// Sides are numbered as quarter turns of a piece whose first arm points south: 0 south,
// 1 west, 2 north, 3 east.

import { roadPieceAt, tileTop, type GroundField, type LayerLike, type RoadPieceChoice } from "./groundMath.js";

/** Tile steps per side: south, west, north, east. */
export const SIDE_DX: readonly number[] = [0, -1, 0, 1];
export const SIDE_DY: readonly number[] = [1, 0, -1, 0];

/**
 * Levels a road climbs from a tile to its neighbour: positive when the neighbour is higher.
 * The ONE place that decides where a road changes level; everything else here, the road layer,
 * the ghost and the walkers follow it. To take the answer from the simulation, change this.
 */
export function roadClimb(field: GroundField, tile: number, neighbour: number): number {
  return (field.steps[neighbour] ?? 0) - (field.steps[tile] ?? 0);
}

export interface RoadShape extends RoadPieceChoice {
  /** Levels climbed by a ramp over the whole tile (it replaces the flat piece), or 0. */
  ramp: number;
  /** The side that ramp climbs to. */
  rampSide: number;
  /** Levels climbed by the short ramp on each side's arm, or 0. */
  readonly arms: [number, number, number, number];
}

export function emptyRoadShape(): RoadShape {
  return { piece: 0, turns: 0, ramp: 0, rampSide: 0, arms: [0, 0, 0, 0] };
}

/** The pieces of the road tile (x, y), written into `out`. */
export function roadShapeAt(road: LayerLike, field: GroundField, x: number, y: number, out: RoadShape): void {
  const { width, height } = field;
  roadPieceAt(road, width, height, x, y, out);
  roadRampsAt(road, field, x, y, out);
}

/** Only the ramps of a road tile: what a walker's height needs. */
function roadRampsAt(road: LayerLike, field: GroundField, x: number, y: number, out: RoadShape): void {
  const { width, height } = field;
  const tile = y * width + x;
  let joined = 0;
  let climbing = 0;
  let side = 0;
  out.ramp = 0;
  out.rampSide = 0;
  for (let s = 0; s < 4; s++) {
    out.arms[s] = 0;
    const nx = x + (SIDE_DX[s] ?? 0);
    const ny = y + (SIDE_DY[s] ?? 0);
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    const neighbour = ny * width + nx;
    if ((road[neighbour] ?? 0) === 0) continue;
    joined |= 1 << s;
    const climb = roadClimb(field, tile, neighbour);
    if (climb > 0) {
      out.arms[s] = climb;
      climbing++;
      side = s;
    }
  }
  // Straight: exactly the two opposite sides (bits 0 and 2, or 1 and 3).
  if (climbing === 1 && (joined === 0b0101 || joined === 0b1010)) {
    out.ramp = out.arms[side] ?? 0;
    out.rampSide = side;
    out.arms[side] = 0;
  }
}

/** Height of the road above its tile's top, `along` tiles from the middle towards a side. */
export function rampHeight(shape: RoadShape, heightStep: number, side: number, along: number): number {
  if (shape.ramp > 0) {
    const share = side === shape.rampSide ? 0.5 + along : side === (shape.rampSide + 2) % 4 ? 0.5 - along : 0.5;
    return shape.ramp * heightStep * Math.min(1, Math.max(0, share));
  }
  return (shape.arms[side] ?? 0) * heightStep * Math.min(1, Math.max(0, 2 * along));
}

const scratch = emptyRoadShape();

/** Height of the ground a figure stands on in the middle of a tile, ramps included. */
function middleHeight(road: LayerLike, field: GroundField, x: number, y: number): number {
  const top = tileTop(field, x, y);
  if ((road[y * field.width + x] ?? 0) === 0) return top;
  roadRampsAt(road, field, x, y, scratch);
  return top + rampHeight(scratch, field.heightStep, scratch.rampSide, 0);
}

/**
 * Height under a figure that has gone `share` of the way from one tile to the next. Between
 * two joined road tiles it follows the road's surface: level on flat pieces, along the slope on
 * ramps. Any other move (over open ground, or a longer step) goes evenly between the two
 * middles. A share a little below 0 is a figure still short of its first tile's middle.
 */
export function walkHeight(road: LayerLike, field: GroundField, from: number, to: number, share: number): number {
  const { width, heightStep } = field;
  const fromX = from % width;
  const fromY = (from - fromX) / width;
  if (from === to) return middleHeight(road, field, fromX, fromY);
  const toX = to % width;
  const toY = (to - toX) / width;
  const side = sideTowards(toX - fromX, toY - fromY);
  if (side >= 0 && (road[from] ?? 0) !== 0 && (road[to] ?? 0) !== 0) {
    if (share < 0.5) {
      roadRampsAt(road, field, fromX, fromY, scratch);
      return tileTop(field, fromX, fromY) + rampHeight(scratch, heightStep, side, share);
    }
    roadRampsAt(road, field, toX, toY, scratch);
    return tileTop(field, toX, toY) + rampHeight(scratch, heightStep, (side + 2) % 4, 1 - share);
  }
  const start = middleHeight(road, field, fromX, fromY);
  const end = middleHeight(road, field, toX, toY);
  return start + (end - start) * Math.min(1, Math.max(0, share));
}

/** True when the road tile a figure is on at `share` of its move carries a ramp there. */
export function onRamp(road: LayerLike, field: GroundField, from: number, to: number, share: number): boolean {
  const { width } = field;
  const side = sideTowards((to % width) - (from % width), Math.floor(to / width) - Math.floor(from / width));
  if (side < 0 || (road[from] ?? 0) === 0 || (road[to] ?? 0) === 0) return false;
  const tile = share < 0.5 ? from : to;
  roadRampsAt(road, field, tile % width, Math.floor(tile / width), scratch);
  return scratch.ramp > 0 || (scratch.arms[share < 0.5 ? side : (side + 2) % 4] ?? 0) > 0;
}

/** The side a one-tile step goes to, or -1 when it is not a step to a neighbour. */
function sideTowards(dx: number, dy: number): number {
  if (Math.abs(dx) + Math.abs(dy) !== 1) return -1;
  return dy === 1 ? 0 : dx === -1 ? 1 : dy === -1 ? 2 : 3;
}

/** One change a planned road makes: a ramp that would stand on a tile. */
export interface PlannedRamp {
  readonly x: number;
  readonly y: number;
  /** Side it climbs to. */
  readonly side: number;
  readonly levels: number;
  readonly whole: boolean;
  /** Index of the planned tile it belongs to (for its verdict). */
  readonly tile: number;
}

/**
 * The ramps that appear when the planned tiles become road as well: on those tiles, and on road
 * tiles beside them. Ramps that already stand are left out. `planned` is scratch space of
 * the road layer's length.
 */
export function plannedRamps(road: LayerLike, field: GroundField, tiles: readonly { readonly x: number; readonly y: number }[], planned: Uint8Array): PlannedRamp[] {
  const { width, height } = field;
  for (let t = 0; t < planned.length; t++) planned[t] = (road[t] ?? 0) !== 0 ? 1 : 0;
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height;
  for (const { x, y } of tiles) {
    if (inside(x, y)) planned[y * width + x] = 1;
  }
  const seen = new Set<number>();
  const ramps: PlannedRamp[] = [];
  const now = emptyRoadShape();
  const then = emptyRoadShape();
  const visit = (x: number, y: number, tile: number): void => {
    const t = y * width + x;
    if (!inside(x, y) || planned[t] === 0 || seen.has(t)) return;
    seen.add(t);
    const isRoad = (road[t] ?? 0) !== 0;
    if (isRoad) roadRampsAt(road, field, x, y, now);
    roadRampsAt(planned, field, x, y, then);
    if (then.ramp > 0 && !(isRoad && now.ramp === then.ramp && now.rampSide === then.rampSide)) {
      ramps.push({ x, y, side: then.rampSide, levels: then.ramp, whole: true, tile });
    }
    for (let side = 0; side < 4; side++) {
      const levels = then.arms[side] ?? 0;
      if (levels > 0 && !(isRoad && now.arms[side] === levels)) ramps.push({ x, y, side, levels, whole: false, tile });
    }
  };
  // The planned tiles first, so that each ramp on one of them carries that tile's own verdict.
  tiles.forEach(({ x, y }, i) => {
    visit(x, y, i);
  });
  tiles.forEach(({ x, y }, i) => {
    for (let side = 0; side < 4; side++) visit(x + (SIDE_DX[side] ?? 0), y + (SIDE_DY[side] ?? 0), i);
  });
  return ramps;
}

export interface RampGeometry {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Float32Array;
  readonly indices: Uint32Array;
  readonly triangles: number;
}

/**
 * The one-level ramp made to climb `levels` levels: everything above the base is lifted in
 * proportion to its way up the slope, so that both ends, the kerbs and the width stay as drawn.
 * The piece is in the view's frame (it climbs to the south, -z) and its slope ends at z = -0.5.
 */
export function steepenRamp(source: RampGeometry, levels: number, heightStep: number): RampGeometry {
  if (levels <= 1) return source;
  const positions = new Float32Array(source.positions);
  const normals = new Float32Array(source.normals);
  let foot = -0.5;
  for (let i = 2; i < positions.length; i += 3) foot = Math.max(foot, positions[i] ?? 0);
  const run = foot + 0.5;
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1] ?? 0;
    if (y > 0) positions[i + 1] = y + ((levels - 1) * heightStep * (foot - (positions[i + 2] ?? 0))) / run;
  }
  // Every face of a ramp is flat, so each triangle gives its corners their normal. The engine's
  // front faces have their plain cross product against the outward normal.
  const { indices } = source;
  const at = (v: number, axis: number): number => positions[v * 3 + axis] ?? 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] ?? 0;
    const b = indices[i + 1] ?? 0;
    const c = indices[i + 2] ?? 0;
    const ux = at(b, 0) - at(a, 0);
    const uy = at(b, 1) - at(a, 1);
    const uz = at(b, 2) - at(a, 2);
    const vx = at(c, 0) - at(a, 0);
    const vy = at(c, 1) - at(a, 1);
    const vz = at(c, 2) - at(a, 2);
    const nx = uz * vy - uy * vz;
    const ny = ux * vz - uz * vx;
    const nz = uy * vx - ux * vy;
    const length = Math.hypot(nx, ny, nz) || 1;
    for (const v of [a, b, c]) {
      normals[v * 3] = nx / length;
      normals[v * 3 + 1] = ny / length;
      normals[v * 3 + 2] = nz / length;
    }
  }
  return { positions, normals, colors: source.colors, indices, triangles: source.triangles };
}

/** Roads and the floors of buildings lie this much above the terrace they stand on. */
const FLOOR_THICKNESS = 0.04;
/** Off a ramp, a figure climbs a riser within this distance on both sides of the tiles' edge. */
const STEP_REACH = 0.12;

/** Top of a tile as something to stand on, its paving or floor included, ramps left out. */
function floorTop(road: LayerLike, occupant: LayerLike, field: GroundField, x: number, y: number): number {
  const tile = y * field.width + x;
  return tileTop(field, x, y) + ((road[tile] ?? 0) !== 0 || (occupant[tile] ?? -1) >= 0 ? FLOOR_THICKNESS : 0);
}

/**
 * Height of the surface under any point, in tile coordinates (x east, y south, a tile spans
 * [x, x + 1]). On a road it follows the ramps; at the edge to a tile of another height that no
 * ramp joins, it goes over the riser in a short slope, so that a figure climbs it as a step.
 */
export function surfaceHeight(road: LayerLike, occupant: LayerLike, field: GroundField, px: number, py: number): number {
  const { width, height, heightStep } = field;
  const x = Math.min(width - 1, Math.max(0, Math.floor(px)));
  const y = Math.min(height - 1, Math.max(0, Math.floor(py)));
  const here = floorTop(road, occupant, field, x, y);
  const dx = px - x - 0.5;
  const dy = py - y - 0.5;
  // The side of the tile the point lies towards, and how far out.
  const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 1) : dy > 0 ? 0 : 2;
  const out = Math.max(Math.abs(dx), Math.abs(dy));
  const nx = x + (SIDE_DX[side] ?? 0);
  const ny = y + (SIDE_DY[side] ?? 0);
  const inside = nx >= 0 && ny >= 0 && nx < width && ny < height;
  if ((road[y * width + x] ?? 0) !== 0) {
    roadRampsAt(road, field, x, y, scratch);
    if (scratch.ramp > 0) {
      const along = scratch.rampSide === 0 ? dy : scratch.rampSide === 2 ? -dy : scratch.rampSide === 3 ? dx : -dx;
      return here + rampHeight(scratch, heightStep, scratch.rampSide, along);
    }
    if (inside && (road[ny * width + nx] ?? 0) !== 0) return here + rampHeight(scratch, heightStep, side, out);
  }
  if (!inside || out <= 0.5 - STEP_REACH) return here;
  const share = (out - (0.5 - STEP_REACH)) / STEP_REACH;
  return here + ((floorTop(road, occupant, field, nx, ny) - here) / 2) * share;
}
