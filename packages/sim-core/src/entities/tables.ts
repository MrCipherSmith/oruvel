// Two shapes of side storage for the entity stores (architecture.md, "Entity storage":
// kind-specific data lives in side stores keyed by the entity's slot).
//
//  - A WIDE TABLE has a fixed number of integer cells per slot: goods held per building
//    (one cell per good), service timers per house (one cell per service).
//  - SLOT LISTS hold one list of integers of any length per key: the route a walker
//    follows, the patrol traces of a building.
//
// Both are simulation state: saved, loaded and hashed (docs/state-field-checklist.md). A
// free slot reads zero in a wide table and has empty lists, so equal states are equal
// arrays whatever was stored and freed before.
//
// IN A SAVE both are written in a short form (the last section of this file): a wide table
// as its non-zero cells only, lists of tiles as runs of steps. The short form is a pure
// function of the content, so equal states still give equal documents.
import { SimInvariantError } from "../kernel/errors";
import { hashArray, hashInt } from "../kernel/hash";

// ------------------------------------------------------------------------------ wide tables

export interface WideTable<T extends Uint16Array | Int32Array> {
  /** Cells per slot. */
  readonly width: number;
  /** Slots allocated. Not state. */
  rows: number;
  /** Row-major: cell = slot * width + column. */
  data: T;
}

export function createWide<T extends Uint16Array | Int32Array>(make: new (n: number) => T, width: number, rows: number): WideTable<T> {
  return { width, rows, data: new make(width * rows) };
}

/** Makes room for at least `rows` slots, keeping what is there. */
export function growWide<T extends Uint16Array | Int32Array>(table: WideTable<T>, rows: number): void {
  if (rows <= table.rows) return;
  const next = new (table.data.constructor as new (n: number) => T)(table.width * rows);
  next.set(table.data);
  table.data = next;
  table.rows = rows;
}

export function clearWideRow(table: WideTable<Uint16Array | Int32Array>, slot: number): void {
  table.data.fill(0, slot * table.width, (slot + 1) * table.width);
}

/** Sum of the cells of one slot. */
export function wideRowSum(table: WideTable<Uint16Array | Int32Array>, slot: number): number {
  let sum = 0;
  const end = (slot + 1) * table.width;
  for (let i = slot * table.width; i < end; i++) sum += table.data[i] as number;
  return sum;
}

/** Feeds the first `slots` rows of a table to a hash. */
// (The saved form below lists the same cells.)
export function hashWide(h: number, table: WideTable<Uint16Array | Int32Array>, slots: number): number {
  h = hashInt(h, table.width);
  // The non-zero cells, each with its place: rows never allocated read zero like a free
  // slot, so the hash does not depend on how many rows are allocated.
  const end = table.width * (slots < table.rows ? slots : table.rows);
  const data = table.data;
  let count = 0;
  for (let i = 0; i < end; i++) {
    const value = data[i] as number;
    if (value === 0) continue;
    h = hashInt(hashInt(h, i), value);
    count++;
  }
  return hashInt(h, count);
}

// ------------------------------------------------------------------------------- slot lists

export interface SlotLists {
  /** Number of keys allocated. Not state. */
  keys: number;
  /** Per key: number of valid entries of its list. */
  length: Int32Array;
  /** Per key: the entries; allocated lazily and never shrunk (capacity is not state). */
  items: Int32Array[];
}

const EMPTY = new Int32Array(0);

export function createLists(keys: number): SlotLists {
  const items: Int32Array[] = [];
  for (let i = 0; i < keys; i++) items.push(EMPTY);
  return { keys, length: new Int32Array(keys), items };
}

export function growLists(lists: SlotLists, keys: number): void {
  if (keys <= lists.keys) return;
  const length = new Int32Array(keys);
  length.set(lists.length);
  lists.length = length;
  for (let i = lists.keys; i < keys; i++) lists.items.push(EMPTY);
  lists.keys = keys;
}

function room(lists: SlotLists, key: number, n: number): Int32Array {
  if (key < 0 || key >= lists.keys) throw new SimInvariantError(`slot list: no key ${String(key)}`);
  let list = lists.items[key] as Int32Array;
  if (list.length < n) {
    const grown = new Int32Array(n < 8 ? 8 : n * 2);
    grown.set(list.subarray(0, lists.length[key] as number));
    lists.items[key] = grown;
    list = grown;
  }
  return list;
}

/** Replaces the list of a key by the first `n` entries of `values`. */
export function listSet(lists: SlotLists, key: number, values: ArrayLike<number>, n: number): void {
  const list = room(lists, key, n);
  for (let i = 0; i < n; i++) list[i] = values[i] as number;
  lists.length[key] = n;
}

export function listClear(lists: SlotLists, key: number): void {
  lists.length[key] = 0;
}

export function listPush(lists: SlotLists, key: number, value: number): void {
  const n = lists.length[key] as number;
  const list = room(lists, key, n + 1);
  list[n] = value;
  lists.length[key] = n + 1;
}

/** Puts a value in at `index`, which may be the end; what stood from there on moves up by one. */
export function listInsert(lists: SlotLists, key: number, index: number, value: number): void {
  const n = lists.length[key] as number;
  const list = room(lists, key, n + 1);
  list.copyWithin(index + 1, index, n);
  list[index] = value;
  lists.length[key] = n + 1;
}

/** Appends a value and, if the list is then longer than `max`, drops its oldest entry. */
export function listPushBounded(lists: SlotLists, key: number, value: number, max: number): void {
  if (max <= 0) return;
  const n = lists.length[key] as number;
  if (n < max) {
    listPush(lists, key, value);
    return;
  }
  const list = lists.items[key] as Int32Array;
  list.copyWithin(0, n - max + 1, n);
  list[max - 1] = value;
  lists.length[key] = max;
}

export function listLength(lists: SlotLists, key: number): number {
  return lists.length[key] as number;
}

export function listAt(lists: SlotLists, key: number, index: number): number {
  return (lists.items[key] as Int32Array)[index] as number;
}

export function listHas(lists: SlotLists, key: number, value: number): boolean {
  const list = lists.items[key] as Int32Array;
  const n = lists.length[key] as number;
  for (let i = 0; i < n; i++) if (list[i] === value) return true;
  return false;
}

/** Feeds the lists of keys [0, keys) to a hash: the lengths, then every list in key order. */
export function hashLists(h: number, lists: SlotLists, keys: number): number {
  // A key never allocated has an empty list, like a free slot.
  for (let k = 0; k < keys; k++) {
    const n = k < lists.keys ? (lists.length[k] as number) : 0;
    h = hashInt(h, n);
    if (n > 0) h = hashArray(h, lists.items[k] as Int32Array, n);
  }
  return h;
}

/** Drops the first `n` entries of a list. */
export function listDropFront(lists: SlotLists, key: number, n: number): void {
  const length = lists.length[key] as number;
  if (n <= 0) return;
  if (n >= length) {
    lists.length[key] = 0;
    return;
  }
  (lists.items[key] as Int32Array).copyWithin(0, n, length);
  lists.length[key] = length - n;
}

// ------------------------------------------------------------------------- the saved forms

/** A wide table in a save: its non-zero cells in ascending order of slot, then column. */
export interface SavedCells<T extends Uint16Array | Int32Array> {
  /** Cells per slot at the time of saving. */
  width: number;
  slots: Int32Array;
  columns: Uint8Array;
  values: T;
}

export function packWide<T extends Uint16Array | Int32Array>(table: WideTable<T>, slots: number): SavedCells<T> {
  const end = table.width * (slots < table.rows ? slots : table.rows);
  let count = 0;
  for (let i = 0; i < end; i++) if (table.data[i] !== 0) count++;
  const out: SavedCells<T> = {
    width: table.width,
    slots: new Int32Array(count),
    columns: new Uint8Array(count),
    values: new (table.data.constructor as new (n: number) => T)(count),
  };
  let at = 0;
  for (let i = 0; i < end; i++) {
    const value = table.data[i] as number;
    if (value === 0) continue;
    out.slots[at] = (i / table.width) | 0;
    out.columns[at] = i % table.width;
    out.values[at] = value;
    at++;
  }
  return out;
}

/**
 * Lists of tile indices in a save. Only keys with a non-empty list are written. The bytes
 * of one list are a sequence of items:
 *   0                      one entry -1 (the mark that starts a patrol in a trace)
 *   1, tile (4 bytes, low byte first), n (2 bytes), then n steps at 2 bits each, 4 to a
 *      byte from the low bits up: 0 north, 1 east, 2 south, 3 west
 *                          the entry `tile` followed by the n tiles the steps lead to
 * A walked path is one item of a quarter byte per tile.
 */
export interface SavedPaths {
  keys: Int32Array;
  /** Bytes of each key's list. */
  sizes: Int32Array;
  bytes: Uint8Array;
}

const MAX_RUN = 0xffff;

function stepCode(from: number, to: number, width: number): number {
  const d = to - from;
  if (from < 0 || to < 0) return -1;
  if (d === -width) return 0;
  if (d === 1) return 1;
  if (d === width) return 2;
  if (d === -1) return 3;
  return -1;
}

export function packPaths(lists: SlotLists, keys: number, width: number): SavedPaths {
  const outKeys: number[] = [];
  const sizes: number[] = [];
  const bytes: number[] = [];
  for (let k = 0; k < keys && k < lists.keys; k++) {
    const n = lists.length[k] as number;
    if (n === 0) continue;
    const list = lists.items[k] as Int32Array;
    const start = bytes.length;
    let i = 0;
    while (i < n) {
      const first = list[i] as number;
      if (first === -1) {
        bytes.push(0);
        i++;
        continue;
      }
      let steps = 0;
      while (i + steps + 1 < n && steps < MAX_RUN && stepCode(list[i + steps] as number, list[i + steps + 1] as number, width) >= 0) steps++;
      bytes.push(1, first & 0xff, (first >>> 8) & 0xff, (first >>> 16) & 0xff, (first >>> 24) & 0xff, steps & 0xff, steps >>> 8);
      for (let s = 0; s < steps; s += 4) {
        let packed = 0;
        for (let q = 0; q < 4 && s + q < steps; q++) packed |= stepCode(list[i + s + q] as number, list[i + s + q + 1] as number, width) << (q * 2);
        bytes.push(packed);
      }
      i += steps + 1;
    }
    outKeys.push(k);
    sizes.push(bytes.length - start);
  }
  return { keys: Int32Array.from(outKeys), sizes: Int32Array.from(sizes), bytes: Uint8Array.from(bytes) };
}

/**
 * Fills fresh lists from their saved form. Returns false when the form is not one
 * `packPaths` writes for lists of `keys` keys.
 */
export function unpackPaths(lists: SlotLists, saved: SavedPaths, keys: number, width: number): boolean {
  if (saved.keys.length !== saved.sizes.length) return false;
  const bytes = saved.bytes;
  const entries: number[] = [];
  let at = 0;
  let previousKey = -1;
  for (let k = 0; k < saved.keys.length; k++) {
    const key = saved.keys[k] as number;
    const size = saved.sizes[k] as number;
    if (key <= previousKey || key >= keys || size <= 0 || at + size > bytes.length) return false;
    previousKey = key;
    const end = at + size;
    entries.length = 0;
    while (at < end) {
      const item = bytes[at++] as number;
      if (item === 0) {
        entries.push(-1);
        continue;
      }
      if (item !== 1 || at + 6 > end) return false;
      let tile = ((bytes[at] as number) | ((bytes[at + 1] as number) << 8) | ((bytes[at + 2] as number) << 16) | ((bytes[at + 3] as number) << 24)) | 0;
      const steps = (bytes[at + 4] as number) | ((bytes[at + 5] as number) << 8);
      at += 6;
      if (at + ((steps + 3) >> 2) > end) return false;
      entries.push(tile);
      for (let s = 0; s < steps; s++) {
        const code = ((bytes[at + (s >> 2)] as number) >> ((s & 3) * 2)) & 3;
        tile += code === 0 ? -width : code === 1 ? 1 : code === 2 ? width : -1;
        entries.push(tile);
      }
      at += (steps + 3) >> 2;
    }
    listSet(lists, key, entries, entries.length);
  }
  return at === bytes.length;
}
