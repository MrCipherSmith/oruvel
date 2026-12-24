// Load safety (SAV-M10..M13, SAV-X2, SAV-X3, SAV-S3): what is refused, what is kept, what
// is offered instead, and that a write is checked by reading it back.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAVE_VERSION, SimInvariantError } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { detectCompression } from "./compression";
import { packContainer } from "./container";
import type { JsonObject } from "./container";
import { CRASH_FREE, crashNext, maySave } from "./crash";
import type { CrashState } from "./crash";
import { headerOf, sealEnvelope } from "./envelope";
import type { SaveEnvelope } from "./envelope";
import { fileToEnvelope } from "./file";
import { fail } from "./result";
import type { SaveResult } from "./result";
import { createSaveService } from "./service";
import type { SaveService } from "./service";
import type { SaveStorage } from "./storage";
import { createMemoryStorage } from "./storage-memory";
import type { MemorySaveStorage } from "./storage-memory";
import { revive, smallCity, stamp } from "./test-support";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

const compression = detectCompression();
const v1File = new Uint8Array(readFileSync(new URL("../fixtures/v1-scripted-city.rcsave", import.meta.url)));
const v2File = new Uint8Array(readFileSync(new URL("../fixtures/v2-scripted-city.rcsave", import.meta.url)));
const ring = { prefix: "city-1/auto/", size: 3 };

/** The same save with other metadata, in a file whose own structure and checksum are right. */
function refiled(file: Uint8Array, change: Record<string, unknown>): Uint8Array {
  const envelope = must(fileToEnvelope(file));
  const header = { ...headerOf(envelope), ...change } as unknown as JsonObject;
  return must(packContainer(header, [{ name: "payload", data: new Uint8Array(envelope.payload) }]));
}

function damage(storage: MemorySaveStorage, slotId: string): void {
  const record = storage.records.get(slotId) as SaveEnvelope;
  const bytes = new Uint8Array(record.payload.slice(0));
  // Sixteen bytes in the middle are turned over. One flipped bit is not enough: in a
  // compressed run of equal bytes it can change how far back a copy reaches and nothing in
  // what comes out, and such a save is not damaged at all.
  const middle = bytes.length >> 1;
  for (let i = middle; i < middle + 16 && i < bytes.length; i++) bytes[i] = (bytes[i] as number) ^ 0xff;
  storage.records.set(slotId, { ...record, payload: bytes.buffer });
}

describe("files that must be refused", () => {
  const importing = async (file: Uint8Array): Promise<string> => {
    const storage = createMemoryStorage();
    const result = await createSaveService({ storage, compression }).importSave(file, { validate: revive });
    expect(storage.records.size).toBe(result.ok ? 1 : 0);
    return reason(result);
  };

  it.each([["version 1", v1File], ["version 2", v2File]])("%s: truncated, one bit flipped, wrong magic", async (_name, file) => {
    expect(await importing(file)).toBe("ok");
    expect(await importing(file.subarray(0, file.length - 1))).toBe("save.corrupt.truncated");
    expect(await importing(file.subarray(0, file.length >> 1))).toBe("save.corrupt.truncated");
    const flipped = file.slice();
    flipped[file.length - 100] = (flipped[file.length - 100] as number) ^ 0x01;
    expect(await importing(flipped)).toBe("save.corrupt.badChecksum");
    const otherMagic = file.slice();
    otherMagic[0] = 0x58;
    expect(await importing(otherMagic)).toBe("save.corrupt.badMagic");
  });

  it("a header length and section lengths that claim more than there is", async () => {
    const long = v2File.slice();
    new DataView(long.buffer).setUint32(4, 0xffffffff, true);
    expect(await importing(long)).toBe("save.unsupported.tooLarge");
    new DataView(long.buffer).setUint32(4, 0x10000, true);
    expect(await importing(long)).toBe("save.corrupt.truncated");
  });

  it("counts inside a document with a right hash that are far larger than its data", async () => {
    const doc = smallCity(40).serialize();
    const lies: SaveDoc[] = [
      { ...doc, buildings: { ...doc.buildings, slots: 0x7fffffff } },
      { ...doc, walkers: { ...doc.walkers, slots: doc.walkers.slots + 1 } },
      { ...doc, pathQueue: { ...doc.pathQueue, count: 0x7fffffff } },
      { ...doc, grid: { ...doc.grid, width: 0x7fffffff } },
      { ...doc, city: { ...doc.city, rng: new Uint32Array(3) } },
    ];
    for (const lie of lies) {
      const envelope = must(await sealEnvelope(lie, stamp(1), { compression }));
      const file = must(packContainer(headerOf(envelope) as unknown as JsonObject, [{ name: "payload", data: new Uint8Array(envelope.payload) }]));
      expect(await importing(file)).toBe("save.corrupt.badDocument");
    }
  });

  it("a save from a newer version, a version 1 save with a wrong hash, a version the document disagrees with", async () => {
    expect(await importing(refiled(v2File, { saveVersion: SAVE_VERSION + 1 }))).toBe("save.unsupported.versionTooNew");
    expect(await importing(refiled(v2File, { saveVersion: 3 }))).toBe(SAVE_VERSION < 3 ? "save.unsupported.versionTooNew" : "save.corrupt.badDocument");
    expect(await importing(refiled(v1File, { payloadHash: 1 }))).toBe("save.corrupt.hashMismatch");
    // A version 2 document labelled 1 is not put through the migration, and the other way round.
    expect(await importing(refiled(v2File, { saveVersion: 1 }))).toBe("save.corrupt.badDocument");
    expect(await importing(refiled(v1File, { saveVersion: 2 }))).toBe("save.corrupt.badDocument");
    expect(await importing(refiled(v2File, { saveVersion: 0 }))).toBe("save.corrupt.badEnvelope");
  });
});

describe("a damaged save", () => {
  interface Shelf {
    readonly storage: MemorySaveStorage;
    readonly service: SaveService;
  }

  /** One city with a manual save, a checkpoint and two autosaves, oldest first, and another city between them. */
  async function shelf(): Promise<Shelf> {
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    const sim = smallCity(0);
    let time = 0;
    for (const slotId of ["city-1/manual/a", "city-1/checkpoint/0", "city-2/auto/0", "city-1/auto/0", "city-1/auto/1"]) {
      for (let i = 0; i < 10; i++) sim.step();
      must(await service.save(slotId, sim.serialize(), stamp(++time)));
    }
    return { storage, service };
  }

  it("is labelled and kept, and the next older good save of the same city is offered, whatever its kind", async () => {
    const { storage, service } = await shelf();
    damage(storage, "city-1/auto/1");
    damage(storage, "city-1/auto/0");
    const kept = storage.records.get("city-1/auto/1");
    const answer = must(await service.loadOrOffer("city-1/auto/1", revive));
    expect(answer.loaded).toBeNull();
    if (answer.loaded !== null) return;
    expect(answer.failure.kind).toBe("corrupt");
    expect(answer.offer?.slotId).toBe("city-1/checkpoint/0");
    expect(answer.alsoDamaged.map((entry) => entry.slotId)).toEqual(["city-1/auto/0"]);
    // What is offered does load.
    expect(must(await service.loadOrOffer(answer.offer?.slotId ?? "", revive)).loaded?.value.view.tick).toBe(20);

    expect(storage.records.get("city-1/auto/1")).toBe(kept);
    const status = Object.fromEntries(must(await service.list()).slots.map((slot) => [slot.slotId, slot.status]));
    expect(status).toEqual({
      "city-1/auto/0": "damaged", "city-1/auto/1": "damaged", "city-1/checkpoint/0": "verified", "city-1/manual/a": "verified", "city-2/auto/0": "verified",
    });
    const exported = must(await service.exportSave("city-1/auto/1"));
    expect(exported.status).toBe("damaged");
    expect(exported.header?.tick).toBe(50);
  });

  it("offers nothing when no older save of that city is good, and never one of another city", async () => {
    const { storage, service } = await shelf();
    damage(storage, "city-1/manual/a");
    const oldest = must(await service.loadOrOffer("city-1/manual/a", revive));
    expect(oldest.loaded === null ? oldest.offer : "loaded").toBeNull();
    // Imports share a folder: there the map, mission and seed tell cities apart.
    must(await service.save("import/1", smallCity(10, 5).serialize(), stamp(8)));
    must(await service.save("import/2", smallCity(10, 6).serialize(), stamp(9)));
    damage(storage, "import/2");
    const other = must(await service.loadOrOffer("import/2", revive));
    expect(other.loaded === null ? other.offer : "loaded").toBeNull();
  });

  it("exports even when its own metadata is unreadable; such a file is not mistaken for a save", async () => {
    const { storage, service } = await shelf();
    const record = storage.records.get("city-1/auto/1") as SaveEnvelope;
    storage.records.set("city-1/auto/1", { ...record, tick: "many", calendar: "soon" });
    const answer = must(await service.loadOrOffer("city-1/auto/1", revive));
    expect(answer.loaded === null ? [answer.failure.reason, answer.offer?.slotId] : []).toEqual(["save.corrupt.badEnvelope", "city-1/auto/0"]);
    const exported = must(await service.exportSave("city-1/auto/1"));
    expect([exported.header, exported.status]).toEqual([null, "damaged"]);
    expect(exported.fileBytes.byteLength).toBeGreaterThan(record.payload.byteLength);
    expect(reason(await service.importSave(exported.fileBytes))).toBe("save.corrupt.badEnvelope");
    storage.records.set("city-1/auto/0", "nonsense");
    expect(must(await service.exportSave("city-1/auto/0")).header).toBeNull();
  });

  it("a save from a newer version is refused, not marked, and no older save is offered in its place", async () => {
    const { storage, service } = await shelf();
    const record = storage.records.get("city-1/auto/1") as SaveEnvelope;
    const newer = { ...record, saveVersion: SAVE_VERSION + 1 };
    storage.records.set("city-1/auto/1", newer);
    expect(reason(await service.loadOrOffer("city-1/auto/1", revive))).toBe("save.unsupported.versionTooNew");
    expect(storage.records.get("city-1/auto/1")).toBe(newer);
    expect(must(await service.list()).slots.every((slot) => slot.status !== "damaged")).toBe(true);
  });
});

describe("the check after a write", () => {
  it("reads back every save and autosave unless told not to", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const doc = smallCity(5).serialize();
    expect(must(await service.save("a", doc, stamp(1))).status).toBe("verified");
    expect(must(await service.autosave(ring, doc, stamp(2))).slot.status).toBe("verified");
    expect(must(await service.save("b", doc, stamp(3), { verify: false })).status).toBe("written");
  });

  it("finds a save that storage garbled, or did not write at all, and keeps the evidence", async () => {
    const inner = createMemoryStorage();
    let mode: "garble" | "ignore" = "garble";
    const storage: SaveStorage = {
      ...inner,
      async writeSave(slotId, envelope, writeMode) {
        const before = inner.records.get(slotId);
        const result = await inner.writeSave(slotId, envelope, writeMode);
        if (mode === "garble") damage(inner, slotId);
        else inner.records.set(slotId, before);
        return result;
      },
    };
    const service = createSaveService({ storage, compression });
    const bad = await service.autosave(ring, smallCity(5).serialize(), stamp(1));
    expect(bad.ok ? "ok" : bad.kind).toBe("corrupt");
    expect(must(await service.list()).slots.map((slot) => slot.status)).toEqual(["damaged"]);

    const good = must(await sealEnvelope(smallCity(5).serialize(), stamp(1), { compression }));
    must(await inner.writeSave("a", good, "create"));
    mode = "ignore";
    expect(reason(await service.save("a", smallCity(9).serialize(), stamp(2)))).toBe("save.corrupt.hashMismatch");
  });
});

describe("when storage fails", () => {
  it("each storage error comes back typed, and the city in memory can still be kept as a file", async () => {
    const sim = smallCity(30);
    for (const cause of ["save.quota.full", "save.blocked.upgrade", "save.blocked.unavailable", "save.blocked.aborted", "save.blocked.denied"] as const) {
      const storage: SaveStorage = { ...createMemoryStorage(), writeSave: () => Promise.resolve(fail(cause)) };
      const service = createSaveService({ storage, compression });
      expect(reason(await service.save("a", sim.serialize(), stamp(1)))).toBe(cause);
      expect(reason(await service.autosave(ring, sim.serialize(), stamp(1)))).toBe(cause);
      const file = must(await service.exportCity(sim.serialize(), stamp(1)));
      const elsewhere = createSaveService({ storage: createMemoryStorage(), compression });
      const { slot } = must(await elsewhere.importSave(file, { validate: revive }));
      expect(must(await elsewhere.load(slot.slotId, revive)).value.hash()).toBe(sim.hash());
    }
  });
});

describe("after an invariant error", () => {
  it("nothing is saved and the last good autosave is untouched, until the city is reloaded", async () => {
    const storage = createMemoryStorage();
    let state: CrashState = CRASH_FREE;
    const service = createSaveService({ storage, compression, mayWrite: () => maySave(state) });
    const sim = smallCity(20);
    const { slot } = must(await service.autosave(ring, sim.serialize(), stamp(1)));
    const record = storage.records.get(slot.slotId);
    const index = must(await service.list());

    const preparing = service.autosave(ring, sim.serialize(), stamp(2)); // begun before the error, not yet written
    try {
      throw new SimInvariantError("forced by the test");
    } catch {
      state = crashNext(state, {
        kind: "failed",
        facts: { code: "crash.invariant", gameVersion: "t", contentVersion: "c", mapId: "m", missionId: "n", seed: 7, tick: 20, commands: [] },
      });
    }
    expect(reason(await preparing)).toBe("save.blocked.halted");
    expect(reason(await service.autosave(ring, sim.serialize(), stamp(3)))).toBe("save.blocked.halted");
    expect(reason(await service.save("city-1/checkpoint/0", sim.serialize(), stamp(3)))).toBe("save.blocked.halted");
    expect([...storage.records]).toEqual([[slot.slotId, record]]);
    expect(storage.records.get(slot.slotId)).toBe(record);
    expect(must(await service.list())).toEqual(index);

    state = crashNext(state, { kind: "reloadChosen" });
    expect(must(await service.loadNewest(ring, revive)).loaded?.value.hash()).toBe(sim.hash());
    expect(reason(await service.autosave(ring, sim.serialize(), stamp(4)))).toBe("save.blocked.halted");
    state = crashNext(state, { kind: "reloaded" });
    expect(reason(await service.autosave(ring, sim.serialize(), stamp(5)))).toBe("ok");
  });
});
