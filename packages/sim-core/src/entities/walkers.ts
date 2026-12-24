// WalkerStore: one row per walker. Position is (fromTile, toTile, progress) in integer
// sub-steps; the renderer interpolates between the two tiles (architecture.md, "Walkers").
import { SimInvariantError } from "../kernel/errors";
import { allocSlot, freeSlot } from "./stores";
import type { SlotStore } from "./stores";

export interface WalkerStore extends SlotStore {
  /** Index into ContentDb.walkers.kinds. */
  kind: Uint16Array;
  /** What the walker is doing: one of the WALKER_* task codes (systems/walkers/tasks.ts); 0 = on patrol. */
  state: Uint8Array;
  /** Id of the home building, stored PLUS ONE so that a zeroed slot means none. */
  ownerPlusOne: Int32Array;
  /** Tile index the walker is leaving. */
  fromTile: Int32Array;
  /** Tile index the walker is heading for. Equal to fromTile while standing. */
  toTile: Int32Array;
  /** Ticks spent on the current tile-to-tile move, 0 .. ticksPerTile - 1. */
  progress: Uint16Array;
  /** Tiles the walker may still walk. */
  stepsLeft: Int32Array;
  /** Id of the building it is going to, stored PLUS ONE; 0 = none. */
  targetPlusOne: Int32Array;
  /** The good it carries, as a good index PLUS ONE; 0 = nothing. */
  goodPlusOne: Uint8Array;
  /** Units it carries; for a vendor, units it may still hand out this round; for a family, its people. */
  amount: Uint16Array;
  /** Index into its route (state.routes) of the tile it stands on or is leaving. */
  routePos: Int32Array;
  /** 1 while it stands and waits for the answer to a path request. */
  waiting: Uint8Array;
}

type WalkerColumn = Exclude<keyof WalkerStore, "capacity" | "highWater" | "count" | "firstFree">;

/** Every column in canonical order: serialisation, hashing, growth and freeing walk this list. */
export const WALKER_COLUMN_NAMES = [
  "alive", "gen", "kind", "state", "ownerPlusOne", "fromTile", "toTile", "progress", "stepsLeft",
  "targetPlusOne", "goodPlusOne", "amount", "routePos", "waiting",
] as const;

// Compile-time check: the list above names every column of the store.
type MissingColumn = Exclude<WalkerColumn, (typeof WALKER_COLUMN_NAMES)[number]>;
const allColumnsListed: MissingColumn extends never ? true : never = true;
void allColumnsListed;

export function createWalkerStore(capacity: number): WalkerStore {
  if (capacity < 1) throw new SimInvariantError("store capacity must be positive");
  return {
    capacity, highWater: 0, count: 0, firstFree: 0,
    alive: new Uint8Array(capacity),
    gen: new Uint16Array(capacity),
    kind: new Uint16Array(capacity),
    state: new Uint8Array(capacity),
    ownerPlusOne: new Int32Array(capacity),
    fromTile: new Int32Array(capacity),
    toTile: new Int32Array(capacity),
    progress: new Uint16Array(capacity),
    stepsLeft: new Int32Array(capacity),
    targetPlusOne: new Int32Array(capacity),
    goodPlusOne: new Uint8Array(capacity),
    amount: new Uint16Array(capacity),
    routePos: new Int32Array(capacity),
    waiting: new Uint8Array(capacity),
  };
}

/** Adds a walker standing on a tile and returns its slot index, or -1 when the store is full. */
export function addWalker(store: WalkerStore, kind: number, ownerId: number, tile: number, stepsLeft: number): number {
  const index = allocSlot(store, WALKER_COLUMN_NAMES);
  if (index < 0) return -1;
  store.kind[index] = kind;
  store.ownerPlusOne[index] = ownerId + 1;
  store.fromTile[index] = tile;
  store.toTile[index] = tile;
  store.stepsLeft[index] = stepsLeft;
  return index;
}

export function removeWalker(store: WalkerStore, index: number): void {
  freeSlot(store, WALKER_COLUMN_NAMES, index);
}

/** Id of a walker's home building, or NO_ENTITY. */
export function walkerOwner(store: WalkerStore, index: number): number {
  return (store.ownerPlusOne[index] as number) - 1;
}
