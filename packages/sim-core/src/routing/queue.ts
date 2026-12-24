// The queue of path requests (SIM-M12). It is simulation STATE: a walker that waits for a
// route when the game is saved still waits after the load, so the queue is saved, loaded
// and hashed (docs/state-field-checklist.md).
//
// One request per walker; asking again replaces the earlier request and goes to the back.
// The queue is kept sorted by (tick asked, walker id): older requests first, and requests
// of the same tick in ascending walker id. That order, and not the order in which systems
// happened to ask, is the order of service.
import { SimInvariantError } from "../kernel/errors";

export interface PathQueue {
  /** Allocated length of every column. Not state. */
  capacity: number;
  /** Number of waiting requests; columns are meaningful in [0, count). */
  count: number;
  /** Id of the walker that asks. */
  walker: Int32Array;
  /** Start tile. */
  from: Int32Array;
  /** Goal tile. */
  to: Int32Array;
  /** MODE_ROAD or MODE_LAND (routing/route.ts). */
  mode: Uint8Array;
  /** Tick at which the request was made. */
  tick: Int32Array;
}

/** Every column in canonical order: serialisation and hashing walk this list. */
export const PATH_QUEUE_COLUMN_NAMES = ["walker", "from", "to", "mode", "tick"] as const;

type QueueColumn = Exclude<keyof PathQueue, "capacity" | "count">;
type MissingColumn = Exclude<QueueColumn, (typeof PATH_QUEUE_COLUMN_NAMES)[number]>;
const allColumnsListed: MissingColumn extends never ? true : never = true;
void allColumnsListed;

/** Most requests the queue holds: one per walker slot. */
export const MAX_PATH_REQUESTS = 65536;

export function createPathQueue(capacity: number): PathQueue {
  const n = capacity < 16 ? 16 : capacity;
  return {
    capacity: n,
    count: 0,
    walker: new Int32Array(n),
    from: new Int32Array(n),
    to: new Int32Array(n),
    mode: new Uint8Array(n),
    tick: new Int32Array(n),
  };
}

function grow(queue: PathQueue): void {
  const n = queue.capacity * 2;
  const walker = new Int32Array(n);
  const from = new Int32Array(n);
  const to = new Int32Array(n);
  const mode = new Uint8Array(n);
  const tick = new Int32Array(n);
  walker.set(queue.walker);
  from.set(queue.from);
  to.set(queue.to);
  mode.set(queue.mode);
  tick.set(queue.tick);
  queue.walker = walker;
  queue.from = from;
  queue.to = to;
  queue.mode = mode;
  queue.tick = tick;
  queue.capacity = n;
}

/** Removes the entries [first, first + howMany) and closes the gap. */
export function removeRequests(queue: PathQueue, first: number, howMany: number): void {
  if (howMany <= 0) return;
  const end = first + howMany;
  queue.walker.copyWithin(first, end, queue.count);
  queue.from.copyWithin(first, end, queue.count);
  queue.to.copyWithin(first, end, queue.count);
  queue.mode.copyWithin(first, end, queue.count);
  queue.tick.copyWithin(first, end, queue.count);
  // Entries past the count are zero, so equal queues are equal arrays.
  queue.walker.fill(0, queue.count - howMany, queue.count);
  queue.from.fill(0, queue.count - howMany, queue.count);
  queue.to.fill(0, queue.count - howMany, queue.count);
  queue.mode.fill(0, queue.count - howMany, queue.count);
  queue.tick.fill(0, queue.count - howMany, queue.count);
  queue.count -= howMany;
}

/** Index of the walker's waiting request, or -1. */
export function findRequest(queue: PathQueue, walkerId: number): number {
  for (let i = 0; i < queue.count; i++) if (queue.walker[i] === walkerId) return i;
  return -1;
}

/** Withdraws a walker's request, if it has one. */
export function cancelRequest(queue: PathQueue, walkerId: number): void {
  const index = findRequest(queue, walkerId);
  if (index >= 0) removeRequests(queue, index, 1);
}

/**
 * Queues a request made at `tick` (the current tick, never earlier than any tick already
 * in the queue). Replaces the walker's earlier request.
 */
export function requestPath(queue: PathQueue, tick: number, walkerId: number, from: number, to: number, mode: number): void {
  cancelRequest(queue, walkerId);
  if (queue.count > 0 && (queue.tick[queue.count - 1] as number) > tick) {
    throw new SimInvariantError("path queue: a request is older than the queue's last entry");
  }
  if (queue.count >= MAX_PATH_REQUESTS) throw new SimInvariantError("path queue: full");
  if (queue.count === queue.capacity) grow(queue);
  // Among the requests of this tick, keep ascending walker id.
  let at = queue.count;
  while (at > 0 && queue.tick[at - 1] === tick && (queue.walker[at - 1] as number) > walkerId) at--;
  queue.walker.copyWithin(at + 1, at, queue.count);
  queue.from.copyWithin(at + 1, at, queue.count);
  queue.to.copyWithin(at + 1, at, queue.count);
  queue.mode.copyWithin(at + 1, at, queue.count);
  queue.tick.copyWithin(at + 1, at, queue.count);
  queue.walker[at] = walkerId;
  queue.from[at] = from;
  queue.to[at] = to;
  queue.mode[at] = mode;
  queue.tick[at] = tick;
  queue.count += 1;
}

/** True when the queue is in its canonical order with one request per walker. Used on load and by the debug check. */
export function pathQueueInOrder(queue: PathQueue): boolean {
  for (let i = 1; i < queue.count; i++) {
    const olderTick = queue.tick[i - 1] as number;
    const tick = queue.tick[i] as number;
    if (olderTick > tick) return false;
    if (olderTick === tick && (queue.walker[i - 1] as number) >= (queue.walker[i] as number)) return false;
  }
  const ids = queue.walker.slice(0, queue.count).sort();
  for (let i = 1; i < ids.length; i++) if (ids[i - 1] === ids[i]) return false;
  return true;
}
