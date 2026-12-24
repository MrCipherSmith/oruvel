// Shortest routes on roads: integer A* over the junction graph, a small cache of
// node-to-node results, and the assembly of the tile list a walker follows.
//
// A step from a road tile to a neighbouring road tile costs 1. The search between two
// nodes orders its open list by f = g + h with h = the Manhattan distance between the
// node's tile and the goal's tile (never more than the true cost, since every step moves
// one tile), ties by smaller h, then by smaller node index. The result is therefore one
// fixed route among equally short ones, the same on every run and after a load.
//
// The cache is keyed by (from node, to node) and is emptied whenever the graph is rebuilt
// for a new road version. It only remembers results of a pure function, so a hit and a
// miss give the same answer; the per-tick budget (routing/serve.ts) never depends on it.
import type { Grid } from "../grid/grid";
import { SimInvariantError } from "../kernel/errors";
import { createHeap, heapPop, heapPush } from "./heap";
import type { MinHeap } from "./heap";
import { buildRoadGraph, createRoadGraph } from "./roadgraph";
import type { RoadGraph } from "./roadgraph";
import { ROUTE_FLOODED, ROUTE_FOUND, ROUTE_NONE, ROUTE_NOT_ON_ROAD, routeFail, routePush } from "./route";
import type { RouteOut } from "./route";

/** Number of cache slots (a power of two). Small on purpose: routes repeat between few places. */
const CACHE_SLOTS = 512;

export interface RoadRouter {
  graph: RoadGraph;
  /** Raised whenever the `road` layer or the set of road tiles under water changes. */
  roadVersion: number;
  heap: MinHeap;
  /** Per node: search number in which `best` and `via` were written. */
  seen: Int32Array;
  /** Per node: search number in which the node was settled. */
  settled: Int32Array;
  best: Int32Array;
  /** Per node: edge * 2 + (0 when walked from A to B, 1 from B to A) of the step that reached it. */
  via: Int32Array;
  searchNumber: number;
  cacheFrom: Int32Array;
  cacheTo: Int32Array;
  cacheCost: Int32Array;
  /** Per slot: the steps of the route as `via` codes, from the start node on. */
  cacheSteps: Int32Array[];
  /** Counters for tests and the developer overlay. Not state; nothing reads them in rule code. */
  stats: { builds: number; searches: number; cacheHits: number; settledNodes: number };
}

export function createRoadRouter(tiles: number): RoadRouter {
  const cacheSteps: Int32Array[] = [];
  const empty = new Int32Array(0);
  for (let i = 0; i < CACHE_SLOTS; i++) cacheSteps.push(empty);
  return {
    graph: createRoadGraph(tiles),
    roadVersion: 0,
    heap: createHeap(256),
    seen: new Int32Array(0),
    settled: new Int32Array(0),
    best: new Int32Array(0),
    via: new Int32Array(0),
    searchNumber: 0,
    cacheFrom: new Int32Array(CACHE_SLOTS).fill(-1),
    cacheTo: new Int32Array(CACHE_SLOTS).fill(-1),
    cacheCost: new Int32Array(CACHE_SLOTS),
    cacheSteps,
    stats: { builds: 0, searches: 0, cacheHits: 0, settledNodes: 0 },
  };
}

/** The graph for the current road version, rebuilt first if it is out of date. */
export function currentRoadGraph(router: RoadRouter, grid: Grid): RoadGraph {
  const graph = router.graph;
  if (graph.version !== router.roadVersion) {
    buildRoadGraph(graph, grid, router.roadVersion);
    router.stats.builds += 1;
    router.cacheFrom.fill(-1);
    router.cacheTo.fill(-1);
    if (router.seen.length < graph.nodeCount) {
      router.seen = new Int32Array(graph.nodeCount);
      router.settled = new Int32Array(graph.nodeCount);
      router.best = new Int32Array(graph.nodeCount);
      router.via = new Int32Array(graph.nodeCount);
      router.searchNumber = 0;
    }
  }
  return graph;
}

function manhattan(width: number, a: number, b: number): number {
  const dx = (a % width) - (b % width);
  const dy = ((a / width) | 0) - ((b / width) | 0);
  return (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy);
}

function cacheSlot(from: number, to: number): number {
  return (Math.imul(from, 0x9e3779b1) ^ Math.imul(to, 0x85ebca6b)) >>> 23; // top 9 bits: 0 .. 511
}

/**
 * Cost of the shortest way from node `from` to node `to`, or -1 when there is none. The
 * steps of the way are afterwards in the cache slot returned by `cacheSlot(from, to)`.
 */
function nodeRoute(router: RoadRouter, graph: RoadGraph, width: number, from: number, to: number): number {
  const slot = cacheSlot(from, to);
  if (router.cacheFrom[slot] === from && router.cacheTo[slot] === to) {
    router.stats.cacheHits += 1;
    return router.cacheCost[slot] as number;
  }
  router.stats.searches += 1;
  let cost = -1;
  let steps = 0;
  if (from === to) {
    cost = 0;
  } else {
    if (router.searchNumber === 0x7fffffff) {
      router.seen.fill(0);
      router.settled.fill(0);
      router.searchNumber = 0;
    }
    const search = ++router.searchNumber;
    const { heap, seen, settled, best, via } = router;
    const { nodeTile, nodeEdge, edgeA, edgeB, edgeLen } = graph;
    const goalTile = nodeTile[to] as number;
    heap.size = 0;
    seen[from] = search;
    best[from] = 0;
    via[from] = -1;
    const h0 = manhattan(width, nodeTile[from] as number, goalTile);
    heapPush(heap, h0, h0, from);
    while (heap.size > 0) {
      const node = heapPop(heap);
      if (settled[node] === search) continue;
      settled[node] = search;
      router.stats.settledNodes += 1;
      if (node === to) {
        cost = best[node] as number;
        break;
      }
      const g = best[node] as number;
      for (let d = 0; d < 4; d++) {
        const e = nodeEdge[node * 4 + d] as number;
        if (e < 0) continue;
        const a = edgeA[e] as number;
        const b = edgeB[e] as number;
        if (a === b) continue; // a ring back to the same node leads nowhere new
        const other = a === node ? b : a;
        if (settled[other] === search) continue;
        const ng = g + (edgeLen[e] as number);
        if (seen[other] === search && ng >= (best[other] as number)) continue;
        seen[other] = search;
        best[other] = ng;
        via[other] = e * 2 + (a === node ? 0 : 1);
        const h = manhattan(width, nodeTile[other] as number, goalTile);
        heapPush(heap, ng + h, h, other);
      }
    }
    if (cost >= 0) {
      for (let n = to; n !== from;) {
        const code = via[n] as number;
        steps += 1;
        n = ((code & 1) === 0 ? edgeA[code >> 1] : edgeB[code >> 1]) as number;
      }
    }
  }
  let list = router.cacheSteps[slot] as Int32Array;
  if (list.length < steps) {
    list = new Int32Array(steps < 8 ? 8 : steps * 2);
    router.cacheSteps[slot] = list;
  }
  if (cost > 0) {
    const { via } = router;
    const { edgeA, edgeB } = graph;
    let i = steps;
    for (let n = to; n !== from;) {
      const code = via[n] as number;
      list[--i] = code;
      n = ((code & 1) === 0 ? edgeA[code >> 1] : edgeB[code >> 1]) as number;
    }
  }
  router.cacheFrom[slot] = from;
  router.cacheTo[slot] = to;
  router.cacheCost[slot] = cost;
  return cost;
}

/** Appends the tiles of edge `e` after position `fromPos` up to and including `toPos`. */
function appendRun(graph: RoadGraph, e: number, fromPos: number, toPos: number, out: RouteOut): void {
  const start = graph.edgeStart[e] as number;
  if (fromPos <= toPos) {
    for (let p = fromPos + 1; p <= toPos; p++) routePush(out, graph.edgeTiles[start + p] as number);
  } else {
    for (let p = fromPos - 1; p >= toPos; p--) routePush(out, graph.edgeTiles[start + p] as number);
  }
}

// Ends of a search: a tile is either a node, or lies inside an edge and can leave it by
// either end. Reused between calls.
const startNode = new Int32Array(2);
const startCost = new Int32Array(2);
const goalNode = new Int32Array(2);
const goalCost = new Int32Array(2);

function ends(graph: RoadGraph, tile: number, node: Int32Array, cost: Int32Array): number {
  const n = graph.nodeOfTile[tile] as number;
  if (n >= 0) {
    node[0] = n;
    cost[0] = 0;
    return 1;
  }
  const e = graph.edgeOfTile[tile] as number;
  if (e < 0) throw new SimInvariantError(`road graph: usable road tile ${String(tile)} is neither a node nor inside an edge`);
  const p = graph.posOfTile[tile] as number;
  node[0] = graph.edgeA[e] as number;
  cost[0] = p;
  node[1] = graph.edgeB[e] as number;
  cost[1] = (graph.edgeLen[e] as number) - p;
  return 2;
}

/**
 * The shortest route on usable roads from tile `from` to tile `to`. Fills `out` and
 * returns its status: ROUTE_FOUND, or the reason (not on a road, not connected, under
 * water). With `wantTiles` false only status and cost are filled.
 */
export function routeOnRoads(router: RoadRouter, grid: Grid, from: number, to: number, out: RouteOut, wantTiles: boolean): number {
  const tiles = grid.width * grid.height;
  const { road, flood } = grid.layers;
  if (from < 0 || to < 0 || from >= tiles || to >= tiles || road[from] === 0 || road[to] === 0) {
    return routeFail(out, ROUTE_NOT_ON_ROAD);
  }
  if (flood[from] !== 0 || flood[to] !== 0) return routeFail(out, ROUTE_FLOODED);
  const graph = currentRoadGraph(router, grid);
  if (graph.comp[from] !== graph.comp[to]) {
    return routeFail(out, graph.fullComp[from] === graph.fullComp[to] ? ROUTE_FLOODED : ROUTE_NONE);
  }
  out.status = ROUTE_FOUND;
  out.length = 0;
  if (from === to) {
    out.cost = 0;
    if (wantTiles) routePush(out, from);
    return ROUTE_FOUND;
  }

  const width = grid.width;
  const starts = ends(graph, from, startNode, startCost);
  const goals = ends(graph, to, goalNode, goalCost);
  // Candidates in a fixed order: straight along a shared edge first, then each pair of ends.
  let bestCost = -1;
  let bestStart = -1;
  let bestGoal = -1;
  const sharedEdge = graph.edgeOfTile[from] as number;
  if (starts === 2 && goals === 2 && sharedEdge === graph.edgeOfTile[to]) {
    const d = (graph.posOfTile[from] as number) - (graph.posOfTile[to] as number);
    bestCost = d < 0 ? -d : d;
  }
  for (let s = 0; s < starts; s++) {
    for (let g = 0; g < goals; g++) {
      const between = nodeRoute(router, graph, width, startNode[s] as number, goalNode[g] as number);
      if (between < 0) continue;
      const total = (startCost[s] as number) + between + (goalCost[g] as number);
      if (bestCost < 0 || total < bestCost) {
        bestCost = total;
        bestStart = s;
        bestGoal = g;
      }
    }
  }
  if (bestCost < 0) throw new SimInvariantError("road graph: no route inside one component");
  out.cost = bestCost;
  if (!wantTiles) return ROUTE_FOUND;

  routePush(out, from);
  if (bestStart < 0) {
    appendRun(graph, sharedEdge, graph.posOfTile[from] as number, graph.posOfTile[to] as number, out);
    return ROUTE_FOUND;
  }
  if (starts === 2) {
    const e = graph.edgeOfTile[from] as number;
    appendRun(graph, e, graph.posOfTile[from] as number, bestStart === 0 ? 0 : (graph.edgeLen[e] as number), out);
  }
  const a = startNode[bestStart] as number;
  const b = goalNode[bestGoal] as number;
  // Asking again is a cache hit unless another pair overwrote the slot; either way the
  // slot then holds this pair's steps.
  const between = nodeRoute(router, graph, width, a, b);
  const steps = router.cacheSteps[cacheSlot(a, b)] as Int32Array;
  let walked = 0;
  for (let i = 0; walked < between; i++) {
    const code = steps[i] as number;
    const e = code >> 1;
    const length = graph.edgeLen[e] as number;
    if ((code & 1) === 0) appendRun(graph, e, 0, length, out);
    else appendRun(graph, e, length, 0, out);
    walked += length;
  }
  if (goals === 2) {
    const e = graph.edgeOfTile[to] as number;
    appendRun(graph, e, bestGoal === 0 ? 0 : (graph.edgeLen[e] as number), graph.posOfTile[to] as number, out);
  }
  if (out.length !== bestCost + 1) throw new SimInvariantError("road route: tile list and cost disagree");
  return ROUTE_FOUND;
}
