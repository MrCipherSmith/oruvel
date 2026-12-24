// "paths.serve": answers waiting path requests within a per-tick budget (SIM-M12).
//
// Each tick the system takes requests from the front of the queue (oldest tick first,
// then ascending walker id) while the tick's budget lasts. A road request costs 1 unit, a
// land request `landRequestUnits`; the cost is known before the search runs and is the
// same whether or not a cache answers it, so the number of requests served in a tick
// depends on the state alone and is the same after a load. A request that does not fit in
// what is left of the budget waits, and so does everything behind it. A request whose
// walker is gone is dropped without cost.
//
// Results are handed over in `ctx.pathResults`, in the order of service. They are valid
// for the rest of the tick only: the systems that follow in the order consume them, and
// the list is emptied when the system runs again. Requests made by those systems are
// served from the next tick on.
//
// A land request is a family on its way in or out, the only walkers that cross open ground:
// routing/familyroute.ts.
//
// The budget and the measurement behind its starting values: kernel/derived.ts.
import { resolveId } from "../entities/stores";
import type { SystemDef } from "../kernel/scheduler";
import type { SimContext } from "../kernel/state";
import { routeForFamily } from "./familyroute";
import { removeRequests } from "./queue";
import { routeOnRoads } from "./roadroute";
import { MODE_LAND } from "./route";

/** The answer to one request. */
export interface PathResult {
  /** Id of the walker that asked. */
  readonly walker: number;
  readonly from: number;
  readonly to: number;
  readonly mode: number;
  /** ROUTE_FOUND or a reason code (routing/route.ts). */
  readonly status: number;
  /** Steps of the route, or -1. */
  readonly cost: number;
  /** The route's tiles from start to goal; empty when none was found. */
  readonly tiles: Int32Array;
}

function servePaths(ctx: SimContext): void {
  const state = ctx.state;
  const derived = ctx.derived;
  const queue = state.pathQueue;
  const results = ctx.pathResults;
  results.length = 0;
  derived.pathUnitsSpent = 0;
  if (queue.count === 0) return;
  const out = derived.route;
  let left = derived.pathBudget;
  let taken = 0;
  while (taken < queue.count) {
    const walker = queue.walker[taken] as number;
    if (resolveId(state.walkers, walker) < 0) {
      taken++;
      continue;
    }
    const mode = queue.mode[taken] as number;
    const units = mode === MODE_LAND ? derived.landRequestUnits : 1;
    if (units > left) break;
    left -= units;
    const from = queue.from[taken] as number;
    const to = queue.to[taken] as number;
    const status = mode === MODE_LAND
      ? routeForFamily(derived.families, derived.land, state.grid, derived.walkable, from, to, ctx.content.walkers.openGroundWeight, out)
      : routeOnRoads(derived.roads, state.grid, from, to, out, true);
    results.push({ walker, from, to, mode, status, cost: out.cost, tiles: out.tiles.slice(0, out.length) });
    taken++;
  }
  derived.pathUnitsSpent = derived.pathBudget - left;
  removeRequests(queue, 0, taken);
}

export const pathServeSystem: SystemDef<SimContext> = { id: "paths.serve", cadence: "tick", staggered: false, run: servePaths };
