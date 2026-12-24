// The road graph: the usable road tiles compressed to junction nodes (architecture.md,
// "Walkers", pathfinding). It is derived data, a pure function of the `road` and `flood`
// layers, rebuilt when the road version changes.
//
// A road tile is USABLE when no water stands on it (FR-ROAD-04). The graph is built over
// usable tiles only:
//  - a NODE is a usable road tile that does not have exactly two usable road neighbours
//    (a dead end, a T, a crossing, a lone tile), plus one chosen tile on every closed ring
//    that has no such tile (its lowest tile index);
//  - an EDGE is a run of tiles from one node to another through tiles that each have
//    exactly two usable neighbours. It lists its tiles from end A to end B, both nodes
//    included; its length is the number of steps. A ring gives an edge from a node back
//    to itself.
// Nodes are numbered in ascending tile order (ring nodes after all others); edges in the
// order they are met when each node's exits are walked north, east, south, west. Nothing
// depends on the order in which roads were laid.
//
// Two component labels per tile tell "no road connection at all" from "a road connection
// that is under water now": `comp` over usable tiles, `fullComp` over all road tiles.
import type { Grid } from "../grid/grid";
import { SimInvariantError } from "../kernel/errors";

export interface RoadGraph {
  /** The road version this graph was built for, or -1 before the first build. */
  version: number;
  nodeCount: number;
  edgeCount: number;
  /** Per tile: its node index, or -1. */
  nodeOfTile: Int32Array;
  /** Per tile: the edge it lies inside (not as an end), or -1. */
  edgeOfTile: Int32Array;
  /** Per tile inside an edge: its position along the edge, 1 .. length - 1. */
  posOfTile: Int32Array;
  /** Per tile: component of the usable road network, from 0, or -1. */
  comp: Int32Array;
  /** Per tile: component of the road network with the water ignored, from 0, or -1. */
  fullComp: Int32Array;
  /** Per node: its tile. */
  nodeTile: Int32Array;
  /** Per node and direction (north, east, south, west): the edge leaving that way, or -1. */
  nodeEdge: Int32Array;
  /** Per edge: node at each end, number of steps, and where its tiles start in `edgeTiles`. */
  edgeA: Int32Array;
  edgeB: Int32Array;
  edgeLen: Int32Array;
  edgeStart: Int32Array;
  /** Tiles of all edges, each from A to B with both ends: edgeLen + 1 entries per edge. */
  edgeTiles: Int32Array;
  /** Working memory: 1 for usable road tiles. */
  usable: Uint8Array;
  /** Working memory for the component labelling. */
  stack: Int32Array;
}

export function createRoadGraph(tiles: number): RoadGraph {
  return {
    version: -1,
    nodeCount: 0,
    edgeCount: 0,
    nodeOfTile: new Int32Array(tiles),
    edgeOfTile: new Int32Array(tiles),
    posOfTile: new Int32Array(tiles),
    comp: new Int32Array(tiles),
    fullComp: new Int32Array(tiles),
    nodeTile: new Int32Array(0),
    nodeEdge: new Int32Array(0),
    edgeA: new Int32Array(0),
    edgeB: new Int32Array(0),
    edgeLen: new Int32Array(0),
    edgeStart: new Int32Array(0),
    edgeTiles: new Int32Array(0),
    usable: new Uint8Array(tiles),
    stack: new Int32Array(tiles),
  };
}

/** The neighbour of a tile in direction 0 north, 1 east, 2 south, 3 west, or -1 off the map. */
export function neighbour(width: number, height: number, t: number, direction: number): number {
  switch (direction) {
    case 0: return t >= width ? t - width : -1;
    case 1: return t % width + 1 < width ? t + 1 : -1;
    case 2: return t + width < width * height ? t + width : -1;
    default: return t % width > 0 ? t - 1 : -1;
  }
}

/** Labels the connected pieces of the tiles with `mask[t] == 1`; other tiles get -1. */
function labelComponents(width: number, height: number, mask: Uint8Array, out: Int32Array, stack: Int32Array): void {
  const tiles = width * height;
  out.fill(-1);
  let next = 0;
  for (let start = 0; start < tiles; start++) {
    if (mask[start] !== 1 || out[start] !== -1) continue;
    const label = next++;
    let top = 0;
    stack[top++] = start;
    out[start] = label;
    while (top > 0) {
      const t = stack[--top] as number;
      for (let d = 0; d < 4; d++) {
        const n = neighbour(width, height, t, d);
        if (n < 0 || mask[n] !== 1 || out[n] !== -1) continue;
        out[n] = label;
        stack[top++] = n;
      }
    }
  }
}

/** Rebuilds the graph from the `road` and `flood` layers and stamps it with `version`. */
export function buildRoadGraph(graph: RoadGraph, grid: Grid, version: number): void {
  const width = grid.width;
  const height = grid.height;
  const tiles = width * height;
  const { road, flood } = grid.layers;
  const usable = graph.usable;

  // Component labels: first with the water ignored, then over usable tiles only.
  let usableCount = 0;
  for (let t = 0; t < tiles; t++) usable[t] = road[t] !== 0 ? 1 : 0;
  labelComponents(width, height, usable, graph.fullComp, graph.stack);
  for (let t = 0; t < tiles; t++) {
    if (usable[t] === 1 && flood[t] !== 0) usable[t] = 0;
    usableCount += usable[t] as number;
  }
  labelComponents(width, height, usable, graph.comp, graph.stack);

  // Upper bounds: every usable tile may be a node, a node has at most four exits and an
  // edge uses two of them, and the tile lists hold each inner tile once plus two ends.
  if (graph.nodeTile.length < usableCount) {
    graph.nodeTile = new Int32Array(usableCount);
    graph.nodeEdge = new Int32Array(usableCount * 4);
    graph.edgeA = new Int32Array(usableCount * 2);
    graph.edgeB = new Int32Array(usableCount * 2);
    graph.edgeLen = new Int32Array(usableCount * 2);
    graph.edgeStart = new Int32Array(usableCount * 2);
    graph.edgeTiles = new Int32Array(usableCount * 5);
  }
  const { nodeOfTile, edgeOfTile, posOfTile, nodeTile, nodeEdge, edgeA, edgeB, edgeLen, edgeStart, edgeTiles } = graph;
  nodeOfTile.fill(-1);
  edgeOfTile.fill(-1);
  posOfTile.fill(0);
  let nodeCount = 0;
  let edgeCount = 0;
  let poolLength = 0;

  const addNode = (t: number): number => {
    const n = nodeCount++;
    nodeTile[n] = t;
    nodeOfTile[t] = n;
    nodeEdge[n * 4] = -1;
    nodeEdge[n * 4 + 1] = -1;
    nodeEdge[n * 4 + 2] = -1;
    nodeEdge[n * 4 + 3] = -1;
    return n;
  };

  /** Follows the run that leaves node `n` in `direction` and records it as one edge. */
  const trace = (n: number, direction: number): void => {
    if (nodeEdge[n * 4 + direction] !== -1) return;
    let previous = nodeTile[n] as number;
    let current = neighbour(width, height, previous, direction);
    if (current < 0 || usable[current] !== 1) return;
    const e = edgeCount++;
    const start = poolLength;
    edgeTiles[poolLength++] = previous;
    let arrivedBy = direction;
    while (nodeOfTile[current] === -1) {
      edgeOfTile[current] = e;
      posOfTile[current] = poolLength - start;
      edgeTiles[poolLength++] = current;
      // An inner tile has exactly two usable neighbours: go on to the one we did not come from.
      let next = -1;
      for (let d = 0; d < 4; d++) {
        const candidate = neighbour(width, height, current, d);
        if (candidate < 0 || candidate === previous || usable[candidate] !== 1) continue;
        next = candidate;
        arrivedBy = d;
        break;
      }
      if (next < 0) throw new SimInvariantError("road graph: a run of road tiles ends without a node");
      previous = current;
      current = next;
    }
    edgeTiles[poolLength++] = current;
    const b = nodeOfTile[current] as number;
    edgeA[e] = n;
    edgeB[e] = b;
    edgeLen[e] = poolLength - start - 1;
    edgeStart[e] = start;
    nodeEdge[n * 4 + direction] = e;
    nodeEdge[b * 4 + ((arrivedBy + 2) & 3)] = e;
  };

  for (let t = 0; t < tiles; t++) {
    if (usable[t] !== 1) continue;
    let degree = 0;
    for (let d = 0; d < 4; d++) {
      const n = neighbour(width, height, t, d);
      if (n >= 0 && usable[n] === 1) degree++;
    }
    if (degree !== 2) addNode(t);
  }
  const plainNodes = nodeCount;
  for (let n = 0; n < plainNodes; n++) {
    for (let d = 0; d < 4; d++) trace(n, d);
  }
  // What is left are closed rings without any junction: one node each, on the lowest tile.
  for (let t = 0; t < tiles; t++) {
    if (usable[t] !== 1 || nodeOfTile[t] !== -1 || edgeOfTile[t] !== -1) continue;
    const n = addNode(t);
    for (let d = 0; d < 4; d++) trace(n, d);
  }

  graph.nodeCount = nodeCount;
  graph.edgeCount = edgeCount;
  graph.version = version;
}

/** True when two graphs describe the same network. Used by the debug check. */
export function sameRoadGraph(a: RoadGraph, b: RoadGraph): boolean {
  if (a.nodeCount !== b.nodeCount || a.edgeCount !== b.edgeCount) return false;
  const tiles = a.nodeOfTile.length;
  if (tiles !== b.nodeOfTile.length) return false;
  for (let t = 0; t < tiles; t++) {
    if (a.nodeOfTile[t] !== b.nodeOfTile[t] || a.edgeOfTile[t] !== b.edgeOfTile[t] || a.posOfTile[t] !== b.posOfTile[t]) return false;
    if (a.comp[t] !== b.comp[t] || a.fullComp[t] !== b.fullComp[t]) return false;
  }
  for (let n = 0; n < a.nodeCount; n++) {
    if (a.nodeTile[n] !== b.nodeTile[n]) return false;
    for (let d = 0; d < 4; d++) if (a.nodeEdge[n * 4 + d] !== b.nodeEdge[n * 4 + d]) return false;
  }
  for (let e = 0; e < a.edgeCount; e++) {
    if (a.edgeA[e] !== b.edgeA[e] || a.edgeB[e] !== b.edgeB[e] || a.edgeLen[e] !== b.edgeLen[e]) return false;
  }
  return true;
}
