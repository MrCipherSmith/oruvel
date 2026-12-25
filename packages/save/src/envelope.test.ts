// M0-24 exit criterion: a save of realistic size (1-3 MB of state) goes through the
// envelope, compression and storage and loads back hash-equal; the raw fallback works when
// the platform cannot compress; damaged payloads are refused with typed results.
import { describe, expect, it } from "vitest";
import { SAVE_VERSION } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { detectCompression } from "./compression";
import type { Compression } from "./compression";
import { DEFAULT_SAVE_LIMITS, MAX_SAVE_NAME_LENGTH, openEnvelope, readEnvelopeHeader, sealEnvelope } from "./envelope";
import type { SaveEnvelope } from "./envelope";
import type { SaveResult } from "./result";
import { envelopeToFile } from "./file";
import { createSaveService } from "./service";
import { createMemoryStorage } from "./storage-memory";
import { bigCity, revive, runOn, smallCity, stamp } from "./test-support";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

const gzip = detectCompression();
if (gzip === null) throw new Error("these tests need a Node with CompressionStream (Node 18 or later)");

/** A copy of an envelope with one bit of its payload changed. */
function withFlippedBit(envelope: SaveEnvelope, at: number): SaveEnvelope {
  const bytes = new Uint8Array(envelope.payload.slice(0));
  bytes[at] = (bytes[at] as number) ^ 0x10;
  return { ...envelope, payload: bytes.buffer };
}

describe("a save of realistic size", () => {
  // 440 x 440 tiles: about 42,000 road tiles, 24,000 buildings and 2,400 wardens on patrol. The game's own cap is 1,000 buildings.
  const city = bigCity(440, 700);
  const hashAtSave = city.sim.hash();
  const doc = city.sim.serialize();

  it("is a document of 1-3 MB (NFR-SAVE-02)", async () => {
    expect(city.roadTiles).toBeGreaterThan(40000);
    expect(city.buildings).toBeGreaterThan(20000);
    expect(city.sim.view.walkers.count).toBeGreaterThan(2000);
    const envelope = must(await sealEnvelope(doc, stamp(1000), { compression: null }));
    expect(envelope.payloadLength).toBeGreaterThan(1024 * 1024);
    expect(envelope.payloadLength).toBeLessThan(3 * 1024 * 1024);
    expect(envelope.payload.byteLength).toBe(envelope.payloadLength);
  });

  it("writes and reads back hash-equal through envelope, gzip and storage, and plays on identically", async () => {
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression: gzip });
    const slot = must(await service.save("city/manual/1", doc, stamp(1000, { slotKind: "manual", population: 1234 }), { verify: true }));
    expect(slot.status).toBe("verified");
    expect(slot.header?.payloadEncoding).toBe("gzip");
    expect(slot.header?.saveVersion).toBe(SAVE_VERSION);
    expect(slot.header?.tick).toBe(700);
    expect(slot.header?.population).toBe(1234);
    expect(slot.storedBytes).toBeLessThan((slot.header?.payloadLength ?? 0) / 4);
    expect(storage.usedBytes()).toBe(slot.storedBytes);

    const loaded = must(await service.load("city/manual/1", revive));
    expect(loaded.value.hash()).toBe(hashAtSave);
    expect(loaded.value.view.tick).toBe(700);
    expect(loaded.migratedFrom).toBeNull();
    expect(runOn(loaded.value, 300)).toEqual(runOn(revive(doc), 300));
  });

  it("falls back to a raw payload when the platform cannot compress, and records that", async () => {
    expect(detectCompression({})).toBeNull();
    expect(detectCompression({ CompressionStream: globalThis.CompressionStream } as never)).toBeNull(); // cannot read back
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression: detectCompression({}) });
    const slot = must(await service.save("city/manual/1", doc, stamp(1000), { verify: true }));
    expect(slot.header?.payloadEncoding).toBe("none");
    expect(slot.storedBytes).toBe(slot.header?.payloadLength);
    expect(must(await service.load("city/manual/1", revive)).value.hash()).toBe(hashAtSave);
  });

  it("reads a raw save on a platform that compresses, and refuses a gzip save on one that cannot inflate", async () => {
    const raw = must(await sealEnvelope(doc, stamp(1), { compression: null }));
    expect(revive(must(await openEnvelope(raw, { compression: gzip })).doc).hash()).toBe(hashAtSave);
    const packed = must(await sealEnvelope(doc, stamp(1), { compression: gzip }));
    expect(packed.payloadEncoding).toBe("gzip");
    const refused = await openEnvelope(packed, { compression: null });
    expect(reason(refused)).toBe("save.unsupported.noCompression");
    expect(refused.ok ? "" : refused.kind).toBe("unsupported");
  });

  it("writes the save even when the compressor fails", async () => {
    const failing: Compression = {
      compress: () => Promise.resolve({ ok: false, kind: "unsupported", reason: "save.unsupported.noCompression", detail: "test" }),
      decompress: gzip.decompress,
    };
    const envelope = must(await sealEnvelope(doc, stamp(1), { compression: failing }));
    expect(envelope.payloadEncoding).toBe("none");
    expect(revive(must(await openEnvelope(envelope, { compression: failing })).doc).hash()).toBe(hashAtSave);
  });
});

describe("envelope", () => {
  const sim = smallCity(120);
  const doc: SaveDoc = sim.serialize();

  it("carries the SAV-M1 fields, taken from the document and the stamp", async () => {
    const envelope = must(await sealEnvelope(doc, stamp(1766500000000, {
      slotKind: "checkpoint", calendar: { yearIndex: 2, monthIndex: 3, dayIndex: 4 }, population: 310, playtimeMs: 5400000, devCommandsUsed: true,
    }), { compression: gzip }));
    const { payload, ...header } = envelope;
    expect(payload).toBeInstanceOf(ArrayBuffer);
    expect(header).toEqual({
      format: "rcsave",
      saveVersion: SAVE_VERSION,
      gameVersion: "0.0.0-test",
      contentVersion: doc.contentVersion,
      missionId: "test-mission",
      mapId: "valley-48",
      seed: 7,
      tick: 120,
      calendar: { yearIndex: 2, monthIndex: 3, dayIndex: 4 },
      population: 310,
      playtimeMs: 5400000,
      createdAt: 1766500000000,
      slotKind: "checkpoint",
      flags: { devCommandsUsed: true },
      payloadEncoding: "gzip",
      payloadLength: header.payloadLength,
      payloadHash: header.payloadHash,
    });
    expect(Number.isInteger(header.saveVersion)).toBe(true);
    expect(header.payloadHash).toBe(header.payloadHash >>> 0);
  });

  it("does not depend on the time of saving or on the interface section for the payload hash", async () => {
    const a = must(await sealEnvelope(doc, stamp(1), { compression: null }));
    const b = must(await sealEnvelope(doc, stamp(999999, { ui: { camera: { x: 4, y: 9, zoom: 2 }, lastLens: "water" } }), { compression: null }));
    expect(b.payloadHash).toBe(a.payloadHash);
    expect(new Uint8Array(b.payload)).toEqual(new Uint8Array(a.payload));
    const opened = must(await openEnvelope(b));
    expect(opened.ui).toEqual({ camera: { x: 4, y: 9, zoom: 2 }, lastLens: "water" });
    expect(revive(opened.doc).hash()).toBe(sim.hash());
  });

  it("loads a save whose interface section is missing or damaged", async () => {
    const envelope = must(await sealEnvelope(doc, stamp(1), { compression: gzip }));
    for (const ui of [undefined, null, 7, "camera", [1, 2], JSON.parse('{"__proto__": {"x": 1}}') as unknown, { n: Number.NaN }]) {
      const opened = must(await openEnvelope({ ...envelope, ui }, { compression: gzip }));
      expect(opened.ui).toBeNull();
      expect(revive(opened.doc).hash()).toBe(sim.hash());
    }
  });

  it("refuses a payload with any damage: changed bits, cut short, padded, wrong hash, wrong length", async () => {
    for (const compression of [gzip, null]) {
      const envelope = must(await sealEnvelope(doc, stamp(1), { compression }));
      const size = envelope.payload.byteLength;
      // A changed bit either makes the save refuse to open, or (in the few bytes of a gzip
      // wrapper that carry no data, such as its "written on" field) changes nothing at all.
      // It never yields a different city.
      let refused = 0;
      const places = [0, size >> 2, size >> 1, size - 1];
      for (let i = 0; i < 61; i++) places.push(Math.floor((i * (size - 1)) / 60));
      for (const at of places) {
        const result = await openEnvelope(withFlippedBit(envelope, at), { compression });
        if (result.ok) {
          expect(revive(result.value.doc).hash(), `${envelope.payloadEncoding}, bit flipped at ${String(at)}`).toBe(sim.hash());
        } else {
          expect(result.kind, `${envelope.payloadEncoding}, bit flipped at ${String(at)}`).toBe("corrupt");
          refused++;
        }
      }
      expect(refused).toBeGreaterThanOrEqual(compression === null ? places.length : places.length - 4);
      for (const at of [0, size >> 2, size >> 1, size - 1]) {
        expect((await openEnvelope(withFlippedBit(envelope, at), { compression })).ok, `bit flipped at ${String(at)}`).toBe(false);
      }
      for (const length of [0, 1, 20, size >> 1, size - 1]) {
        const result = await openEnvelope({ ...envelope, payload: envelope.payload.slice(0, length) }, { compression });
        expect(result.ok ? "" : result.kind, `${envelope.payloadEncoding}, cut to ${String(length)}`).toBe("corrupt");
      }
      const longer = new Uint8Array(size + 8);
      longer.set(new Uint8Array(envelope.payload));
      expect((await openEnvelope({ ...envelope, payload: longer.buffer }, { compression })).ok).toBe(false);
      expect(reason(await openEnvelope({ ...envelope, payloadHash: (envelope.payloadHash + 1) >>> 0 }, { compression }))).toBe("save.corrupt.hashMismatch");
      expect((await openEnvelope({ ...envelope, payloadLength: envelope.payloadLength - 8 }, { compression })).ok).toBe(false);
      expect((await openEnvelope({ ...envelope, payloadLength: envelope.payloadLength + 8 }, { compression })).ok).toBe(false);
    }
  });

  it("stops inflating at the length the envelope declares (no unbounded expansion)", async () => {
    // 8 MB of zeros shrink to a few kilobytes of gzip; the envelope claims a small payload.
    const bomb = must(await gzip.compress(new Uint8Array(8 * 1024 * 1024)));
    expect(bomb.byteLength).toBeLessThan(64 * 1024);
    const envelope = must(await sealEnvelope(doc, stamp(1), { compression: gzip }));
    const copy = new Uint8Array(bomb.byteLength);
    copy.set(bomb);
    const result = await openEnvelope({ ...envelope, payload: copy.buffer }, { compression: gzip });
    expect(reason(result)).toBe("save.corrupt.badPayload");
    expect(reason(await gzip.decompress(bomb, 1024 * 1024))).toBe("save.unsupported.tooLarge");
    // And a declared length over the cap is refused before any inflating.
    const huge = await openEnvelope({ ...envelope, payloadLength: DEFAULT_SAVE_LIMITS.maxPayloadBytes + 1 }, { compression: gzip });
    expect(reason(huge)).toBe("save.unsupported.tooLarge");
  });

  it("refuses a save from a newer build as unsupported, before touching its payload", async () => {
    const envelope = must(await sealEnvelope(doc, stamp(1), { compression: gzip }));
    const newer = { ...envelope, saveVersion: SAVE_VERSION + 1, payload: new ArrayBuffer(3) };
    const result = await openEnvelope(newer, { compression: gzip });
    expect(reason(result)).toBe("save.unsupported.versionTooNew");
    expect(result.ok ? "" : result.kind).toBe("unsupported");
  });

  it("checks every metadata field and keeps only the known ones", async () => {
    const envelope = must(await sealEnvelope(doc, stamp(1), { compression: null }));
    expect(must(readEnvelopeHeader({ ...envelope, extra: "dropped" }))).not.toHaveProperty("extra");
    expect(must(readEnvelopeHeader(envelope))).not.toHaveProperty("payload");
    const bad: Record<string, unknown>[] = [
      { format: "other" }, { saveVersion: 1.5 }, { saveVersion: 0 }, { saveVersion: "1" }, { gameVersion: 3 }, { gameVersion: "v".repeat(300) },
      { mapId: null }, { seed: 0.5 }, { tick: -1 }, { calendar: null }, { calendar: { yearIndex: 0, monthIndex: -1, dayIndex: 0 } },
      { population: -1 }, { playtimeMs: Number.NaN }, { createdAt: "yesterday" }, { slotKind: "cloud" }, { flags: {} },
      { flags: { devCommandsUsed: 1 } }, { payloadEncoding: "zip" }, { payloadHash: -1 }, { payloadHash: 2 ** 32 }, { payloadLength: -1 },
    ];
    for (const change of bad) {
      const result = await openEnvelope({ ...envelope, ...change });
      expect(reason(result), JSON.stringify(change)).toBe("save.corrupt.badEnvelope");
    }
    for (const notAnEnvelope of [null, undefined, 5, "rcsave", [], { format: "rcsave" }]) {
      expect(reason(await openEnvelope(notAnEnvelope))).toBe("save.corrupt.badEnvelope");
    }
    expect(reason(await openEnvelope({ ...envelope, payload: new Uint8Array(envelope.payload) }))).toBe("save.corrupt.badEnvelope");
    expect(reason(await openEnvelope({ ...envelope, payload: "bytes" }))).toBe("save.corrupt.badEnvelope");
  });

  it("refuses a document whose version disagrees with its envelope", async () => {
    const other = must(await sealEnvelope({ ...doc, saveVersion: SAVE_VERSION + 5 }, stamp(1), { compression: null }));
    expect(reason(await openEnvelope({ ...other, saveVersion: SAVE_VERSION }))).toBe("save.corrupt.badDocument");
  });
});

describe("start parameters in the envelope", () => {
  const doc = smallCity(5).serialize();
  const start = { missionId: "m", mapId: "map", seed: 7, startTick: 2880, startFunds: 1500, sandbox: false, councilPaysWages: true };
  it("are carried when the caller gives them and simply absent in an older save", async () => {
    const without = must(await sealEnvelope(doc, stamp(1)));
    expect("start" in without).toBe(false);
    expect(must(readEnvelopeHeader(without)).start).toBeUndefined();
    const sealed = must(await sealEnvelope(doc, stamp(1, { start })));
    expect(must(readEnvelopeHeader(sealed)).start).toEqual(start);
    expect(must(await openEnvelope(sealed)).header.start).toEqual(start);
  });
  it("are checked field by field, and nothing else is taken over", async () => {
    const sealed = must(await sealEnvelope(doc, stamp(1, { start })));
    expect(reason(readEnvelopeHeader({ ...sealed, start: { ...start, startTick: -1 } }))).toBe("save.corrupt.badEnvelope");
    expect(reason(readEnvelopeHeader({ ...sealed, start: "later" }))).toBe("save.corrupt.badEnvelope");
    expect(must(readEnvelopeHeader({ ...sealed, start: { ...start, extra: 1 } })).start).toEqual(start);
  });
});

describe("the name of a manual save in the envelope", () => {
  const doc = smallCity(5).serialize();
  it("is carried as typed, in the slot list and through a file, and absent when none was given", async () => {
    const without = must(await sealEnvelope(doc, stamp(1)));
    expect("name" in without).toBe(false);
    const name = "Перед разливом, год 3";
    const sealed = must(await sealEnvelope(doc, stamp(1, { slotKind: "manual", name })));
    expect(must(readEnvelopeHeader(sealed)).name).toBe(name);
    expect(must(await openEnvelope(sealed)).header.name).toBe(name);
    // The same payload: a name is a label and is not part of what is hashed.
    expect(sealed.payloadHash).toBe(without.payloadHash);
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression: gzip });
    must(await service.save("city-1/manual/1", doc, stamp(2, { slotKind: "manual", name })));
    expect(must(await service.list()).slots[0]?.header?.name).toBe(name);
    const second = createSaveService({ storage: createMemoryStorage(), compression: gzip });
    const imported = must(await second.importSave(must(envelopeToFile(sealed))));
    expect(imported.slot.header?.name).toBe(name);
  });
  it("is cut at the longest length when written, and a name that is no short text is left out when read", async () => {
    const long = "я".repeat(MAX_SAVE_NAME_LENGTH + 20);
    const sealed = must(await sealEnvelope(doc, stamp(1, { name: long })));
    expect(sealed.name).toBe("я".repeat(MAX_SAVE_NAME_LENGTH));
    for (const name of [long, "", 7, null, { text: "x" }]) {
      const header = must(readEnvelopeHeader({ ...sealed, name }));
      expect(header.name).toBeUndefined();
      expect(header.payloadHash).toBe(sealed.payloadHash);
    }
  });
});
