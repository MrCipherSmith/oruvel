// Desirability (derived layer `desirability`): the sum of the stamps of all buildings and roads.
//
// A building kind may carry a stamp `{ amount, reach }`. The stamp gives `amount` on the
// footprint and a share that falls off evenly with distance around it: a tile whose
// distance to the footprint is d (counted in tiles, diagonals as one; 1 <= d <= reach)
// gets amount * (reach + 1 - d) / (reach + 1), rounded toward zero. Negative amounts make
// a place less wanted. The layer is kept up to date by adding a stamp when a building is
// placed and taking it away when the building goes; rebuilding from scratch adds the
// stamps of all buildings in slot order, then those of the road tiles. Sums wrap like the
// 16-bit layer they live in.
//
// ROADS. A road kind may carry a stamp too (mission 2: the paved street). Each of its tiles
// stamps on its own, so a street that is paved on both sides of a corner is worth more than one
// tile. A road tile changes through `setRoad` only, which keeps the layer true.
//
// A MONUMENT stamps from the day it is complete: a building site makes nobody's street better.
//
// RUBBLE keeps the stamp of what stood there: a garden that burnt is still open ground, and a
// workshop's yard is no better for being burnt. The way to a better place is to clear it.
import type { BuildingKindDef, ContentDb } from "@rc/content";
import type { BuildingStore } from "../../entities/buildings";
import type { Grid } from "../../grid/grid";
import { COL_STAGE, rowOf } from "../works/works-state";
import type { WorksState } from "../works/works-state";
import { SimInvariantError } from "../../kernel/errors";

/** What the layer expects on a building kind as `desirability`. Integers. */
export interface DesirabilityStamp {
  /** Value on the footprint, -1000..1000. */
  readonly amount: number;
  /** How many tiles around the footprint the stamp reaches, 0..32. */
  readonly reach: number;
}

export function stampOf(kind: BuildingKindDef): DesirabilityStamp | null {
  const stamp = (kind as BuildingKindDef & { readonly desirability?: DesirabilityStamp | null }).desirability;
  if (stamp === undefined || stamp === null) return null;
  const { amount, reach } = stamp;
  if ((amount | 0) !== amount || amount < -1000 || amount > 1000 || (reach | 0) !== reach || reach < 0 || reach > 32) {
    throw new SimInvariantError(`building kind "${kind.id}" has a bad desirability stamp`);
  }
  return amount === 0 ? null : stamp;
}

/** True when the building in a slot changes the ground around it now: see A MONUMENT. */
export function stampsNow(kind: BuildingKindDef, works: WorksState, slot: number): boolean {
  return kind.monument === null || kind.monument === undefined || rowOf(works, slot, COL_STAGE) >= kind.monument.stages.length;
}

/** Adds (sign 1) or removes (sign -1) the stamp of one building standing at (x, y) with a footprint of w x h. */
export function stampDesirability(grid: Grid, layer: Int16Array, kind: BuildingKindDef, x: number, y: number, w: number, h: number, sign: number): void {
  const stamp = stampOf(kind);
  if (stamp !== null) stampGround(grid, layer, stamp, x, y, w, h, sign);
}

/** What a stamp adds on a tile at distance `d` from the footprint (0 = on it). */
export function stampAt({ amount, reach }: DesirabilityStamp, d: number): number {
  return Math.trunc((amount * (reach + 1 - d)) / (reach + 1));
}

/** Adds a stamp around a footprint, tile by tile. */
export function stampGround(grid: Grid, layer: Int16Array, stamp: DesirabilityStamp, x: number, y: number, w: number, h: number, sign: number): void {
  const reach = stamp.reach;
  const x0 = x - reach < 0 ? 0 : x - reach;
  const y0 = y - reach < 0 ? 0 : y - reach;
  const x1 = x + w - 1 + reach >= grid.width ? grid.width - 1 : x + w - 1 + reach;
  const y1 = y + h - 1 + reach >= grid.height ? grid.height - 1 : y + h - 1 + reach;
  for (let ty = y0; ty <= y1; ty++) {
    const dy = ty < y ? y - ty : ty >= y + h ? ty - (y + h - 1) : 0;
    for (let tx = x0; tx <= x1; tx++) {
      const dx = tx < x ? x - tx : tx >= x + w ? tx - (x + w - 1) : 0;
      const d = dx > dy ? dx : dy;
      const value = stampAt(stamp, d);
      const t = ty * grid.width + tx;
      layer[t] = (layer[t] as number) + sign * value;
    }
  }
}

/** Puts a value of the `road` layer (0 = none, else the road kind + 1) on a tile and moves the stamps with it. */
export function setRoad(grid: Grid, content: ContentDb, tile: number, value: number): void {
  const { road, desirability } = grid.layers;
  stampRoad(grid, desirability, content, tile, road[tile] as number, -1);
  road[tile] = value;
  stampRoad(grid, desirability, content, tile, value, 1);
}

function stampRoad(grid: Grid, layer: Int16Array, content: ContentDb, tile: number, value: number, sign: number): void {
  const stamp = value === 0 ? null : (content.roads[value - 1]?.desirability ?? null);
  if (stamp !== null) stampGround(grid, layer, stamp, tile % grid.width, (tile / grid.width) | 0, 1, 1, sign);
}

/** Rebuilds the whole layer from scratch into `out`. */
export function buildDesirability(grid: Grid, buildings: BuildingStore, content: ContentDb, works: WorksState, out: Int16Array): void {
  out.fill(0);
  for (let i = 0; i < buildings.highWater; i++) {
    if (buildings.alive[i] !== 1) continue;
    const kind = content.buildings[buildings.kind[i] as number];
    if (kind === undefined) throw new SimInvariantError(`building ${String(i)} has no kind`);
    if (!stampsNow(kind, works, i)) continue;
    stampDesirability(grid, out, kind, buildings.x[i] as number, buildings.y[i] as number, buildings.w[i] as number, buildings.h[i] as number, 1);
  }
  const road = grid.layers.road;
  for (let t = 0; t < road.length; t++) if (road[t] !== 0) stampRoad(grid, out, content, t, road[t] as number, 1);
}
