// What a walker is doing: the task code in the walker column `state`, and the one way a
// walker is put on a route (a request in the path queue; it stands until the answer comes).
import { idOfSlot } from "../../entities/stores";
import { listClear } from "../../entities/tables";
import type { WalkerStore } from "../../entities/walkers";
import type { SimContext } from "../../kernel/state";
import { requestPath } from "../../routing/queue";

/** A patrol walker wandering out from its building. */
export const WALKER_PATROL = 0;
/** A patrol walker on the shortest way home. */
export const WALKER_RETURN = 1;
/** A carter taking a load to a taker. */
export const WALKER_CART = 2;
/** A carter on the way back to the building it works for. */
export const WALKER_CART_BACK = 3;
/** A buyer on the way to a store. */
export const WALKER_BUY = 4;
/** A buyer bringing what it fetched home. */
export const WALKER_BUY_BACK = 5;
/** A family walking in to a house lot. */
export const WALKER_MIGRATE = 6;
/** A family walking out of the map. */
export const WALKER_LEAVE = 7;
/** A visiting drover on the way to a store (systems/mission/visitors.ts). */
export const WALKER_VISIT = 8;
/** The drover stands by the store, or a procession at its place. Only their own system sends them on. */
export const WALKER_STAND = 9;
/** The drover on the way out of the map. */
export const WALKER_PART = 10;
/** A work crew on the way to a site (systems/works/crews.ts); `stepsLeft` is its number in the lodge. */
export const WALKER_CREW = 11;
/** The crew works at the site. Only "works.day" sends it on. */
export const WALKER_WORK = 12;
/** The crew on the way home. */
export const WALKER_CREW_BACK = 13;
/** The crew with an empty sledge on the way to a block yard. */
export const WALKER_FETCH = 14;
/** The crew drags a block to the site, slowly. */
export const WALKER_HAUL = 15;

/** The procession of a feast on the way to its place (systems/keepers/feast.ts). It stands there as WALKER_STAND. */
export const WALKER_FEAST = 16;
/** The procession on the way home. */
export const WALKER_FEAST_BACK = 17;

/** A boat on the way to a dock, and on the way out of the map. Its way is given to it whole (systems/trade/sailing.ts): water never changes. */
export const WALKER_SAIL = 18;
export const WALKER_SAIL_OUT = 19;

export const onWater = (task: number): boolean => task === WALKER_SAIL || task === WALKER_SAIL_OUT;

/** True for a patrol walker, out or on the way home; every other walker of a building is counted in its `walkersOut`. */
export function onRound(walkers: WalkerStore, slot: number): boolean {
  return walkers.state[slot] === WALKER_PATROL || walkers.state[slot] === WALKER_RETURN;
}

/** Names of the task codes, in code order, for the interface. */
export const WALKER_TASKS = ["patrol", "return", "cart", "cartBack", "buy", "buyBack", "migrate", "leave", "visit", "stand", "part", "crew", "work", "crewBack", "fetch", "haul", "feast", "feastBack", "sail", "sailOut"] as const;

/** Makes a standing walker ask for the way to `goal`. It waits where it stands until "paths.serve" answers. */
export function sendOnRoute(ctx: SimContext, slot: number, goal: number, mode: number): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const here = walkers.fromTile[slot] as number;
  walkers.toTile[slot] = here;
  walkers.progress[slot] = 0;
  walkers.routePos[slot] = 0;
  walkers.waiting[slot] = 1;
  listClear(state.routes, slot);
  requestPath(state.pathQueue, state.tick, idOfSlot(walkers, slot), here, goal, mode);
}
