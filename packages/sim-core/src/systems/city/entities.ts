// The one place where buildings and walkers enter and leave their stores, so that the
// side stores keyed by their slots (goods held, service timers, routes, recent tiles,
// patrol traces) always grow with the store and are empty for a free slot.
import { addBuilding, buildingWalker, removeBuilding, setBuildingWalker } from "../../entities/buildings";
import { NO_ENTITY, idOfSlot, resolveId } from "../../entities/stores";
import { clearWideRow, growLists, growWide, listClear } from "../../entities/tables";
import { addWalker, removeWalker, walkerOwner } from "../../entities/walkers";
import type { SimContext, SimState } from "../../kernel/state";
import { cancelRequest } from "../../routing/queue";
import { onRound } from "../walkers/tasks";

/** Adds a building; returns its slot or -1 when the store is full. */
/** `day` is the day of placement (systems/city/rules.ts, `dayOfTick`). */
export function newBuilding(state: SimState, kind: number, x: number, y: number, w: number, h: number, day: number): number {
  const slot = addBuilding(state.buildings, kind, x, y, w, h);
  if (slot < 0) return -1;
  growWide(state.stock, state.buildings.capacity);
  growWide(state.policy, state.buildings.capacity);
  growWide(state.serviceUntil, state.buildings.capacity);
  if (state.families.on === 1) {
    growWide(state.families.ages, state.buildings.capacity);
    growWide(state.families.seekers, state.buildings.capacity);
  }
  if (state.works.on === 1) growWide(state.works.rows, state.buildings.capacity);
  growLists(state.traces, state.buildings.capacity);
  state.buildings.builtDay[slot] = day > 0xffff ? 0xffff : day;
  return slot;
}

export function dropBuilding(state: SimState, slot: number): void {
  clearWideRow(state.stock, slot);
  clearWideRow(state.policy, slot);
  clearWideRow(state.serviceUntil, slot);
  clearWideRow(state.families.ages, slot);
  clearWideRow(state.families.seekers, slot);
  clearWideRow(state.works.rows, slot);
  listClear(state.traces, slot);
  removeBuilding(state.buildings, slot);
}

/** Adds a walker standing on a tile, tells nobody. Returns its slot or -1 when the store is full. */
export function newWalker(state: SimState, kind: number, ownerId: number, tile: number, stepsLeft: number): number {
  const slot = addWalker(state.walkers, kind, ownerId, tile, stepsLeft);
  if (slot < 0) return -1;
  growLists(state.routes, state.walkers.capacity);
  return slot;
}

/** Adds a walker and reports it. */
export function spawnWalker(ctx: SimContext, kind: number, ownerId: number, tile: number, stepsLeft: number): number {
  const state = ctx.state;
  const slot = newWalker(state, kind, ownerId, tile, stepsLeft);
  if (slot < 0) return -1;
  const width = state.grid.width;
  ctx.events.push({
    kind: "walkerSpawned", id: idOfSlot(state.walkers, slot), walker: kind, owner: ownerId,
    x: tile % width, y: (tile / width) | 0,
  });
  return slot;
}

/**
 * Removes a walker, withdraws its path request, tells its home building, and reports it.
 * What it carried is the caller's business: hand it over first.
 */
export function despawnWalker(ctx: SimContext, slot: number): void {
  const state = ctx.state;
  const walkers = state.walkers;
  const buildings = state.buildings;
  const id = idOfSlot(walkers, slot);
  const owner = resolveId(buildings, walkerOwner(walkers, slot));
  if (owner >= 0) {
    if (buildingWalker(buildings, owner) === id) setBuildingWalker(buildings, owner, NO_ENTITY);
    else if (!onRound(walkers, slot) && (buildings.walkersOut[owner] as number) > 0) buildings.walkersOut[owner] = (buildings.walkersOut[owner] as number) - 1;
  }
  cancelRequest(state.pathQueue, id);
  listClear(state.routes, slot);
  removeWalker(walkers, slot);
  ctx.events.push({ kind: "walkerDespawned", id });
}
