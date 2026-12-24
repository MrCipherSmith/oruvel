// Struct-of-arrays entity storage (SIM-M7, SIM-X5). A store is one plain object holding
// parallel typed arrays ("columns"); an entity is a slot index into them. There is no
// object per entity and no ECS library.
//
// Ids. An entity id is a positive 32-bit integer: the slot's generation in the high bits
// and the slot index in the low INDEX_BITS bits. A slot's generation goes up each time the
// slot is freed, so an id held after its entity is gone no longer resolves.
//
// Allocation always takes the LOWEST free slot index, and all iteration is by ascending
// index, which keeps entity order identical between runs and after a save and load.
import { SimInvariantError } from "../kernel/errors";
import type { IntArray } from "../kernel/hash";

export const INDEX_BITS = 16;
export const MAX_SLOTS = 1 << INDEX_BITS;
const INDEX_MASK = MAX_SLOTS - 1;
/**
 * Generations wrap inside 14 bits, so that an id, and an id plus one (the form used by
 * columns that must read "none" when zeroed), both stay positive 32-bit integers.
 */
export const GEN_MASK = 0x3fff;

/** "No entity" in any id-valued field or layer. */
export const NO_ENTITY = -1;

/** Fields every store has. `alive` and `gen` are columns like any other. */
export interface SlotStore {
  /** Allocated length of every column. Not state: differs between a fresh and a loaded store. */
  capacity: number;
  /** One past the highest slot index ever used. Columns are meaningful in [0, highWater). */
  highWater: number;
  /** Number of live entities. Derived from `alive`. */
  count: number;
  /** No free slot exists below this index. Derived from `alive`; a search hint only. */
  firstFree: number;
  /** 1 while the slot holds a live entity. */
  alive: Uint8Array;
  /** Generation of the slot. */
  gen: Uint16Array;
}

type ColumnBag = Record<string, IntArray>;

function grown<T extends IntArray>(column: T, capacity: number): T {
  const next = new (column.constructor as new (n: number) => T)(capacity);
  next.set(column);
  return next;
}

/**
 * Takes the lowest free slot, growing every column if needed, and marks it alive. Returns
 * the slot index, or -1 when the store is at MAX_SLOTS. Columns of a free slot are zero.
 */
export function allocSlot(store: SlotStore, columnNames: readonly string[]): number {
  let index = store.firstFree;
  while (index < store.highWater && store.alive[index] === 1) index++;
  if (index === store.highWater) {
    if (index >= MAX_SLOTS) return -1;
    if (index === store.capacity) {
      const capacity = store.capacity * 2 > MAX_SLOTS ? MAX_SLOTS : store.capacity * 2;
      const bag = store as unknown as ColumnBag;
      for (let c = 0; c < columnNames.length; c++) {
        const name = columnNames[c] as string;
        bag[name] = grown(bag[name] as IntArray, capacity);
      }
      store.capacity = capacity;
    }
    store.highWater = index + 1;
  }
  store.alive[index] = 1;
  store.count += 1;
  store.firstFree = index + 1;
  return index;
}

/** Frees a live slot: zeroes its columns and raises its generation. */
export function freeSlot(store: SlotStore, columnNames: readonly string[], index: number): void {
  if (index < 0 || index >= store.highWater || store.alive[index] !== 1) {
    throw new SimInvariantError(`freeSlot: slot ${String(index)} is not alive`);
  }
  const generation = ((store.gen[index] as number) + 1) & GEN_MASK;
  const bag = store as unknown as ColumnBag;
  for (let c = 0; c < columnNames.length; c++) {
    (bag[columnNames[c] as string] as IntArray)[index] = 0;
  }
  store.gen[index] = generation;
  store.count -= 1;
  if (index < store.firstFree) store.firstFree = index;
}

/** The id of the entity in a slot. */
export function idOfSlot(store: SlotStore, index: number): number {
  return ((store.gen[index] as number) << INDEX_BITS) | index;
}

export function slotOfId(id: number): number {
  return id & INDEX_MASK;
}

export function generationOfId(id: number): number {
  return id >>> INDEX_BITS;
}

/** The slot index for an id, or -1 if that entity no longer exists (or the id is NO_ENTITY). */
export function resolveId(store: SlotStore, id: number): number {
  if (id < 0) return -1;
  const index = id & INDEX_MASK;
  if (index >= store.highWater || store.alive[index] !== 1) return -1;
  return (store.gen[index] as number) === id >>> INDEX_BITS ? index : -1;
}

/** Recomputes the derived fields after columns were filled from a save. */
export function recountSlots(store: SlotStore): void {
  let count = 0;
  let firstFree = store.highWater;
  for (let i = 0; i < store.highWater; i++) {
    if (store.alive[i] === 1) count++;
    else if (i < firstFree) firstFree = i;
  }
  store.count = count;
  store.firstFree = firstFree;
}
