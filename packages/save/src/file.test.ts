// Export to a file and import from one (SAV-M9, SAV-M12, SEC-M3). An imported file is
// untrusted: whatever is wrong with it is answered with a typed result, never an exception,
// and an import never writes over a slot that exists.
import { describe, expect, it } from "vitest";
import { SAVE_VERSION } from "@rc/sim-core";
import { detectCompression } from "./compression";
import { packContainer } from "./container";
import type { JsonObject } from "./container";
import { DEFAULT_SAVE_LIMITS, headerOf, sealEnvelope } from "./envelope";
import type { SaveEnvelope } from "./envelope";
import { SAVE_FILE_EXTENSION, SAVE_FILE_MIME, envelopeToFile, fileToEnvelope, saveFileBlob } from "./file";
import type { SaveResult } from "./result";
import { createSaveService } from "./service";
import type { SaveStorage } from "./storage";
import { createMemoryStorage } from "./storage-memory";
import { bigCity, revive, smallCity, stamp } from "./test-support";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

const compression = detectCompression();
const sim = smallCity(200);
const doc = sim.serialize();

async function exportedFile(extra: { ui?: JsonObject; profile?: JsonObject } = {}): Promise<Uint8Array> {
  const service = createSaveService({ storage: createMemoryStorage(), compression });
  must(await service.save("city/manual/1", doc, stamp(1766500000000, { slotKind: "manual", population: 55, ...(extra.ui ? { ui: extra.ui } : {}) })));
  return must(await service.exportSave("city/manual/1", extra.profile)).fileBytes;
}

/** A file with a valid outer structure and checksum around any header and payload. */
function fileWith(header: Record<string, unknown>, payload: Uint8Array, sectionName = "payload"): Uint8Array {
  return must(packContainer(header as JsonObject, [{ name: sectionName, data: payload }]));
}

describe("export and import", () => {
  it("export, wipe, import: the state hash is identical (big city, gzip)", async () => {
    const city = bigCity(448, 300);
    const first = createSaveService({ storage: createMemoryStorage(), compression });
    must(await first.save("city/auto/0", city.sim.serialize(), stamp(5)));
    const { fileBytes, header } = must(await first.exportSave("city/auto/0"));
    expect(header?.slotKind).toBe("auto");
    expect(fileBytes.byteLength).toBeLessThan((header?.payloadLength ?? 0) / 4);

    // A different, empty storage: the site data was cleared, or it is another machine.
    const second = createSaveService({ storage: createMemoryStorage(), compression });
    const report = must(await second.importSave(fileBytes, { validate: revive }));
    expect(report.slot.status).toBe("verified");
    expect(report.slot.header?.slotKind).toBe("manual");
    expect(report.migratedFrom).toBeNull();
    expect(must(await second.load(report.slot.slotId, revive)).value.hash()).toBe(city.sim.hash());
  });

  it("a file written without compression imports where compression exists, and the other way round is refused as unsupported", async () => {
    const plain = createSaveService({ storage: createMemoryStorage(), compression: null });
    must(await plain.save("a", doc, stamp(1)));
    const rawFile = must(await plain.exportSave("a")).fileBytes;
    const modern = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await modern.importSave(rawFile));
    expect(imported.slot.header?.payloadEncoding).toBe("none");
    expect(must(await modern.load(imported.slot.slotId, revive)).value.hash()).toBe(sim.hash());

    const gzipFile = await exportedFile();
    const storage = createMemoryStorage();
    const result = await createSaveService({ storage, compression: null }).importSave(gzipFile);
    expect(reason(result)).toBe("save.unsupported.noCompression");
    expect(storage.records.size).toBe(0);
  });

  it("marks the file as an export, carries the interface and profile sections, and keeps the profile out of the slot", async () => {
    const file = await exportedFile({ ui: { lastLens: "water" }, profile: { campaignProgress: 3 } });
    const envelope = must(fileToEnvelope(file));
    expect(envelope.slotKind).toBe("export");
    expect(envelope.ui).toEqual({ lastLens: "water" });
    expect(envelope.profile).toEqual({ campaignProgress: 3 });

    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    const report = must(await service.importSave(file));
    expect(report.profile).toEqual({ campaignProgress: 3 });
    const stored = storage.records.get(report.slot.slotId) as SaveEnvelope;
    expect(stored.profile).toBeUndefined();
    expect(stored.ui).toEqual({ lastLens: "water" });
    expect(must(await service.load(report.slot.slotId)).ui).toEqual({ lastLens: "water" });

    expect(SAVE_FILE_EXTENSION).toBe(".rcsave");
    const blob = saveFileBlob(file);
    expect(blob.size).toBe(file.byteLength);
    expect(blob.type).toBe(SAVE_FILE_MIME);
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(file);
  });

  it("never writes over an existing slot: every import gets a slot of its own", async () => {
    const file = await exportedFile();
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    must(await service.save("import/1", doc, stamp(1)));
    must(await service.save("import/2", doc, stamp(2)));
    must(await service.save("import/3", doc, stamp(3)));
    const before = new Map(storage.records);

    const ids: string[] = [];
    for (let i = 0; i < 4; i++) ids.push(must(await service.importSave(file)).slot.slotId);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(before.has(id)).toBe(false);
    for (const [slotId, record] of before) expect(storage.records.get(slotId)).toBe(record);
    expect(storage.records.size).toBe(7);
    expect(must(await service.importSave(file, { slotPrefix: "city-9/manual/" })).slot.slotId.startsWith("city-9/manual/")).toBe(true);
  });

  it("does not write over a slot that another tab filled between the look at the index and the write", async () => {
    const file = await exportedFile();
    const inner = createMemoryStorage();
    const other = must(await sealEnvelope(smallCity(10, 3).serialize(), stamp(9), { compression }));
    let racing: "twice" | "always" = "twice";
    let raced = 0;
    // Storage as this tab sees it: each time it has read the index, another tab saves into
    // the slots this tab is about to pick.
    const storage: SaveStorage = {
      ...inner,
      async readIndex() {
        const index = await inner.readIndex();
        if (!index.ok) return index;
        if (racing === "twice" && raced < 2) {
          raced++;
          must(await inner.writeSave(`import/${String(index.value.nextSeq)}`, other, "create"));
        } else if (racing === "always") {
          for (let k = 0; k < 4; k++) must(await inner.writeSave(`import/${String(index.value.nextSeq + k)}`, other, "create"));
        }
        return index;
      },
    };
    const service = createSaveService({ storage, compression });
    const report = must(await service.importSave(file));
    expect(raced).toBe(2);
    const taken = [...inner.records.keys()].filter((id) => id !== report.slot.slotId);
    expect(taken.length).toBe(2);
    for (const id of taken) expect((inner.records.get(id) as SaveEnvelope).payloadHash).toBe(other.payloadHash);
    expect(must(await service.load(report.slot.slotId, revive)).value.hash()).toBe(sim.hash());

    // When the other tab wins every time, the import gives up with a typed result instead of overwriting.
    racing = "always";
    const imported = inner.records.get(report.slot.slotId);
    const result = await service.importSave(file);
    expect(reason(result)).toBe("save.blocked.slotExists");
    expect(result.ok ? "" : result.kind).toBe("blocked");
    expect(inner.records.size).toBe(3 + 16); // four attempts, four slots taken by the other tab each time
    for (const [id, record] of inner.records) {
      if (id === report.slot.slotId) expect(record).toBe(imported);
      else expect((record as SaveEnvelope).payloadHash).toBe(other.payloadHash);
    }
  });

  it("refuses a file cut short at any length, with a typed result and nothing stored", async () => {
    const file = await exportedFile();
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    const lengths = [0, 1, 4, 7, 8, 9, 100, file.length >> 1, file.length - 5, file.length - 4, file.length - 1];
    for (let i = 0; i < 40; i++) lengths.push(Math.floor((i * file.length) / 40));
    for (const length of lengths) {
      const result = await service.importSave(file.subarray(0, length));
      expect(result.ok, `cut at ${String(length)} of ${String(file.length)}`).toBe(false);
      if (!result.ok) expect(result.kind, `cut at ${String(length)}`).toBe("corrupt");
    }
    expect(storage.records.size).toBe(0);
    expect(must(await service.list()).slots).toEqual([]);
  });

  it("refuses a file with changed bytes anywhere, and a file that is something else", async () => {
    const file = await exportedFile();
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    for (let i = 0; i <= 50; i++) {
      const at = Math.floor((i * (file.length - 1)) / 50);
      const damaged = file.slice();
      damaged[at] = (damaged[at] as number) ^ 0x01;
      const result = await service.importSave(damaged);
      expect(result.ok, `byte ${String(at)}`).toBe(false);
    }
    const text = new TextEncoder().encode("{\"format\":\"rcsave\",\"note\":\"a JSON file, not a save\"}");
    expect(reason(await service.importSave(text))).toBe("save.corrupt.badMagic");
    expect(reason(await service.importSave(new Uint8Array(5000)))).toBe("save.corrupt.badMagic");
    expect(storage.records.size).toBe(0);
  });

  it("applies the size cap before reading anything", async () => {
    const file = await exportedFile();
    const storage = createMemoryStorage();
    const tight = createSaveService({ storage, compression, limits: { ...DEFAULT_SAVE_LIMITS, maxFileBytes: file.length - 1 } });
    const result = await tight.importSave(file);
    expect(reason(result)).toBe("save.unsupported.tooLarge");
    const garbage = new Uint8Array(file.length + 10).fill(7); // too large is answered before "not a save file"
    expect(reason(await tight.importSave(garbage))).toBe("save.unsupported.tooLarge");
    const small = createSaveService({ storage, compression, limits: { ...DEFAULT_SAVE_LIMITS, maxPayloadBytes: 1000 } });
    expect(reason(await small.importSave(file))).toBe("save.unsupported.tooLarge");
    expect(storage.records.size).toBe(0);
  });

  it("refuses well-formed files with hostile contents", async () => {
    const envelope = must(await sealEnvelope(doc, stamp(1), { compression }));
    const header = headerOf(envelope) as unknown as Record<string, unknown>;
    const payload = new Uint8Array(envelope.payload);
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    const importing = async (file: Uint8Array): Promise<string> => reason(await service.importSave(file));

    expect(await importing(fileWith(header, payload))).toBe("ok");
    storage.records.clear();
    expect(await importing(fileWith({ ...header, payloadLength: 2 ** 40 }, payload))).toBe("save.unsupported.tooLarge");
    expect(await importing(fileWith({ ...header, payloadLength: 16 }, payload))).toBe("save.corrupt.badPayload");
    expect(await importing(fileWith({ ...header, payloadHash: 1 }, payload))).toBe("save.corrupt.hashMismatch");
    expect(await importing(fileWith({ ...header, saveVersion: SAVE_VERSION + 1 }, payload))).toBe("save.unsupported.versionTooNew");
    expect(await importing(fileWith({ ...header, format: "other" }, payload))).toBe("save.corrupt.badEnvelope");
    expect(await importing(fileWith({ ...header, payloadEncoding: "none" }, payload))).toBe("save.corrupt.truncated");
    expect(await importing(fileWith(header, payload, "other-name"))).toBe("save.corrupt.badSection");
    expect(await importing(fileWith(header, new Uint8Array(0)))).toBe("save.corrupt.badPayload");
    expect(await importing(must(packContainer(header as JsonObject, [])))).toBe("save.corrupt.badSection");
    const twoSections = must(packContainer(header as JsonObject, [{ name: "payload", data: payload }, { name: "payload", data: payload }]));
    expect(await importing(twoSections)).toBe("save.unsupported.tooLarge");
    expect(await importing(must(packContainer(header as JsonObject, [{ name: "payload", data: new Uint32Array(8) }])))).toBe("save.corrupt.badSection");
    expect(await importing(must(packContainer([header] as unknown as JsonObject, [{ name: "payload", data: payload }])))).toBe("save.corrupt.badEnvelope");
    expect(storage.records.size).toBe(0);
  });

  it("refuses a file whose document the core does not accept, and stores nothing", async () => {
    // A document that is well-formed for the codec but not a city: the core's own checks decide.
    const broken = { ...doc, grid: { ...doc.grid, width: doc.grid.width + 1 } };
    const envelope = must(await sealEnvelope(broken, stamp(1), { compression }));
    const file = must(envelopeToFile(envelope));
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    const result = await service.importSave(file, { validate: revive });
    expect(reason(result)).toBe("save.corrupt.badDocument");
    expect(result.ok ? "" : result.detail).toContain("load.badShape");
    expect(storage.records.size).toBe(0);
  });
});
