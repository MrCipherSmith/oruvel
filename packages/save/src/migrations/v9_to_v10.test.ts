// Save version 9 -> 10 on the real version 9 file (fixtures/README.md): the state of a town that
// makes things. An old town gets none of it, and nothing else of the save changes.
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
import { v9ToV10 } from "./v9_to_v10";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v9-scripted-city.rcsave", import.meta.url)));

/** The document exactly as version 9 wrote it. A new copy each time. */
async function v9Doc(): Promise<Bag> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 9)) as unknown as SaveDoc;

/** A version 10 document with everything version 10 added taken out again. */
function without10(doc: Bag): Bag {
  const { bookFields, ...idTables } = part(doc, "idTables");
  const { bookNow, bookLast, ...city } = part(doc, "city");
  const { policy, ...stores } = part(doc, "stores");
  expect([bookFields, bookNow, bookLast, policy]).not.toContain(undefined);
  return { ...doc, idTables, city, stores };
}

describe("migration from save version 9 to 10", () => {
  it("has the file that was made at version 9, byte for byte, and it does not hold the new fields", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(9);
    expect([file.length, hashBytes(file)]).toEqual([4084, 0x47eb89f5]);
    const doc = await v9Doc();
    expect([part(doc, "city")["bookNow"], part(doc, "city")["bookLast"], part(doc, "stores")["policy"], part(doc, "idTables")["bookFields"]])
      .toEqual([undefined, undefined, undefined, undefined]);
  });

  it("gives an old town no policy and an empty book, and changes nothing else; the input is left alone", async () => {
    const before = await v9Doc();
    const doc = await v9Doc();
    const after = v9ToV10.migrate(doc);
    expect(doc).toEqual(before);
    const goods = part(before, "idTables")["goods"] as string[];
    expect(part(after, "idTables")["bookFields"]).toEqual(["made", "used", "burnt", "cleared"]);
    expect(part(after, "city")).toMatchObject({ bookNow: new Int32Array(4 * goods.length), bookLast: new Int32Array(4 * goods.length) });
    expect(part(after, "stores")["policy"]).toEqual({ width: goods.length, slots: new Int32Array(0), columns: new Uint8Array(0), values: new Uint16Array(0) });
    expect(without10(after)).toEqual(before);
  });

  it("gives a town of mission 1 exactly what a new one is founded with", () => {
    const mission = content.missions.find((entry) => entry.id === "m01_first_furrow") as unknown as MissionDef;
    const width = 40;
    const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
    const sim = createSim(content, map, mission, 3);
    const fresh = sim.serialize();
    const migrated = upgraded({ ...without10(fresh as unknown as Bag), saveVersion: 9 });
    // Fields that later versions added are matched by name when the town is loaded.
    expect(revive(migrated).serialize()).toEqual(fresh);
    expect(revive(migrated).hash()).toBe(sim.hash());
  });

  it("imports, loads and runs 1,000 ticks; the town makes nothing, keeps no book and has no store that is told anything", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(9);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect(sim.view.goodsBook()).toEqual([]);
    const barley = content.goods.findIndex((good) => good.id === "barley");
    for (let slot = 0; slot < sim.view.buildings.slots; slot++) {
      expect(sim.view.buildings.producer(slot)).toBeNull();
      expect(sim.view.buildings.goodPolicy(slot, barley)).toBeNull();
    }
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(Array.from(again.city.bookNow).concat(Array.from(again.city.bookLast)).every((units) => units === 0)).toBe(true);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, second] = [revive(upgraded(await v9Doc())), revive(upgraded(await v9Doc()))];
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const doc = await v9Doc();
    expect(() => v9ToV10.migrate({ ...doc, saveVersion: 10 })).toThrow("not a version 9 document");
    for (const bad of [{ ...doc, city: 5 }, { ...doc, stores: undefined }, { ...doc, idTables: {} }, { ...doc, idTables: undefined }]) {
      const result = saveMigrations.upgrade(bad, 9);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
