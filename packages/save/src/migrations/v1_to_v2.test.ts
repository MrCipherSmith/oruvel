// Save version 1 -> 2 on a real version 1 file, written by the last commit that wrote that
// version (fixtures/README.md).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAVE_VERSION } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { sealEnvelope } from "../envelope";
import { fileToEnvelope } from "../file";
import { hashBytes } from "../hash";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { revive, runOn, stamp } from "../test-support";
import { saveMigrations } from "./index";
import { v1ToV2 } from "./v1_to_v2";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v1-scripted-city.rcsave", import.meta.url)));

/** The document exactly as version 1 wrote it. A new copy each time. */
async function v1Doc(): Promise<Record<string, unknown>> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}

describe("migration from save version 1 to 2", () => {
  it("has the file that was made at version 1, byte for byte", async () => {
    expect([file.length, hashBytes(file)]).toEqual([1728, 0x19fb75e9]);
    expect(must(fileToEnvelope(file)).saveVersion).toBe(1);
    const doc = await v1Doc();
    expect(doc["saveVersion"]).toBe(1);
    expect(doc["pathQueue"]).toBeUndefined();
    expect(Object.keys((doc["grid"] as SaveDoc["grid"]).layers).sort()).toEqual(["height", "occupant", "road", "terrain"]);
  });

  it("imports, loads and runs 1,000 ticks without an invariant error", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(1);
    const { value: sim, migratedFrom } = must(await service.load(imported.slot.slotId, revive));
    expect(migratedFrom).toBe(1);
    expect([sim.view.tick, sim.view.seed, sim.view.mapId, sim.view.missionId]).toEqual([1310, 411, "fixture-valley", "fixture-mission"]);
    expect([sim.view.buildings.count, sim.view.walkers.count]).toEqual([9, 3]);
    // The two orders that were waiting in the save are carried out by the first step.
    expect(sim.step().rejected).toEqual([]);
    expect(sim.view.buildings.count).toBe(10);
    for (let i = 1; i < 1000; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    // What it is now is an ordinary save of this version.
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("gives the same city every time, flood included", async () => {
    const first = revive(must(saveMigrations.upgrade(await v1Doc(), 1)) as unknown as SaveDoc);
    const second = revive(must(saveMigrations.upgrade(await v1Doc(), 1)) as unknown as SaveDoc);
    expect(first.hash()).toBe(second.hash());
    expect(first.view.flood.active).toBe(true);
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
  });

  it("carries every version 1 field over, adds only the new ones and leaves its input alone", async () => {
    const before = await v1Doc();
    const doc = await v1Doc();
    const after = v1ToV2.migrate(doc) as unknown as SaveDoc;
    expect(doc).toEqual(before);
    const { floodStrengths, ...idTables } = after.idTables;
    const { resource, fertility, ...layers } = after.grid.layers;
    const { floodStrength, floodNextPlusOne, floodForecastPlusOne, floodWeights, ...city } = after.city;
    const { pathQueue, ...rest } = after;
    expect({ ...rest, idTables, grid: { ...after.grid, layers }, city }).toEqual(before);
    expect([floodStrengths, floodStrength, floodNextPlusOne, floodForecastPlusOne]).toEqual([[], 0, 0, 0]);
    expect(floodWeights).toEqual(new Int32Array(0));
    expect(resource).toEqual(new Uint8Array(40 * 32));
    expect(fertility).toEqual(new Uint8Array(40 * 32));
    expect(pathQueue.count).toBe(0);
  });

  it("refuses to run twice on the same document; the chain itself passes a current document through", async () => {
    // The chain brings a version 1 document all the way to the current version.
    const once = must(saveMigrations.upgrade(await v1Doc(), 1));
    expect(once["saveVersion"]).toBe(SAVE_VERSION);
    const twice = saveMigrations.upgrade(once, 1);
    expect(twice.ok ? "ok" : twice.reason).toBe("save.corrupt.migrationFailed");
    expect(must(saveMigrations.upgrade(once, SAVE_VERSION))).toBe(once);
    // The step alone makes version 2 of it and refuses what it made.
    const step = v1ToV2.migrate(await v1Doc());
    expect(() => v1ToV2.migrate({ ...step, saveVersion: 2 })).toThrow("not a version 1 document");
  });

  it("answers for a version 1 document with missing or lying parts, and allocates nothing for a claimed size", async () => {
    const doc = await v1Doc();
    const grid = doc["grid"] as SaveDoc["grid"];
    for (const broken of [{ ...doc, grid: undefined }, { ...doc, city: 5 }, { ...doc, idTables: [] }, { ...doc, grid: { ...grid, layers: { ...grid.layers, terrain: 1e9 } } }]) {
      const result = saveMigrations.upgrade(broken, 1);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
    const lying = must(saveMigrations.upgrade({ ...doc, grid: { ...grid, width: 2 ** 30, height: 2 ** 30 } }, 1)) as unknown as SaveDoc;
    expect(lying.grid.layers["fertility"]?.length).toBe(40 * 32);
    const storage = createMemoryStorage();
    const service = createSaveService({ storage, compression });
    const sealed = must(await sealEnvelope({ ...doc, grid: { ...grid, width: 2 ** 30 } } as unknown as SaveDoc, stamp(1), { compression }));
    must(await storage.writeSave("a", sealed, "create"));
    const loaded = await service.load("a", revive);
    expect(loaded.ok ? "ok" : loaded.reason).toBe("save.corrupt.badDocument");
  });
});
