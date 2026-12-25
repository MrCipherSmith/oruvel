// The IndexedDB adapter, run against `fake-indexeddb` (an in-memory implementation of the
// IndexedDB interface for Node). This shows the adapter's own logic: one transaction per
// save, rollback on failure, "create" never overwriting, index recovery, typed failures.
// It does NOT show how a real browser behaves (quota, eviction, a tab killed in the middle
// of a save): that is the S3 checklist on the player's Mac.
import { describe, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { detectCompression } from "./compression";
import type { SaveEnvelope } from "./envelope";
import type { SaveResult } from "./result";
import { AUTOSAVE_RING_SIZE } from "./rotation";
import { createSaveService } from "./service";
import type { SaveIndex } from "./storage";
import { createIndexedDbStorage, failureOfStorageError } from "./storage-indexeddb";
import { bigCity, revive, smallCity, stamp } from "./test-support";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("request failed"));
  });
}

/** Direct access to the database, beside the adapter: what another tab or a debugger would see. */
async function rawDb(factory: IDBFactory, version?: number): Promise<IDBDatabase> {
  const open = factory.open("rc", version);
  open.onupgradeneeded = () => {
    for (const name of ["saves", "meta"]) if (!open.result.objectStoreNames.contains(name)) open.result.createObjectStore(name);
  };
  return request(open);
}

async function rawGet(factory: IDBFactory, store: string, key: string): Promise<unknown> {
  const db = await rawDb(factory);
  const value: unknown = await request(db.transaction(store, "readonly").objectStore(store).get(key));
  db.close();
  return value;
}

async function rawChange(factory: IDBFactory, store: string, change: (store: IDBObjectStore) => IDBRequest): Promise<void> {
  const db = await rawDb(factory);
  await request(change(db.transaction(store, "readwrite").objectStore(store)));
  db.close();
}

const compression = detectCompression();
const sim = smallCity(160);
const doc = sim.serialize();

describe("IndexedDB adapter (against fake-indexeddb)", () => {
  it("stores a save of realistic size and loads it back hash-equal after a restart", async () => {
    const city = bigCity(448, 100);
    const factory = new IDBFactory();
    const service = createSaveService({ storage: createIndexedDbStorage({ factory }), compression });
    const slot = must(await service.save("city-1/manual/a", city.sim.serialize(), stamp(77, { slotKind: "manual" }), { verify: true }));
    expect(slot.status).toBe("verified");

    // A new adapter over the same database: the page was reloaded.
    const again = createSaveService({ storage: createIndexedDbStorage({ factory }), compression });
    expect(must(await again.list()).slots.map((s) => s.slotId)).toEqual(["city-1/manual/a"]);
    expect(must(await again.load("city-1/manual/a", revive)).value.hash()).toBe(city.sim.hash());
  });

  it("keeps the envelope in `saves` with the payload as an ArrayBuffer, and the index in `meta`", async () => {
    const factory = new IDBFactory();
    const storage = createIndexedDbStorage({ factory });
    const service = createSaveService({ storage, compression });
    must(await service.save("a", doc, stamp(1)));
    const db = await rawDb(factory);
    expect(db.name).toBe("rc");
    expect(Array.from(db.objectStoreNames)).toEqual(["meta", "saves"]);
    db.close();
    const record = (await rawGet(factory, "saves", "a")) as SaveEnvelope;
    expect(record.format).toBe("rcsave");
    expect(Object.prototype.toString.call(record.payload)).toBe("[object ArrayBuffer]");
    expect(typeof record.payload).not.toBe("string");
    const index = (await rawGet(factory, "meta", "slotIndex")) as SaveIndex;
    expect(index.slots.map((s) => [s.slotId, s.status, s.storedBytes])).toEqual([["a", "verified", record.payload.byteLength]]);
  });

  it("rotates autosaves over three slots", async () => {
    const factory = new IDBFactory();
    const service = createSaveService({ storage: createIndexedDbStorage({ factory }), compression });
    const ring = { prefix: "city-1/auto/", size: AUTOSAVE_RING_SIZE };
    const city = smallCity(0);
    const written: string[] = [];
    for (let i = 0; i < 5; i++) {
      for (let t = 0; t < 30; t++) city.step();
      written.push(must(await service.autosave(ring, city.serialize(), stamp(i))).slot.slotId);
    }
    expect(written).toEqual(["city-1/auto/0", "city-1/auto/1", "city-1/auto/2", "city-1/auto/0", "city-1/auto/1"]);
    const newest = must(await service.loadNewest(ring, revive));
    expect(newest.loaded?.value.hash()).toBe(city.hash());
    expect(must(await service.list()).slots.length).toBe(3);
  });

  it("exports from one database and imports into another: the state hash is identical", async () => {
    const first = createSaveService({ storage: createIndexedDbStorage({ factory: new IDBFactory() }), compression });
    must(await first.save("city-1/auto/0", doc, stamp(1)));
    const { fileBytes } = must(await first.exportSave("city-1/auto/0"));
    const second = createSaveService({ storage: createIndexedDbStorage({ factory: new IDBFactory() }), compression });
    const report = must(await second.importSave(fileBytes, { validate: revive }));
    const again = must(await second.importSave(fileBytes));
    expect(again.slot.slotId).not.toBe(report.slot.slotId);
    expect(must(await second.load(report.slot.slotId, revive)).value.hash()).toBe(sim.hash());
    expect(must(await second.list()).slots.map((s) => s.status)).toEqual(["verified", "verified"]);
  });

  it("`create` never writes over a slot: by the index, and by the store itself when the index does not know the record", async () => {
    const factory = new IDBFactory();
    const storage = createIndexedDbStorage({ factory });
    const service = createSaveService({ storage, compression });
    must(await service.save("a", doc, stamp(1)));
    expect(reason(await service.save("a", doc, stamp(2), { mode: "create" }))).toBe("save.blocked.slotExists");

    // A record the index has never heard of (written by something else).
    await rawChange(factory, "saves", (saves) => saves.put({ marker: "someone else's data" }, "b"));
    const indexBefore = await rawGet(factory, "meta", "slotIndex");
    const result = await service.save("b", doc, stamp(3), { mode: "create" });
    expect(reason(result)).toBe("save.blocked.slotExists");
    expect(await rawGet(factory, "saves", "b")).toEqual({ marker: "someone else's data" });
    expect(await rawGet(factory, "meta", "slotIndex")).toEqual(indexBefore); // the index change was rolled back with it
  });

  it("a save that fails part-way changes nothing: record and index roll back together", async () => {
    const factory = new IDBFactory();
    const storage = createIndexedDbStorage({ factory });
    const service = createSaveService({ storage, compression });
    must(await service.save("a", doc, stamp(1), { verify: true }));
    const recordBefore = await rawGet(factory, "saves", "a");
    const indexBefore = await rawGet(factory, "meta", "slotIndex");

    const good = (await rawGet(factory, "saves", "a")) as SaveEnvelope;
    const unstorable = { ...good, tick: 999, ui: { callback: () => 0 } } as unknown as SaveEnvelope; // cannot be cloned into the store
    const result = await storage.writeSave("a", unstorable, "replace");
    expect(result.ok).toBe(false);
    expect(reason(result)).toBe("save.unsupported.notEncodable");
    expect(await rawGet(factory, "saves", "a")).toEqual(recordBefore);
    expect(await rawGet(factory, "meta", "slotIndex")).toEqual(indexBefore);
    expect(must(await service.load("a", revive)).value.hash()).toBe(sim.hash());
    // The adapter is still usable after the failure.
    must(await service.save("c", doc, stamp(4)));
    expect(must(await service.list()).slots.map((s) => s.slotId)).toEqual(["a", "c"]);
  });

  it("rebuilds a missing or unreadable index from the records instead of losing sight of saves", async () => {
    const factory = new IDBFactory();
    const service = createSaveService({ storage: createIndexedDbStorage({ factory }), compression });
    must(await service.save("early", doc, stamp(100)));
    must(await service.save("late", doc, stamp(200)));
    for (const brokenIndex of [undefined, { indexVersion: 99 }, "garbage"]) {
      await rawChange(factory, "meta", (meta) => (brokenIndex === undefined ? meta.delete("slotIndex") : meta.put(brokenIndex, "slotIndex")));
      const index = must(await service.list());
      expect(index.slots.map((s) => [s.slotId, s.status])).toEqual([["early", "written"], ["late", "written"]]);
      expect(must(await service.load("late", revive)).value.hash()).toBe(sim.hash());
      // The first write after the damage stores the rebuilt index again.
      expect(((await rawGet(factory, "meta", "slotIndex")) as SaveIndex).slots.length).toBe(2);
    }
    // A record that is not an envelope at all is listed as damaged, not hidden and not removed.
    await rawChange(factory, "saves", (saves) => saves.put({ marker: 1 }, "odd"));
    await rawChange(factory, "meta", (meta) => meta.delete("slotIndex"));
    const index = must(await service.list());
    expect(index.slots.map((s) => [s.slotId, s.status])).toEqual([["early", "written"], ["late", "written"], ["odd", "damaged"]]);
    expect(reason(await service.load("odd"))).toBe("save.corrupt.badEnvelope");
    expect(await rawGet(factory, "saves", "odd")).toEqual({ marker: 1 });
  });

  it("marks and deletes through the index, and answers for slots that are not there", async () => {
    const factory = new IDBFactory();
    const storage = createIndexedDbStorage({ factory });
    const service = createSaveService({ storage, compression });
    must(await service.save("a", doc, stamp(1)));
    expect(must(await storage.markSave("a", "damaged")).slots[0]?.status).toBe("damaged");
    expect(reason(await storage.markSave("nowhere", "damaged"))).toBe("save.blocked.slotMissing");
    expect(must(await storage.readSave("nowhere"))).toBeNull();
    expect(must(await storage.readSave("not a slot id"))).toBeNull();
    expect(reason(await storage.deleteSave("nowhere"))).toBe("save.blocked.slotMissing");
    expect(must(await storage.deleteSave("a")).slots).toEqual([]);
    expect(await rawGet(factory, "saves", "a")).toBeUndefined();
    expect(reason(await storage.writeSave("bad id!", (await rawGet(factory, "saves", "a")) as SaveEnvelope, "replace"))).toBe("save.blocked.slotMissing");
  });

  it("clears everything in one step, and a town brought back from its file has the hash it had", async () => {
    const factory = new IDBFactory();
    const storage = createIndexedDbStorage({ factory });
    const service = createSaveService({ storage, compression });
    must(await service.save("city-1/auto/0", doc, stamp(1)));
    must(await service.save("city-1/manual/a", doc, stamp(2)));
    must(await storage.writeMeta("settings.picture", { preset: "fast" }));
    const { fileBytes } = must(await service.exportSave("city-1/manual/a"));
    must(await storage.clear());
    expect(must(await storage.readIndex())).toEqual({ indexVersion: 1, nextSeq: 1, lastGoodSlotId: null, slots: [] });
    expect(must(await storage.readMeta("settings.picture"))).toBeNull();
    expect(await rawGet(factory, "saves", "city-1/auto/0")).toBeUndefined();
    const back = must(await service.importSave(fileBytes, { validate: revive }));
    expect(must(await service.load(back.slot.slotId, revive)).value.hash()).toBe(sim.hash());
  });

  it("keeps small values in `meta` without letting them touch the slot index", async () => {
    const factory = new IDBFactory();
    const storage = createIndexedDbStorage({ factory });
    const service = createSaveService({ storage, compression });
    must(await service.save("a", doc, stamp(1)));
    expect(must(await storage.readMeta("persistResult"))).toBeNull();
    must(await storage.writeMeta("persistResult", { persisted: false, askedAt: 12345 }));
    must(await storage.writeMeta("slotIndex", "not an index"));
    expect(must(await storage.readMeta("persistResult"))).toEqual({ persisted: false, askedAt: 12345 });
    expect(must(await storage.readMeta("slotIndex"))).toBe("not an index");
    expect(must(await service.list()).slots.map((s) => s.slotId)).toEqual(["a"]);
  });

  it("answers `unsupported` where there is no IndexedDB, for every operation", async () => {
    for (const storage of [createIndexedDbStorage({ factory: undefined }), createIndexedDbStorage()]) { // Node has no global indexedDB
      const service = createSaveService({ storage, compression });
      const results = [
        await service.list(), await service.save("a", doc, stamp(1)), await service.load("a"), await storage.readMeta("k"),
        await storage.writeMeta("k", 1), await storage.deleteSave("a"), await storage.markSave("a", "damaged"),
        await service.autosave({ prefix: "r/", size: 3 }, doc, stamp(1)),
      ];
      for (const result of results) {
        expect(reason(result)).toBe("save.unsupported.noStorage");
        expect(result.ok ? "" : result.kind).toBe("unsupported");
      }
    }
  });

  it("answers with typed failures when the database cannot be opened", async () => {
    // A database already at a higher version than this build knows: written by a newer build.
    const factory = new IDBFactory();
    (await rawDb(factory, 2)).close();
    const storage = createIndexedDbStorage({ factory });
    expect(reason(await storage.readIndex())).toBe("save.unsupported.versionTooNew");

    const throwing = { open: () => { throw Object.assign(new Error("storage is disabled"), { name: "SecurityError" }); } } as unknown as IDBFactory;
    const denied = await createIndexedDbStorage({ factory: throwing }).readIndex();
    expect(reason(denied)).toBe("save.blocked.denied");
    expect(denied.ok ? "" : denied.kind).toBe("blocked");
  });

  it("tells a transaction the browser gave up from a closed connection, and leaves the old save alone", async () => {
    const factory = new IDBFactory();
    const service = createSaveService({ storage: createIndexedDbStorage({ factory }), compression });
    must(await service.save("a", doc, stamp(1)));
    const before = await rawGet(factory, "saves", "a");
    const db = await rawDb(factory);
    const prototype = Object.getPrototypeOf(db) as IDBDatabase;
    db.close();
    const real = prototype.transaction;
    const spy = vi.spyOn(prototype, "transaction");
    try {
      // The browser aborts the write by itself, after its requests were issued and with no error object.
      spy.mockImplementation(function (this: IDBDatabase, ...args: Parameters<IDBDatabase["transaction"]>) {
        const tx = real.apply(this, args);
        if (args[1] === "readwrite") queueMicrotask(() => tx.abort());
        return tx;
      });
      expect(reason(await service.save("a", smallCity(10).serialize(), stamp(2)))).toBe("save.blocked.aborted");
      spy.mockImplementation(() => {
        throw new DOMException("the connection is closing", "InvalidStateError");
      });
      expect(reason(await service.save("a", doc, stamp(3)))).toBe("save.blocked.unavailable");
    } finally {
      spy.mockRestore();
    }
    expect(await rawGet(factory, "saves", "a")).toEqual(before);
    // The next call opens a new connection and works.
    expect(must(await service.load("a", revive)).value.hash()).toBe(sim.hash());
  });

  it("maps storage errors to the four kinds", () => {
    const named = (name: string): { kind: string; reason: string } => {
      const failure = failureOfStorageError(Object.assign(new Error("x"), { name }));
      return { kind: failure.kind, reason: failure.reason };
    };
    expect(named("QuotaExceededError")).toEqual({ kind: "quota", reason: "save.quota.full" });
    expect(named("ConstraintError")).toEqual({ kind: "blocked", reason: "save.blocked.slotExists" });
    expect(named("VersionError")).toEqual({ kind: "unsupported", reason: "save.unsupported.versionTooNew" });
    expect(named("SecurityError")).toEqual({ kind: "blocked", reason: "save.blocked.denied" });
    expect(named("DataCloneError")).toEqual({ kind: "unsupported", reason: "save.unsupported.notEncodable" });
    expect(named("UnknownError")).toEqual({ kind: "blocked", reason: "save.blocked.storageFailed" });
    expect(named("AbortError")).toEqual({ kind: "blocked", reason: "save.blocked.aborted" });
    expect(named("InvalidStateError")).toEqual({ kind: "blocked", reason: "save.blocked.unavailable" });
    expect(named("TransactionInactiveError")).toEqual({ kind: "blocked", reason: "save.blocked.unavailable" });
    expect(failureOfStorageError(null).reason).toBe("save.blocked.storageFailed");
    expect(failureOfStorageError("text").reason).toBe("save.blocked.storageFailed");
  });
});
