// What a path search answers. A failed search always names a reason (FR-ROAD-04,
// FR-WALK-07): the reasons are text keys, so the interface can show them as they are.
import type { TextKey } from "@rc/content";

/** Why no route was found. Each is a text key in the message catalogues. */
export const ROUTE_FAIL_REASONS = [
  /** The start or the goal is not on a road (road search), or not on ground that can be walked (land search). */
  "route.notOnRoad",
  /** Start and goal are not connected. */
  "route.none",
  /** A way exists, but water stands on it now (or on the start or the goal). */
  "route.flooded",
] as const;
export type RouteFailReason = (typeof ROUTE_FAIL_REASONS)[number] & TextKey;

/** Status codes of a search: 0 = found, else the index of the reason in ROUTE_FAIL_REASONS plus one. */
export const ROUTE_FOUND = 0;
export const ROUTE_NOT_ON_ROAD = 1;
export const ROUTE_NONE = 2;
export const ROUTE_FLOODED = 3;

export function routeFailReason(status: number): RouteFailReason | null {
  return status === ROUTE_FOUND ? null : (ROUTE_FAIL_REASONS[status - 1] ?? "route.none");
}

/** How a walker may move. */
export const MODE_ROAD = 0;
/** Over open ground to a road and by road from there (routing/familyroute.ts). */
export const MODE_LAND = 1;

/** Output of one search; reused between searches. */
export interface RouteOut {
  status: number;
  /** Number of steps from start to goal (0 when they are the same tile), or -1. */
  cost: number;
  /** Number of valid entries in `tiles`: cost + 1 when found, else 0. */
  length: number;
  /** The tiles of the route from start to goal, both included. */
  tiles: Int32Array;
}

export function createRouteOut(): RouteOut {
  return { status: ROUTE_NONE, cost: -1, length: 0, tiles: new Int32Array(64) };
}

export function routeFail(out: RouteOut, status: number): number {
  out.status = status;
  out.cost = -1;
  out.length = 0;
  return status;
}

export function routePush(out: RouteOut, tile: number): void {
  if (out.length === out.tiles.length) {
    const grown = new Int32Array(out.tiles.length * 2);
    grown.set(out.tiles);
    out.tiles = grown;
  }
  out.tiles[out.length++] = tile;
}

/** Makes room for at least `length` tiles, keeping what is there. */
export function routeReserve(out: RouteOut, length: number): void {
  if (out.tiles.length >= length) return;
  let capacity = out.tiles.length;
  while (capacity < length) capacity *= 2;
  const grown = new Int32Array(capacity);
  grown.set(out.tiles);
  out.tiles = grown;
}
