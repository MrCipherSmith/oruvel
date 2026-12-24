// The way of a family into the valley or out of it (D_families_take_the_road): over open
// ground to a road, and by road from there on.
//
// One end of the way is a tile of the town's roads: the road tile that gives the lot its
// access (coming), or the one the family sets out from (leaving). Every usable road tile
// joined to that end belongs to ITS ROADS. The search has two parts:
//
//  1. A walk through its roads from that end gives each of their tiles its distance by road
//     and the next tile on the way there.
//  2. A* from the other end (the edge of the map) over the region's free ground. A step on
//     open ground costs `openWeight`, a step on a road tile 1, whether that road leads
//     anywhere or not. A tile of its roads is an end of this part: it costs its distance by
//     road on top, and the search never goes through it.
//
// So a family walks on open ground only up to the first tile of its roads and never leaves
// them again, and among the places where it could join them it takes the one with the
// smallest sum of (open steps x openWeight + road steps). `openWeight` is what makes a road
// that is only a little longer the better way. Ties: the smaller estimate of what is left,
// then the smaller tile index, as in every search here (routing/heap.ts); by road, the
// neighbour met first in the order north, east, south, west.
//
// WITHOUT SUCH ROADS (neither end is on a usable road: a lot whose road is under water, a
// family whose road was taken up) the way leads over open ground all along, on whatever
// road tiles lie near it. It never enters the river or a building, and no flooded ground from
// dry ground. A building at the goal is reached at whichever of its tiles is nearest. A family that the flood has caught where it
// stands wades out: from its flooded tile over flooded ground that is dry at low water, up
// to the first dry tile of the region its way leads through.
//
// COST. Part 1 visits each road tile once, part 2 each ground tile at most once. The path
// queue charges it like any request across open ground, so at most one is served per tick.
import { NO_ENTITY } from "../entities/stores";
import type { Grid } from "../grid/grid";
import { heapPop, heapPush } from "./heap";
import type { LandRouter } from "./landroute";
import { neighbour } from "./roadgraph";
import { ROUTE_FLOODED, ROUTE_FOUND, ROUTE_NONE, ROUTE_NOT_ON_ROAD, routeFail, routePush } from "./route";
import type { RouteOut } from "./route";

export interface FamilyRouter {
  /** Per tile: the search in which `byRoad` and `onward` were written. */
  marked: Int32Array;
  /** Per tile of its roads: steps by road to the end that lies on them. */
  byRoad: Int32Array;
  /** Per tile of its roads: the next tile towards that end, or -1 at the end itself. */
  onward: Int32Array;
  /** Working memory: the tiles in the order they are met. */
  line: Int32Array;
}

export function createFamilyRouter(tiles: number): FamilyRouter {
  return { marked: new Int32Array(tiles), byRoad: new Int32Array(tiles), onward: new Int32Array(tiles), line: new Int32Array(tiles) };
}

/** Fills `out` with the way from `from` to `to` and returns its status. The cost is the number of steps. */
export function routeForFamily(
  router: FamilyRouter, land: LandRouter, grid: Grid, walkable: Uint8Array, from: number, to: number, openWeight: number, out: RouteOut,
): number {
  const width = grid.width;
  const height = grid.height;
  const tiles = width * height;
  const { region, flood, occupant, road, terrain } = grid.layers;
  if (from < 0 || to < 0 || from >= tiles || to >= tiles) return routeFail(out, ROUTE_NOT_ON_ROAD);
  if (flood[to] !== 0) return routeFail(out, ROUTE_FLOODED);
  const wading = flood[from] !== 0;
  const home = region[to] as number;
  if (home === 0 || (!wading && region[from] === 0)) return routeFail(out, ROUTE_NOT_ON_ROAD);
  if (!wading && region[from] !== home) return routeFail(out, ROUTE_NONE);

  // A family that comes has its goal on the road, one that leaves its start.
  const leaving = road[to] === 0 && road[from] !== 0 && !wading;
  const end = leaving ? from : to;
  const start = leaving ? to : from;

  if (land.searchNumber === 0x7fffffff) {
    land.seen.fill(0);
    land.settled.fill(0);
    router.marked.fill(0);
    land.searchNumber = 0;
  }
  const search = ++land.searchNumber;
  land.stats.searches += 1;

  // 1. Its roads, or the tiles of the building at the goal, each an end of the way.
  const { marked, byRoad, onward, line } = router;
  marked[end] = search;
  byRoad[end] = 0;
  onward[end] = -1;
  let x0 = end % width;
  let x1 = x0;
  let y0 = (end / width) | 0;
  let y1 = y0;
  const goalBuilding = leaving ? NO_ENTITY : (occupant[end] as number);
  if (goalBuilding !== NO_ENTITY) {
    let count = 1;
    line[0] = end;
    for (let k = 0; k < count; k++) {
      const t = line[k] as number;
      const x = t % width;
      const y = (t / width) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let d = 0; d < 4; d++) {
        const n = neighbour(width, height, t, d);
        if (n < 0 || occupant[n] !== goalBuilding || marked[n] === search) continue;
        marked[n] = search;
        byRoad[n] = 0;
        onward[n] = -1;
        line[count++] = n;
      }
    }
  } else if (road[end] !== 0) {
    let count = 1;
    line[0] = end;
    for (let k = 0; k < count; k++) {
      const t = line[k] as number;
      for (let d = 0; d < 4; d++) {
        const n = neighbour(width, height, t, d);
        if (n < 0 || road[n] === 0 || flood[n] !== 0 || region[n] !== home || marked[n] === search) continue;
        marked[n] = search;
        byRoad[n] = (byRoad[t] as number) + 1;
        onward[n] = t;
        line[count++] = n;
      }
    }
  }

  // 2. Over the ground to one of their tiles.
  const { heap, seen, settled, best, cameFrom } = land;
  heap.size = 0;
  seen[start] = search;
  best[start] = 0;
  cameFrom[start] = -1;
  heapPush(heap, 0, 0, start);
  let joined = -1;
  while (heap.size > 0) {
    const t = heapPop(heap);
    if (settled[t] === search) continue;
    settled[t] = search;
    land.stats.settledTiles += 1;
    if (marked[t] === search) {
      joined = t;
      break;
    }
    const g = best[t] as number;
    for (let d = 0; d < 4; d++) {
      const n = neighbour(width, height, t, d);
      if (n < 0 || settled[n] === search) continue;
      if (region[n] !== home && !(flood[t] !== 0 && flood[n] !== 0 && walkable[terrain[n] as number] === 1)) continue;
      const own = marked[n] === search;
      if (!own && occupant[n] !== NO_ENTITY) continue;
      const ng = g + (road[n] !== 0 && flood[n] === 0 ? 1 : openWeight);
      if (seen[n] === search && ng >= (best[n] as number)) continue;
      seen[n] = search;
      best[n] = ng;
      cameFrom[n] = t;
      // What is left: known by road, else no less than the straight distance.
      const x = n % width;
      const y = (n / width) | 0;
      const h = own ? (byRoad[n] as number)
        : (x < x0 ? x0 - x : x > x1 ? x - x1 : 0) + (y < y0 ? y0 - y : y > y1 ? y - y1 : 0);
      heapPush(heap, ng + h, h, n);
    }
  }
  if (joined < 0) return routeFail(out, wading ? ROUTE_FLOODED : ROUTE_NONE);

  // The tiles from the start to the join, then by road to the end; turned round for a family that leaves.
  out.status = ROUTE_FOUND;
  out.length = 0;
  for (let t = joined; t !== -1; t = cameFrom[t] as number) routePush(out, t);
  turn(out);
  for (let t = onward[joined] as number; t !== -1; t = onward[t] as number) routePush(out, t);
  if (leaving) turn(out);
  out.cost = out.length - 1;
  return ROUTE_FOUND;
}

function turn(out: RouteOut): void {
  const { tiles } = out;
  for (let a = 0, b = out.length - 1; a < b; a++, b--) {
    const t = tiles[a] as number;
    tiles[a] = tiles[b] as number;
    tiles[b] = t;
  }
}
