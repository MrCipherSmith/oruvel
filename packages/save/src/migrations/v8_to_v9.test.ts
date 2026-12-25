// Save version 8 -> 9 on the real version 8 file (fixtures/README.md): the state of a town that
// pays its own way. An old town gets none of it, and nothing else of the save changes.
import { readFileSync } from "node:fs";
import type { MapDoc, MissionDef } from "@rc/content";
import { SAVE_VERSION, createSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { fileToEnvelope } from "../file";
import { hashBytes } from "../hash";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { content, revive, runOn } from "../test-support";
import { saveMigrations } from "./index";
import { v8ToV9 } from "./v8_to_v9";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v8-scripted-city.rcsave", import.meta.url)));
const NEW_FIELDS = ["townRules", "taxStep", "wageStep", "maxFamilies", "fullStoreYear", "sectorOrder", "sectorsOff"];

/** The document exactly as version 8 wrote it. A new copy each time. */
async function v8Doc(): Promise<Bag> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const cityOf = (doc: Bag): Bag => doc["city"] as Bag;
const columnsOf = (doc: Bag): Bag => (doc["buildings"] as Bag)["columns"] as Bag;
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 8)) as unknown as SaveDoc;

/** A version 9 document with everything version 9 added taken out again. */
function without9(doc: Bag): Bag {
  const { off, ...columns } = columnsOf(doc);
  const { sectors, ...idTables } = doc["idTables"] as Bag;
  expect([off, sectors]).not.toContain(undefined);
  return {
    ...doc, idTables, buildings: { ...(doc["buildings"] as Bag), columns },
    city: Object.fromEntries(Object.entries(cityOf(doc)).filter(([name]) => !NEW_FIELDS.includes(name))),
  };
}

describe("migration from save version 8 to 9", () => {
  it("has the file that was made at version 8, byte for byte, and it does not hold the new fields", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(8);
    expect([file.length, hashBytes(file)]).toEqual([3891, 0x81d37b87]);
    const doc = await v8Doc();
    for (const name of NEW_FIELDS) expect(cityOf(doc)[name], name).toBeUndefined();
    expect(columnsOf(doc)["off"]).toBeUndefined();
  });

  it("gives an old town no town rules, the default steps and order and nothing switched off, and changes nothing else; the input is left alone", async () => {
    const before = await v8Doc();
    const doc = await v8Doc();
    const after = v8ToV9.migrate(doc);
    expect(doc).toEqual(before);
    expect(cityOf(after)).toMatchObject({
      townRules: 0, taxStep: 2, wageStep: 2, maxFamilies: 0, fullStoreYear: 0,
      sectorOrder: Uint8Array.of(0, 1, 2, 3, 4, 5, 6, 7, 8), sectorsOff: new Uint8Array(9),
    });
    expect((after["idTables"] as Bag)["sectors"]).toEqual(content.labour.sectors.map((sector) => sector.id));
    expect(columnsOf(after)["off"]).toEqual(new Uint8Array((before["buildings"] as Bag)["slots"] as number));
    expect(without9(after)).toEqual(before);
  });

  it("gives a town of mission 1 exactly what a new one is founded with", () => {
    const mission = content.missions.find((entry) => entry.id === "m01_first_furrow") as unknown as MissionDef;
    const width = 40;
    const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
    const sim = createSim(content, map, mission, 3);
    const fresh = sim.serialize();
    const migrated = upgraded({ ...without9(fresh as unknown as Bag), saveVersion: 8 });
    // Fields that later versions added are matched by name when the town is loaded.
    expect(revive(migrated).serialize()).toEqual(fresh);
    expect(revive(migrated).hash()).toBe(sim.hash());
  });

  it("imports, loads and runs 1,000 ticks; no tax, no wages, and the hands go by the order of the data", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(8);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect(sim.view.treasury()).toBeNull();
    expect(sim.view.labour()).toMatchObject({ open: false, seasonal: 0 });
    expect(sim.view.labour().sectors.map((sector) => [sector.sector, sector.on])).toEqual(content.labour.sectors.map((_, sector) => [sector, true]));
    expect(sim.view.ledger().lines.filter((line) => line.line === "ledger.tax" || line.line === "ledger.wages").map((line) => line.lastYear + line.thisYear)).toEqual([0, 0]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, second] = [revive(upgraded(await v8Doc())), revive(upgraded(await v8Doc()))];
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const doc = await v8Doc();
    expect(() => v8ToV9.migrate({ ...doc, saveVersion: 9 })).toThrow("not a version 8 document");
    for (const bad of [{ ...doc, city: 5 }, { ...doc, city: undefined }, { ...doc, idTables: undefined }, { ...doc, buildings: { slots: 3 } }, { ...doc, buildings: { ...(doc["buildings"] as Bag), slots: -1 } }]) {
      const result = saveMigrations.upgrade(bad, 8);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
