// The IndexedDB adapter of the storage port (architecture.md, "Storage and safety").
// Database `rc`, two object stores: `saves` (key = slot id, value = the envelope with its
// payload as an ArrayBuffer) and `meta` (the slot index and small settings values).
//
// A save is ONE readwrite transaction over both stores (SAV-M6): the index is read, the
// record and the new index are put, and the write counts only when the transaction's
// `complete` event arrives. If the tab dies before that, the browser rolls the whole
// transaction back, so the slot being replaced still holds its previous save.
//
// No localStorage anywhere (SAV-X1); nothing leaves the browser profile (SAV-X5).
import type { JsonValue } from "./container";
import { isSafeJson } from "./container";
import type { SaveEnvelope } from "./envelope";
import { describeError, fail, ok } from "./result";
import type { SaveFailure, SaveResult } from "./result";
import { emptyIndex, indexAfterDelete, indexAfterMark, indexAfterWrite, isSlotId, readStoredIndex, rebuildIndex } from "./storage";
import type { SaveIndex, SaveStorage, StoredSave } from "./storage";

export const SAVE_DATABASE_NAME = "rc";
const DATABASE_VERSION = 1;
const SAVES = "saves";
const META = "meta";
/** Keys of the `meta` store. Caller keys are prefixed, so they can never be the index key. */
const INDEX_KEY = "slotIndex";
const USER_KEY_PREFIX = "user:";

export interface IndexedDbStorageOptions {
  /** Defaults to the page's `indexedDB`. */
  readonly factory?: IDBFactory | undefined;
  readonly databaseName?: string;
}

/** Maps a DOMException (by name) or any thrown value to a typed failure. */
export function failureOfStorageError(error: unknown): SaveFailure {
  const name = typeof error === "object" && error !== null && "name" in error ? String((error as { name: unknown }).name) : "";
  const detail = error === null || error === undefined ? "no error object" : describeError(error);
  switch (name) {
    case "QuotaExceededError": return fail("save.quota.full", detail);
    case "ConstraintError": return fail("save.blocked.slotExists", detail);
    case "VersionError": return fail("save.unsupported.versionTooNew", detail);
    case "SecurityError": case "NotAllowedError": return fail("save.blocked.denied", detail);
    // The connection was closed under the call (the next call opens a new one).
    case "InvalidStateError": case "TransactionInactiveError": return fail("save.blocked.unavailable", detail);
    case "AbortError": return fail("save.blocked.aborted", detail);
    case "DataCloneError": return fail("save.unsupported.notEncodable", detail);
    default: return fail("save.blocked.storageFailed", detail);
  }
}

type Stop = (failure: SaveFailure) => void;

export function createIndexedDbStorage(options: IndexedDbStorageOptions = {}): SaveStorage {
  const factory: IDBFactory | undefined = "factory" in options
    ? options.factory
    : (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  const databaseName = options.databaseName ?? SAVE_DATABASE_NAME;
  let opening: Promise<SaveResult<IDBDatabase>> | null = null;

  function open(): Promise<SaveResult<IDBDatabase>> {
    if (opening !== null) return opening;
    const attempt = new Promise<SaveResult<IDBDatabase>>((resolve) => {
      if (factory === undefined || factory === null) {
        resolve(fail("save.unsupported.noStorage", "no indexedDB on this platform"));
        return;
      }
      let request: IDBOpenDBRequest;
      try {
        request = factory.open(databaseName, DATABASE_VERSION);
      } catch (error) {
        resolve(failureOfStorageError(error));
        return;
      }
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SAVES)) db.createObjectStore(SAVES);
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
      };
      // Another tab holds an older version open. This attempt is reported as blocked; the
      // next call tries again.
      let gaveUp = false;
      request.onblocked = () => {
        gaveUp = true;
        resolve(fail("save.blocked.upgrade", "another tab holds the database open"));
      };
      request.onerror = () => resolve(failureOfStorageError(request.error));
      request.onsuccess = () => {
        const db = request.result;
        if (gaveUp) {
          db.close(); // the caller was already told "blocked"; do not keep a connection nobody holds
          return;
        }
        const forget = (): void => {
          if (opening === attempt) opening = null;
        };
        // A newer build in another tab wants to upgrade: let it, and reopen on the next call.
        db.onversionchange = () => {
          db.close();
          forget();
        };
        db.onclose = forget;
        resolve(ok(db));
      };
    });
    opening = attempt;
    void attempt.then((result) => {
      if (!result.ok && opening === attempt) opening = null;
    });
    return attempt;
  }

  /**
   * Runs `work` inside one transaction. `work` issues its requests and returns a function
   * that yields the value once the transaction has completed. Calling `stop` (or throwing)
   * aborts the transaction, which undoes everything it did.
   */
  async function transact<T>(
    stores: readonly string[],
    mode: IDBTransactionMode,
    work: (tx: IDBTransaction, stop: Stop) => () => T,
  ): Promise<SaveResult<T>> {
    const opened = await open();
    if (!opened.ok) return opened;
    return new Promise<SaveResult<T>>((resolve) => {
      let tx: IDBTransaction;
      try {
        // "strict": report success only after the data has reached the disk. A save that
        // is announced as written should survive the machine losing power right after.
        tx = opened.value.transaction([...stores], mode, mode === "readwrite" ? { durability: "strict" } : {});
      } catch (error) {
        opening = null; // the connection may have been closed under us; reopen next time
        resolve(failureOfStorageError(error));
        return;
      }
      let stopped: SaveFailure | null = null;
      let value: (() => T) | null = null;
      const stop: Stop = (failure) => {
        if (stopped !== null) return;
        stopped = failure;
        try {
          tx.abort();
        } catch {
          resolve(failure); // already finished: no abort event will come
        }
      };
      tx.oncomplete = () => {
        if (stopped !== null || value === null) {
          resolve(stopped ?? fail("save.blocked.storageFailed", "transaction ended early"));
          return;
        }
        try {
          resolve(ok(value()));
        } catch (error) {
          resolve(failureOfStorageError(error));
        }
      };
      // No error object: the browser gave the transaction up without a cause of its own.
      tx.onabort = () => resolve(stopped ?? (tx.error === null ? fail("save.blocked.aborted", "transaction aborted") : failureOfStorageError(tx.error)));
      try {
        value = work(tx, stop);
      } catch (error) {
        stop(failureOfStorageError(error));
      }
    });
  }

  /** Wraps a request callback so that a throw inside it stops the transaction with a typed failure. */
  function guarded(stop: Stop, body: () => void): () => void {
    return () => {
      try {
        body();
      } catch (error) {
        stop(failureOfStorageError(error));
      }
    };
  }

  /**
   * Reads the index inside `tx` and hands it to `then`. When the stored index is missing
   * or unreadable it is rebuilt from the records, so a damaged index never hides saves.
   */
  function withIndex(tx: IDBTransaction, stop: Stop, then: (index: SaveIndex) => void): void {
    const request = tx.objectStore(META).get(INDEX_KEY);
    request.onsuccess = guarded(stop, () => {
      const stored = readStoredIndex(request.result);
      if (stored !== null) {
        then(stored);
        return;
      }
      const saves = tx.objectStore(SAVES);
      const keys = saves.getAllKeys();
      const values = saves.getAll();
      values.onsuccess = guarded(stop, () => {
        const records: StoredSave[] = [];
        const allKeys = keys.result;
        const allValues = values.result as unknown[];
        for (let i = 0; i < allKeys.length; i++) {
          const key = allKeys[i];
          if (isSlotId(key)) records.push({ slotId: key, envelope: allValues[i] });
        }
        then(records.length === 0 ? emptyIndex() : rebuildIndex(records));
      });
    });
  }

  /** A read-modify-write of the index, optionally with one change to the `saves` store, in one transaction. */
  function changeIndex(
    change: (index: SaveIndex) => SaveResult<SaveIndex>,
    alsoInSaves?: (saves: IDBObjectStore) => void,
  ): Promise<SaveResult<SaveIndex>> {
    return transact([SAVES, META], "readwrite", (tx, stop) => {
      let result: SaveIndex | null = null;
      withIndex(tx, stop, (index) => {
        const next = change(index);
        if (!next.ok) {
          stop(next);
          return;
        }
        alsoInSaves?.(tx.objectStore(SAVES));
        tx.objectStore(META).put(next.value, INDEX_KEY);
        result = next.value;
      });
      return () => result ?? emptyIndex();
    });
  }

  return {
    readIndex() {
      return transact([SAVES, META], "readonly", (tx, stop) => {
        let result: SaveIndex = emptyIndex();
        withIndex(tx, stop, (index) => {
          result = index;
        });
        return () => result;
      });
    },
    readSave(slotId) {
      if (!isSlotId(slotId)) return Promise.resolve(ok(null));
      return transact([SAVES], "readonly", (tx) => {
        const request = tx.objectStore(SAVES).get(slotId);
        return (): StoredSave | null => (request.result === undefined ? null : { slotId, envelope: request.result as unknown });
      });
    },
    writeSave(slotId, envelope: SaveEnvelope, mode) {
      return changeIndex(
        (index) => indexAfterWrite(index, slotId, envelope, mode),
        (saves) => {
          // `add` refuses an existing key by itself (ConstraintError, which aborts the
          // transaction): a second guard, beside the index, that "create" never overwrites.
          if (mode === "create") saves.add({ ...envelope }, slotId);
          else saves.put({ ...envelope }, slotId);
        },
      );
    },
    markSave(slotId, status) {
      return changeIndex((index) => indexAfterMark(index, slotId, status));
    },
    deleteSave(slotId) {
      return changeIndex(
        (index) => indexAfterDelete(index, slotId),
        (saves) => {
          saves.delete(slotId);
        },
      );
    },
    readMeta(key) {
      return transact([META], "readonly", (tx) => {
        const request = tx.objectStore(META).get(USER_KEY_PREFIX + key);
        return (): JsonValue | null => {
          const value: unknown = request.result;
          return value !== undefined && isSafeJson(value) ? value : null;
        };
      });
    },
    writeMeta(key, value) {
      return transact([META], "readwrite", (tx) => {
        tx.objectStore(META).put(value, USER_KEY_PREFIX + key);
        return () => null;
      });
    },
    clear() {
      return transact([SAVES, META], "readwrite", (tx) => {
        tx.objectStore(SAVES).clear();
        tx.objectStore(META).clear();
        return () => null;
      });
    },
  };
}
