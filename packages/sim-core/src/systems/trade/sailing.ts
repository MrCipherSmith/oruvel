// The way of a boat (PRD FR-TRAD-03): between the edge of the map and a dock, over open water only (open-water.ts).
//
// Terrain never changes in a town, so a boat is given its whole way when it sets out, and asks for no other; it goes back the way it came.
// It BERTHS on the open water tile nearest the middle of the dock and comes from the edge nearest by water. In between it
// keeps off the banks where the river is wide enough: a tile with a bank beside it counts SHORE steps, one in midstream DEEP.
// Ties go to the lower tile, so that the way depends on the map and the dock alone.
import type { BuildingKindDef } from "@rc/content";
import { listSet } from "../../entities/tables";
import type { Grid } from "../../grid/grid";
import type { SimContext } from "../../kernel/state";
import { createHeap, heapPop, heapPush } from "../../routing/heap";
import { kindOf } from "../city/rules";
import { WALKER_SAIL, WALKER_SAIL_OUT } from "../walkers/tasks";

/** How far a boat goes round to stay in midstream: up to three tiles there for one along the bank. Only what the way looks like depends on it. */
const DEEP = 1;
const SHORE = 3;

/** The open water tile where a boat lies at a dock, or -1. */
function berthOf(grid: Grid, open: Uint8Array, kind: BuildingKindDef, x: number, y: number, w: number, h: number): number {
  const d = kind.site?.distance ?? 0;
  let berth = -1;
  let nearest = 0;
  for (let ty = y - d < 0 ? 0 : y - d; ty < y + h + d && ty < grid.height; ty++) {
    for (let tx = x - d < 0 ? 0 : x - d; tx < x + w + d && tx < grid.width; tx++) {
      const tile = ty * grid.width + tx;
      if (open[tile] !== 1) continue;
      // Twice the distance from the middle, so that it is whole for even sides too.
      const [dx, dy] = [2 * tx + 1 - 2 * x - w, 2 * ty + 1 - 2 * y - h];
      const far = dx * dx + dy * dy;
      if (berth < 0 || far < nearest) {
        berth = tile;
        nearest = far;
      }
    }
  }
  return berth;
}

function besideBank(grid: Grid, open: Uint8Array, tile: number): boolean {
  const { width, height } = grid;
  const x = tile % width;
  const y = (tile / width) | 0;
  // The edge of the map is no bank.
  return (x > 0 && open[tile - 1] === 0) || (x < width - 1 && open[tile + 1] === 0) || (y > 0 && open[tile - width] === 0) || (y < height - 1 && open[tile + width] === 0);
}

/** The tiles from the edge of the map to a tile of open water, both included. */
function waterWay(grid: Grid, open: Uint8Array, berth: number): number[] {
  const { width, height } = grid;
  /** The tile nearer the berth, plus one; the berth names itself. */
  const towards = new Int32Array(width * height);
  const cost = new Int32Array(width * height);
  const done = new Uint8Array(width * height);
  const heap = createHeap(256);
  towards[berth] = berth + 1;
  heapPush(heap, 0, 0, berth);
  while (heap.size > 0) {
    const tile = heapPop(heap);
    if (done[tile] === 1) continue;
    done[tile] = 1;
    const tx = tile % width;
    const ty = (tile / width) | 0;
    if (tx === 0 || ty === 0 || tx === width - 1 || ty === height - 1) {
      const way = [tile];
      for (let at = tile; at !== berth;) {
        at = (towards[at] as number) - 1;
        way.push(at);
      }
      return way;
    }
    const sides = [tile - width, tile + 1, tile + width, tile - 1];
    for (let i = 0; i < sides.length; i++) {
      const next = sides[i] as number;
      if (open[next] !== 1 || done[next] === 1) continue;
      const total = (cost[tile] as number) + (besideBank(grid, open, next) ? SHORE : DEEP);
      if (towards[next] !== 0 && total >= (cost[next] as number)) continue;
      towards[next] = tile + 1;
      cost[next] = total;
      heapPush(heap, total, 0, next);
    }
  }
  return [];
}

/** The way to the dock in a slot, or an empty list. */
export function wayToDock(ctx: SimContext, slot: number): number[] {
  const { state, content, derived } = ctx;
  const b = state.buildings;
  if (derived.openWater === null) return [];
  const berth = berthOf(state.grid, derived.openWater, kindOf(content, b, slot), b.x[slot] as number, b.y[slot] as number, b.w[slot] as number, b.h[slot] as number);
  return berth < 0 ? [] : waterWay(state.grid, derived.openWater, berth);
}

/** The way from a berth out of the map: the one a boat came by. */
export function wayOut(ctx: SimContext, berth: number): number[] {
  const { openWater } = ctx.derived;
  return openWater === null ? [berth] : waterWay(ctx.state.grid, openWater, berth).reverse();
}

/** Puts a boat on its way. It must be on the first tile of it. */
export function sail(ctx: SimContext, boat: number, way: readonly number[], out: boolean): void {
  const { walkers, routes } = ctx.state;
  const here = walkers.fromTile[boat] as number;
  walkers.state[boat] = out ? WALKER_SAIL_OUT : WALKER_SAIL;
  walkers.toTile[boat] = here;
  walkers.progress[boat] = 0;
  walkers.routePos[boat] = 0;
  listSet(routes, boat, way, way.length);
}
