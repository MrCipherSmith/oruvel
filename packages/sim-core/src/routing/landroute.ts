// Shortest routes off the roads, for walker kinds that may cross open ground: integer A*
// over the tiles of ONE region (grid/regions.ts). A step to an edge-neighbour costs 1; the
// open list is ordered by f = g + h with h = the Manhattan distance to the goal, ties by
// smaller h, then by smaller tile index. Tiles under water and ground that cannot be
// walked are in no region, so they are never entered.
import { NO_ENTITY } from "../entities/stores";
import type { Grid } from "../grid/grid";
import { createHeap, heapPop, heapPush } from "./heap";
import type { MinHeap } from "./heap";
import { neighbour } from "./roadgraph";
import { ROUTE_FLOODED, ROUTE_FOUND, ROUTE_NONE, ROUTE_NOT_ON_ROAD, routeFail, routePush, routeReserve } from "./route";
import type { RouteOut } from "./route";

export interface LandRouter {
  heap: MinHeap;
  /** Per tile: search number in which `best` and `cameFrom` were written. */
  seen: Int32Array;
  settled: Int32Array;
  best: Int32Array;
  cameFrom: Int32Array;
  searchNumber: number;
  stats: { searches: number; settledTiles: number };
}

export function createLandRouter(tiles: number): LandRouter {
  return {
    heap: createHeap(1024),
    seen: new Int32Array(tiles),
    settled: new Int32Array(tiles),
    best: new Int32Array(tiles),
    cameFrom: new Int32Array(tiles),
    searchNumber: 0,
    stats: { searches: 0, settledTiles: 0 },
  };
}

/**
 * The shortest way on foot from tile `from` to tile `to` inside their region. With
 * `aroundBuildings` the way never enters a tile covered by a building, except the goal
 * tile itself. Fills `out` and returns its status.
 */
export function routeOnLand(
  router: LandRouter, grid: Grid, from: number, to: number, aroundBuildings: boolean, out: RouteOut, wantTiles: boolean,
): number {
  const width = grid.width;
  const height = grid.height;
  const tiles = width * height;
  const { region, flood, occupant } = grid.layers;
  if (from < 0 || to < 0 || from >= tiles || to >= tiles) return routeFail(out, ROUTE_NOT_ON_ROAD);
  if (flood[from] !== 0 || flood[to] !== 0) return routeFail(out, ROUTE_FLOODED);
  const home = region[from] as number;
  if (home === 0 || region[to] === 0) return routeFail(out, ROUTE_NOT_ON_ROAD);
  if (region[to] !== home) return routeFail(out, ROUTE_NONE);
  out.status = ROUTE_FOUND;
  out.length = 0;
  if (from === to) {
    out.cost = 0;
    if (wantTiles) routePush(out, from);
    return ROUTE_FOUND;
  }

  if (router.searchNumber === 0x7fffffff) {
    router.seen.fill(0);
    router.settled.fill(0);
    router.searchNumber = 0;
  }
  const search = ++router.searchNumber;
  router.stats.searches += 1;
  const { heap, seen, settled, best, cameFrom } = router;
  const goalX = to % width;
  const goalY = (to / width) | 0;
  heap.size = 0;
  seen[from] = search;
  best[from] = 0;
  cameFrom[from] = -1;
  const dx0 = (from % width) - goalX;
  const dy0 = ((from / width) | 0) - goalY;
  const h0 = (dx0 < 0 ? -dx0 : dx0) + (dy0 < 0 ? -dy0 : dy0);
  heapPush(heap, h0, h0, from);
  let cost = -1;
  while (heap.size > 0) {
    const t = heapPop(heap);
    if (settled[t] === search) continue;
    settled[t] = search;
    router.stats.settledTiles += 1;
    if (t === to) {
      cost = best[t] as number;
      break;
    }
    const ng = (best[t] as number) + 1;
    for (let d = 0; d < 4; d++) {
      const n = neighbour(width, height, t, d);
      if (n < 0 || region[n] !== home || settled[n] === search) continue;
      if (aroundBuildings && n !== to && occupant[n] !== NO_ENTITY) continue;
      if (seen[n] === search && ng >= (best[n] as number)) continue;
      seen[n] = search;
      best[n] = ng;
      cameFrom[n] = t;
      const dx = (n % width) - goalX;
      const dy = ((n / width) | 0) - goalY;
      const h = (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy);
      heapPush(heap, ng + h, h, n);
    }
  }
  // Buildings can close a way that the region alone would allow.
  if (cost < 0) return routeFail(out, ROUTE_NONE);
  out.cost = cost;
  if (!wantTiles) return ROUTE_FOUND;
  routeReserve(out, cost + 1);
  out.length = cost + 1;
  let i = cost;
  for (let t = to; t !== -1; t = cameFrom[t] as number) out.tiles[i--] = t;
  return ROUTE_FOUND;
}
