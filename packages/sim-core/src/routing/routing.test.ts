// M1-13: the road graph, integer A*, the route cache, nearest-taker search, off-road
// search inside a region, and the request queue with its per-tick budget (SIM-M12).
import { loadBaseContent } from "@rc/content";
import type { MapDoc } from "@rc/content";
import { describe, expect, it } from "vitest";
import { addBuilding } from "../entities/buildings";
import { idOfSlot } from "../entities/stores";
import { addWalker, removeWalker } from "../entities/walkers";
import { buildRegions } from "../grid/regions";
import { contextFor, newCity } from "../kernel/context";
import { checkDerived } from "../kernel/derived";
import type { SimContext } from "../kernel/state";
import { hashState } from "../serialize/canonical";
import { decodeState } from "../serialize/decode";
import { encodeState } from "../serialize/encode";
import { routeOnLand } from "./landroute";
import { findRequest, requestPath } from "./queue";
import { currentRoadGraph, routeOnRoads } from "./roadroute";
import {
  MODE_LAND, MODE_ROAD, ROUTE_FLOODED, ROUTE_FOUND, ROUTE_NONE, ROUTE_NOT_ON_ROAD, createRouteOut,
} from "./route";
import { pathServeSystem } from "./serve";
import { takerField } from "./takers";

const content = loadBaseContent();
const MISSION = { id: "routing-test" };

/** A map from rows of letters: `.` land (height 2), `~` river (height 0). */
function mapOf(rows: readonly string[]): MapDoc {
  const width = rows[0]?.length ?? 0;
  const terrain = new Uint8Array(width * rows.length);
  const height = new Uint8Array(width * rows.length);
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    terrain[y * width + x] = letter === "~" ? 1 : 0;
    height[y * width + x] = letter === "~" ? 0 : 2;
  }));
  return { id: "routing-test", width, height: rows.length, terrainIds: ["land", "river"], layers: { terrain, height } };
}

function city(rows: readonly string[]): SimContext {
  return newCity(content, mapOf(rows), MISSION, 11);
}

function open(width: number, height: number): SimContext {
  return city(new Array<string>(height).fill(".".repeat(width)));
}

/** Lays road tiles straight into the layer, as a command would, and raises the road version. */
function lay(ctx: SimContext, ...runs: readonly (readonly [x0: number, y0: number, x1: number, y1: number])[]): void {
  const { width } = ctx.state.grid;
  for (const [x0, y0, x1, y1] of runs) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) ctx.state.grid.layers.road[y * width + x] = 1;
    }
  }
  ctx.derived.roads.roadVersion += 1;
}

/** Puts water on tiles, as the flood system would, and raises the road version. */
function drown(ctx: SimContext, ...tiles: readonly (readonly [x: number, y: number])[]): void {
  const grid = ctx.state.grid;
  for (const [x, y] of tiles) grid.layers.flood[y * grid.width + x] = 1;
  ctx.derived.roads.roadVersion += 1;
  ctx.derived.regionCount = buildRegions(grid, ctx.derived.walkable, grid.layers.region, ctx.derived.stack);
}

const at = (ctx: SimContext, x: number, y: number): number => y * ctx.state.grid.width + x;

/** Plain breadth-first search over usable road tiles: the reference the graph search must match. */
function referenceSteps(ctx: SimContext, from: number, to: number): number {
  const { width, height, layers } = ctx.state.grid;
  const usable = (t: number): boolean => layers.road[t] !== 0 && layers.flood[t] === 0;
  if (!usable(from) || !usable(to)) return -1;
  const distance = new Int32Array(width * height).fill(-1);
  const queue = [from];
  distance[from] = 0;
  for (let head = 0; head < queue.length; head++) {
    const t = queue[head] ?? 0;
    if (t === to) return distance[t] ?? -1;
    const x = t % width;
    const next = [t - width, x + 1 < width ? t + 1 : -1, t + width, x > 0 ? t - 1 : -1];
    for (const n of next) {
      if (n < 0 || n >= width * height || !usable(n) || distance[n] !== -1) continue;
      distance[n] = (distance[t] ?? 0) + 1;
      queue.push(n);
    }
  }
  return -1;
}

/** A small generator for test layouts (tests use no real randomness). */
function sequence(seed: number): (bound: number) => number {
  let value = seed >>> 0;
  return (bound) => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return Math.floor((value / 4294967296) * bound);
  };
}

function tangle(seed: number, width = 28, height = 18, runs = 26): SimContext {
  const ctx = open(width, height);
  const next = sequence(seed);
  for (let i = 0; i < runs; i++) {
    const x = next(width);
    const y = next(height);
    if (next(2) === 0) lay(ctx, [x, y, Math.min(width - 1, x + 2 + next(12)), y]);
    else lay(ctx, [x, y, x, Math.min(height - 1, y + 2 + next(9))]);
  }
  return ctx;
}

describe("road graph", () => {
  it("makes nodes of dead ends and junctions and edges of the runs between them", () => {
    const ctx = open(9, 7);
    lay(ctx, [0, 3, 8, 3], [4, 0, 4, 6]);
    const graph = currentRoadGraph(ctx.derived.roads, ctx.state.grid);
    expect(graph.nodeCount).toBe(5);
    expect(graph.edgeCount).toBe(4);
    // Nodes are numbered in ascending tile order: north end, west end, crossing, east end, south end.
    expect(Array.from(graph.nodeTile.slice(0, 5))).toEqual([at(ctx, 4, 0), at(ctx, 0, 3), at(ctx, 4, 3), at(ctx, 8, 3), at(ctx, 4, 6)]);
    expect(Array.from(graph.edgeLen.slice(0, 4)).sort()).toEqual([3, 3, 4, 4]);
    expect(graph.nodeOfTile[at(ctx, 2, 3)]).toBe(-1);
    expect(graph.edgeOfTile[at(ctx, 2, 3)]).toBeGreaterThanOrEqual(0);
  });

  it("gives a closed ring one node, on its lowest tile, and one edge around", () => {
    const ctx = open(8, 6);
    lay(ctx, [1, 1, 5, 1], [1, 4, 5, 4], [1, 1, 1, 4], [5, 1, 5, 4]);
    const graph = currentRoadGraph(ctx.derived.roads, ctx.state.grid);
    expect(graph.nodeCount).toBe(1);
    expect(graph.nodeTile[0]).toBe(at(ctx, 1, 1));
    expect(graph.edgeCount).toBe(1);
    expect(graph.edgeLen[0]).toBe(14);
    // Both ways round the ring are found.
    const out = createRouteOut();
    expect(routeOnRoads(ctx.derived.roads, ctx.state.grid, at(ctx, 2, 1), at(ctx, 1, 2), out, true)).toBe(ROUTE_FOUND);
    expect(out.cost).toBe(2);
    expect(routeOnRoads(ctx.derived.roads, ctx.state.grid, at(ctx, 3, 1), at(ctx, 3, 4), out, true)).toBe(ROUTE_FOUND);
    expect(out.cost).toBe(7);
  });

  it("does not depend on the order in which the roads were laid", () => {
    const a = open(12, 8);
    lay(a, [0, 2, 11, 2], [3, 0, 3, 7], [8, 2, 8, 7], [3, 6, 8, 6]);
    const b = open(12, 8);
    lay(b, [3, 6, 8, 6], [8, 2, 8, 7], [3, 0, 3, 7], [0, 2, 11, 2]);
    const ga = currentRoadGraph(a.derived.roads, a.state.grid);
    const gb = currentRoadGraph(b.derived.roads, b.state.grid);
    expect(Array.from(ga.nodeTile.slice(0, ga.nodeCount))).toEqual(Array.from(gb.nodeTile.slice(0, gb.nodeCount)));
    expect(Array.from(ga.edgeLen.slice(0, ga.edgeCount))).toEqual(Array.from(gb.edgeLen.slice(0, gb.edgeCount)));
    expect(Array.from(ga.nodeEdge.slice(0, ga.nodeCount * 4))).toEqual(Array.from(gb.nodeEdge.slice(0, gb.nodeCount * 4)));
  });
});

describe("routes on roads (integer A* over the junction graph)", () => {
  it("are as short as a breadth-first search over the tiles, and are walkable tile by tile", () => {
    let compared = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const ctx = tangle(seed);
      const { width, layers } = ctx.state.grid;
      const roadTiles: number[] = [];
      layers.road.forEach((value, t) => { if (value !== 0) roadTiles.push(t); });
      const next = sequence(seed * 77);
      const out = createRouteOut();
      for (let i = 0; i < 220; i++) {
        const from = roadTiles[next(roadTiles.length)] ?? 0;
        const to = roadTiles[next(roadTiles.length)] ?? 0;
        const reference = referenceSteps(ctx, from, to);
        const status = routeOnRoads(ctx.derived.roads, ctx.state.grid, from, to, out, true);
        if (reference < 0) {
          expect(status).toBe(ROUTE_NONE);
          expect(out.length).toBe(0);
          continue;
        }
        expect(status).toBe(ROUTE_FOUND);
        expect(out.cost, `seed ${String(seed)}: ${String(from)} -> ${String(to)}`).toBe(reference);
        expect(out.length).toBe(reference + 1);
        expect(out.tiles[0]).toBe(from);
        expect(out.tiles[out.length - 1]).toBe(to);
        for (let k = 1; k < out.length; k++) {
          const a = out.tiles[k - 1] ?? 0;
          const b = out.tiles[k] ?? 0;
          expect(layers.road[b]).not.toBe(0);
          expect(Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width))).toBe(1);
        }
        compared++;
      }
      expect(checkDerived(ctx.state, ctx.derived, content)).toEqual([]);
    }
    expect(compared).toBeGreaterThan(600);
  });

  it("remembers node-to-node results until the roads change, with the same answer either way", () => {
    const ctx = tangle(9);
    const grid = ctx.state.grid;
    const router = ctx.derived.roads;
    const roadTiles: number[] = [];
    grid.layers.road.forEach((value, t) => { if (value !== 0) roadTiles.push(t); });
    const from = roadTiles[0] ?? 0;
    let to = from;
    for (const candidate of roadTiles) if (referenceSteps(ctx, from, candidate) > referenceSteps(ctx, from, to)) to = candidate;
    const first = createRouteOut();
    const second = createRouteOut();
    routeOnRoads(router, grid, from, to, first, true);
    const searches = router.stats.searches;
    expect(searches).toBeGreaterThan(0);
    routeOnRoads(router, grid, from, to, second, true);
    expect(router.stats.searches).toBe(searches); // answered from the cache
    expect(router.stats.cacheHits).toBeGreaterThan(0);
    expect(Array.from(second.tiles.slice(0, second.length))).toEqual(Array.from(first.tiles.slice(0, first.length)));

    // A new road raises the road version: the graph is rebuilt and the cache forgotten.
    const builds = router.stats.builds;
    lay(ctx, [0, 0, grid.width - 1, 0], [0, 0, 0, grid.height - 1], [grid.width - 1, 0, grid.width - 1, grid.height - 1]);
    routeOnRoads(router, grid, from, to, second, true);
    expect(router.stats.builds).toBe(builds + 1);
    expect(router.stats.searches).toBeGreaterThan(searches);
    expect(second.cost).toBe(referenceSteps(ctx, from, to));
    expect(second.cost).toBeLessThanOrEqual(first.cost);
  });

  it("says why there is no route: not on a road, not connected, or under water (FR-ROAD-04)", () => {
    const ctx = open(12, 5);
    lay(ctx, [0, 1, 11, 1], [0, 3, 4, 3]);
    const grid = ctx.state.grid;
    const out = createRouteOut();
    const ask = (fx: number, fy: number, tx: number, ty: number): number =>
      routeOnRoads(ctx.derived.roads, grid, at(ctx, fx, fy), at(ctx, tx, ty), out, true);
    expect(ask(0, 1, 11, 1)).toBe(ROUTE_FOUND);
    expect(out.cost).toBe(11);
    expect(ask(0, 0, 11, 1)).toBe(ROUTE_NOT_ON_ROAD);
    expect(ask(0, 1, 2, 3)).toBe(ROUTE_NONE);
    // Water on the street: both ends are dry, the way between them is not.
    drown(ctx, [6, 1]);
    expect(ask(0, 1, 11, 1)).toBe(ROUTE_FLOODED);
    expect(out.cost).toBe(-1);
    expect(ask(0, 1, 5, 1)).toBe(ROUTE_FOUND);
    expect(ask(0, 1, 6, 1)).toBe(ROUTE_FLOODED); // the goal itself is under water
    expect(ask(0, 1, 2, 3)).toBe(ROUTE_NONE); // never connected, water or not
    // A dry way round is taken when there is one.
    lay(ctx, [5, 1, 5, 2], [5, 2, 7, 2], [7, 1, 7, 2]);
    expect(ask(0, 1, 11, 1)).toBe(ROUTE_FOUND);
    expect(out.cost).toBe(13);
    for (let k = 0; k < out.length; k++) expect(grid.layers.flood[out.tiles[k] ?? 0]).toBe(0);
  });
});

describe("regions and routes on open land", () => {
  it("numbers regions by their first tile and keeps water out of every region", () => {
    const ctx = city([
      "....~~....",
      "....~~....",
      "....~~....",
    ]);
    const { region } = ctx.state.grid.layers;
    expect(ctx.derived.regionCount).toBe(2);
    expect(region[at(ctx, 0, 0)]).toBe(1);
    expect(region[at(ctx, 9, 2)]).toBe(2);
    expect(region[at(ctx, 4, 1)]).toBe(0);
    drown(ctx, [2, 0], [2, 1], [2, 2]);
    expect(ctx.derived.regionCount).toBe(3);
    expect(region[at(ctx, 2, 1)]).toBe(0);
    expect(region[at(ctx, 3, 1)]).toBe(2);
    expect(region[at(ctx, 9, 2)]).toBe(3);
  });

  it("finds the shortest way inside a region, around buildings, and none across the river", () => {
    const ctx = city([
      "........~~....",
      "........~~....",
      "........~~....",
      "........~~....",
      "........~~....",
    ]);
    const grid = ctx.state.grid;
    const out = createRouteOut();
    const ask = (fx: number, fy: number, tx: number, ty: number, around = true): number =>
      routeOnLand(ctx.derived.land, grid, at(ctx, fx, fy), at(ctx, tx, ty), around, out, true);
    expect(ask(0, 2, 7, 2)).toBe(ROUTE_FOUND);
    expect(out.cost).toBe(7);
    expect(ask(0, 2, 12, 2)).toBe(ROUTE_NONE); // another region: known without searching
    expect(ctx.derived.land.stats.searches).toBe(1);
    expect(ask(0, 2, 8, 2)).toBe(ROUTE_NOT_ON_ROAD); // the river is no ground to walk on

    // A wall of buildings from the top edge down to row 3 leaves a gap at the bottom.
    const well = content.buildings.findIndex((b) => b.id === "well");
    for (let y = 0; y <= 3; y++) {
      const slot = addBuilding(ctx.state.buildings, well, 4, y);
      grid.layers.occupant[at(ctx, 4, y)] = idOfSlot(ctx.state.buildings, slot);
    }
    expect(ask(0, 2, 7, 2)).toBe(ROUTE_FOUND);
    expect(out.cost).toBe(11);
    for (let k = 0; k < out.length; k++) expect(grid.layers.occupant[out.tiles[k] ?? 0]).toBe(-1);
    expect(ask(0, 2, 4, 2)).toBe(ROUTE_FOUND); // the goal may be a building's own tile
    expect(out.cost).toBe(4);
    expect(ask(0, 2, 7, 2, false)).toBe(ROUTE_FOUND); // a walker that ignores buildings goes straight
    expect(out.cost).toBe(7);
    // Close the gap: the region still joins both sides, the search finds no way.
    const slot = addBuilding(ctx.state.buildings, well, 4, 4);
    grid.layers.occupant[at(ctx, 4, 4)] = idOfSlot(ctx.state.buildings, slot);
    expect(ask(0, 2, 7, 2)).toBe(ROUTE_NONE);
  });
});

describe("nearest taker", () => {
  it("gives every road tile its nearest taker, the lowest id on a tie, and skips takers under water", () => {
    const ctx = open(11, 3);
    lay(ctx, [0, 1, 10, 1]);
    const grid = ctx.state.grid;
    const search = ctx.derived.takers;
    const tiles = Int32Array.from([at(ctx, 10, 1), at(ctx, 0, 1), at(ctx, 4, 1)]);
    const ids = Int32Array.from([30, 20, 10]);
    const field = takerField(search, grid, ctx.derived.roads.roadVersion, 0, 1, tiles, ids, 3);
    expect(field.taker[at(ctx, 1, 1)]).toBe(20);
    expect(field.distance[at(ctx, 1, 1)]).toBe(1);
    expect(field.taker[at(ctx, 2, 1)]).toBe(10); // two steps from 20 and from 10: the lower id
    expect(field.taker[at(ctx, 7, 1)]).toBe(10); // three steps from 10 and from 30
    expect(field.taker[at(ctx, 8, 1)]).toBe(30);
    expect(field.distance[at(ctx, 5, 0)]).toBe(-1); // not a road
    // The same list in another order gives the same field.
    const again = takerField(search, grid, ctx.derived.roads.roadVersion, 1, 1, Int32Array.from([at(ctx, 4, 1), at(ctx, 10, 1), at(ctx, 0, 1)]), Int32Array.from([10, 30, 20]), 3);
    expect(Array.from(again.taker)).toEqual(Array.from(field.taker));
    // Kept until the roads or the takers change.
    const builds = search.stats.builds;
    takerField(search, grid, ctx.derived.roads.roadVersion, 0, 1, tiles, ids, 3);
    expect(search.stats.builds).toBe(builds);
    drown(ctx, [4, 1]);
    const wet = takerField(search, grid, ctx.derived.roads.roadVersion, 0, 1, tiles, ids, 3);
    expect(search.stats.builds).toBe(builds + 1);
    expect(wet.taker[at(ctx, 2, 1)]).toBe(20);
    expect(wet.taker[at(ctx, 7, 1)]).toBe(30);
    expect(wet.distance[at(ctx, 4, 1)]).toBe(-1);
    takerField(search, grid, ctx.derived.roads.roadVersion, 0, 2, tiles, ids, 2);
    expect(search.stats.builds).toBe(builds + 2);
  });
});

// ------------------------------------------------------------------- the request queue

interface Served {
  tick: number;
  walker: number;
  status: number;
  cost: number;
  tiles: number[];
}

/** A street grid on 40 x 30 with `count` walkers standing on road tiles. */
function busyTown(count: number): { ctx: SimContext; walkerIds: number[]; roadTiles: number[] } {
  const ctx = open(40, 30);
  for (let y = 1; y < 30; y += 4) lay(ctx, [0, y, 39, y]);
  for (let x = 2; x < 40; x += 5) lay(ctx, [x, 1, x, 29]);
  const roadTiles: number[] = [];
  ctx.state.grid.layers.road.forEach((value, t) => { if (value !== 0) roadTiles.push(t); });
  const walkerIds: number[] = [];
  for (let i = 0; i < count; i++) {
    const slot = addWalker(ctx.state.walkers, 0, -1, roadTiles[(i * 7) % roadTiles.length] ?? 0, 50);
    walkerIds.push(idOfSlot(ctx.state.walkers, slot));
  }
  return { ctx, walkerIds, roadTiles };
}

/** All walkers ask at once: nine in ten for a road route, the rest for a way across open land. */
function burst(ctx: SimContext, walkerIds: readonly number[], roadTiles: readonly number[]): void {
  // Asked in descending id order on purpose: service order must not follow asking order.
  for (let i = walkerIds.length - 1; i >= 0; i--) {
    const from = roadTiles[(i * 7) % roadTiles.length] ?? 0;
    const to = roadTiles[(i * 131 + 17) % roadTiles.length] ?? 0;
    requestPath(ctx.state.pathQueue, ctx.state.tick, walkerIds[i] ?? 0, from, to, i % 10 === 9 ? MODE_LAND : MODE_ROAD);
  }
}

/** Runs "paths.serve" tick by tick until the queue is empty. `reloadAt` saves and loads at that tick. */
function serveAll(start: SimContext, reloadAt = -1): { served: Served[]; perTick: number[]; unitsPerTick: number[]; ctx: SimContext } {
  let ctx = start;
  const served: Served[] = [];
  const perTick: number[] = [];
  const unitsPerTick: number[] = [];
  for (let guard = 0; ctx.state.pathQueue.count > 0; guard++) {
    if (guard > 10000) throw new Error("the queue never empties");
    if (ctx.state.tick === reloadAt) ctx = contextFor(decodeState(encodeState(ctx.state, content), content), content, null);
    pathServeSystem.run(ctx, 0, 1);
    perTick.push(ctx.pathResults.length);
    unitsPerTick.push(ctx.derived.pathUnitsSpent);
    for (const result of ctx.pathResults) {
      served.push({ tick: ctx.state.tick, walker: result.walker, status: result.status, cost: result.cost, tiles: Array.from(result.tiles) });
    }
    ctx.state.tick += 1;
  }
  return { served, perTick, unitsPerTick, ctx };
}

describe("path request queue (SIM-M12)", () => {
  it("a burst of 500 requests never exceeds the budget in one tick", () => {
    const { ctx, walkerIds, roadTiles } = busyTown(500);
    burst(ctx, walkerIds, roadTiles);
    expect(ctx.state.pathQueue.count).toBe(500);
    const budget = ctx.derived.pathBudget;
    const landUnits = ctx.derived.landRequestUnits;
    expect([budget, landUnits]).toEqual([16, 12]);
    const { served, perTick, unitsPerTick } = serveAll(ctx);

    expect(served.length).toBe(500);
    expect(Math.max(...unitsPerTick)).toBeLessThanOrEqual(budget);
    expect(Math.max(...perTick)).toBeLessThanOrEqual(budget);
    // 450 road requests at 1 unit and 50 land requests at 12 units are 1,050 units of work:
    // at 16 a tick that is at least 66 ticks, and the burst is spread, not served at once.
    expect(perTick.length).toBeGreaterThanOrEqual(Math.ceil((450 + 50 * landUnits) / budget));
    expect(perTick[0]).toBeLessThan(500);
    // While requests wait, a tick stops only when the next request no longer fits.
    for (let t = 0; t + 1 < unitsPerTick.length; t++) expect(unitsPerTick[t]).toBeGreaterThan(budget - landUnits);
    // Served in walker-id order, whatever the order of asking.
    expect(served.map((s) => s.walker)).toEqual([...walkerIds].sort((a, b) => a - b));
    for (const s of served) {
      expect(s.status).toBe(ROUTE_FOUND);
      expect(s.tiles.length).toBe(s.cost + 1);
    }
    expect(ctx.state.pathQueue.count).toBe(0);
  });

  it("gives identical results on every run, and after a save and load in the middle of the burst", () => {
    const run = (reloadAt: number): { served: Served[]; hash: number } => {
      const { ctx, walkerIds, roadTiles } = busyTown(500);
      burst(ctx, walkerIds, roadTiles);
      const result = serveAll(ctx, reloadAt);
      return { served: result.served, hash: hashState(result.ctx.state) };
    };
    const first = run(-1);
    const second = run(-1);
    expect(second.served).toEqual(first.served);
    expect(second.hash).toBe(first.hash);
    // The loaded city starts with an empty route cache and a fresh graph: same answers, same ticks.
    const reloaded = run(7);
    expect(reloaded.served).toEqual(first.served);
    expect(reloaded.hash).toBe(first.hash);
  });

  it("serves older requests first, then ascending walker id; one request per walker", () => {
    const { ctx, walkerIds, roadTiles } = busyTown(6);
    const [a, b, c, d, e, f] = walkerIds as [number, number, number, number, number, number];
    const ask = (walker: number, mode = MODE_ROAD): void =>
      requestPath(ctx.state.pathQueue, ctx.state.tick, walker, roadTiles[3] ?? 0, roadTiles[90] ?? 0, mode);
    ctx.state.tick = 5;
    ask(e);
    ask(b);
    ctx.state.tick = 6;
    ask(a);
    ask(f);
    ask(c);
    ask(b); // asks again: its old request is withdrawn, the new one waits with tick 6
    ctx.state.tick = 7;
    ask(d);
    expect(ctx.state.pathQueue.count).toBe(6);
    expect(findRequest(ctx.state.pathQueue, b)).toBe(2);
    expect(checkDerived(ctx.state, ctx.derived, content)).toEqual([]);
    const { served } = serveAll(ctx);
    expect(served.map((s) => s.walker)).toEqual([e, a, b, c, f, d]);
  });

  it("drops the request of a walker that is gone, at no cost", () => {
    const { ctx, walkerIds, roadTiles } = busyTown(20);
    burst(ctx, walkerIds, roadTiles);
    for (let i = 0; i < 4; i++) removeWalker(ctx.state.walkers, i);
    pathServeSystem.run(ctx, 0, 1);
    const gone = new Set(walkerIds.slice(0, 4));
    expect(ctx.pathResults.some((r) => gone.has(r.walker))).toBe(false);
    expect(ctx.pathResults.length).toBeGreaterThan(0);
    expect(ctx.pathResults[0]?.walker).toBe(walkerIds[4]);
  });

  it("answers a request that has no route with its reason", () => {
    const { ctx, walkerIds, roadTiles } = busyTown(3);
    const road = roadTiles[0] ?? 0;
    requestPath(ctx.state.pathQueue, 0, walkerIds[0] ?? 0, road, 0, MODE_ROAD); // tile 0 is not a road
    drown(ctx, [2, 5]);
    requestPath(ctx.state.pathQueue, 0, walkerIds[1] ?? 0, road, at(ctx, 2, 5), MODE_ROAD);
    requestPath(ctx.state.pathQueue, 0, walkerIds[2] ?? 0, 0, at(ctx, 2, 5), MODE_LAND);
    pathServeSystem.run(ctx, 0, 1);
    expect(ctx.pathResults.map((r) => r.status)).toEqual([ROUTE_NOT_ON_ROAD, ROUTE_FLOODED, ROUTE_FLOODED]);
    expect(ctx.pathResults.every((r) => r.cost === -1 && r.tiles.length === 0)).toBe(true);
  });
});
