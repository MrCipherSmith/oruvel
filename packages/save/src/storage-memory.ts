// The in-memory adapter of the storage port: for Node tests and command-line tools. It
// behaves like the browser adapter where that matters: what is written is copied in and
// what is read is copied out (as structured clone does), a write changes the slot record
// and the index together or not at all, and a quota can be set to try the "disk full" path.
import type { JsonValue } from "./container";
import { isArrayBuffer } from "./envelope";
import type { SaveEnvelope } from "./envelope";
import { fail, ok } from "./result";
import { emptyIndex, indexAfterDelete, indexAfterMark, indexAfterWrite } from "./storage";
import type { SaveIndex, SaveStorage } from "./storage";

export interface MemoryStorageOptions {
  /** Largest total of stored payload bytes; a write that would pass it fails as `quota`. */
  readonly quotaBytes?: number;
}

export interface MemorySaveStorage extends SaveStorage {
  /** The live records by slot id. For tests and tools that need to look at or damage what is stored. */
  readonly records: Map<string, unknown>;
  /** Total of stored payload bytes. */
  usedBytes(): number;
}

function payloadBytes(envelope: unknown): number {
  const payload = (envelope as { payload?: unknown } | null)?.payload;
  return isArrayBuffer(payload) ? payload.byteLength : 0;
}

export function createMemoryStorage(options: MemoryStorageOptions = {}): MemorySaveStorage {
  const records = new Map<string, unknown>();
  const meta = new Map<string, JsonValue>();
  let index: SaveIndex = emptyIndex();

  const usedBytes = (): number => {
    let total = 0;
    for (const envelope of records.values()) total += payloadBytes(envelope);
    return total;
  };

  return {
    records,
    usedBytes,
    readIndex: () => Promise.resolve(ok(index)),
    readSave(slotId) {
      const envelope = records.get(slotId);
      return Promise.resolve(ok(envelope === undefined ? null : { slotId, envelope: structuredClone(envelope) }));
    },
    writeSave(slotId, envelope: SaveEnvelope, mode) {
      const next = indexAfterWrite(index, slotId, envelope, mode);
      if (!next.ok) return Promise.resolve(next);
      if (options.quotaBytes !== undefined) {
        const after = usedBytes() - payloadBytes(records.get(slotId)) + envelope.payload.byteLength;
        if (after > options.quotaBytes) return Promise.resolve(fail("save.quota.full", `${String(after)} of ${String(options.quotaBytes)} bytes`));
      }
      // Everything that can fail has been checked: record and index now change together.
      records.set(slotId, structuredClone(envelope));
      index = next.value;
      return Promise.resolve(next);
    },
    markSave(slotId, status) {
      const next = indexAfterMark(index, slotId, status);
      if (next.ok) index = next.value;
      return Promise.resolve(next);
    },
    deleteSave(slotId) {
      const next = indexAfterDelete(index, slotId);
      if (next.ok) {
        records.delete(slotId);
        index = next.value;
      }
      return Promise.resolve(next);
    },
    readMeta: (key) => Promise.resolve(ok(structuredClone(meta.get(key) ?? null))),
    writeMeta(key, value) {
      meta.set(key, structuredClone(value));
      return Promise.resolve(ok(null));
    },
    clear() {
      records.clear();
      meta.clear();
      index = emptyIndex();
      return Promise.resolve(ok(null));
    },
  };
}
