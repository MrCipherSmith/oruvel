// Save version 12 -> 13 on real files (fixtures/README.md): the visiting caravan and the donkey of a
// granary. A town of mission 1 gets the terms a new one has, every other town none.
import { readFileSync } from "node:fs";
import type { MapDoc, MissionDef } from "@rc/content";
import { SAVE_VERSION, createSim, loadSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { fileToEnvelope } from "../file";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { contentOfFile } from "../fixtures/check";
import { content, revive, runOn } from "../test-support";
import { saveMigrations } from "./index";
import { v12ToV13 } from "./v12_to_v13";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const file = read("v12-scripted-city.rcsave");
const second = read("v11-mission-2.rcsave");
const FIRST = "m01_first_furrow";

/** The document exactly as the version of the file wrote it. A new copy each time. */
async function docOf(from: Uint8Array): Promise<Bag> {
  const envelope = must(fileToEnvelope(from));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 12)) as unknown as SaveDoc;
const visitors = (doc: Bag): Bag => part(part(doc, "systems"), "visitors");

/** The document without what version 13 added. */
function without13(doc: Bag, droverNew: boolean): Bag {
  const { packAnimal, ...columns } = part(part(doc, "buildings"), "columns");
  const { visitors: section, ...systems } = part(doc, "systems");
  expect(packAnimal).toBeInstanceOf(Uint8Array);
  expect(section).toBeDefined();
  const walkers = part(doc, "idTables")["walkers"] as string[];
  return {
    ...doc, buildings: { ...part(doc, "buildings"), columns }, systems,
    idTables: { ...part(doc, "idTables"), walkers: droverNew ? walkers.slice(0, -1) : walkers },
  };
}

/** A town of mission 1 on a small map, as version 12 would have saved it, and as it is founded now. */
function firstMission(): { readonly old: Bag; readonly fresh: SaveDoc } {
  const mission = content.missions.find((entry) => entry.id === FIRST) as unknown as MissionDef;
  const width = 40;
  const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
  const fresh = createSim(content, map, mission, 3).serialize();
  return { old: { ...without13(fresh as unknown as Bag, true), saveVersion: 12 }, fresh };
}

describe("migration from save version 12 to 13", () => {
  it("has the file that was made at version 12, and it knows nothing of a caravan", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(12);
    const doc = await docOf(file);
    expect([part(part(doc, "buildings"), "columns")["packAnimal"], part(doc, "systems")["visitors"]]).toEqual([undefined, undefined]);
  });

  it("gives a town of another mission no caravan and no donkey, and changes nothing else; the input is left alone", async () => {
    const before = await docOf(file);
    const doc = await docOf(file);
    const after = v12ToV13.migrate(doc);
    expect(doc).toEqual(before);
    expect(part(part(after, "buildings"), "columns")["packAnimal"]).toEqual(new Uint8Array(part(before, "buildings")["slots"] as number));
    expect([visitors(after)["terms"], visitors(after)["buys"], visitors(after)["wares"]]).toEqual([new Int32Array(0), new Int32Array(0), new Int32Array(0)]);
    expect(without13(after, false)).toEqual(before);
  });

  it("gives a town of mission 1 exactly what a new one is founded with", () => {
    const { old, fresh } = firstMission();
    const migrated = upgraded(old);
    expect(migrated).toEqual(fresh);
    expect(revive(migrated).hash()).toBe(revive(fresh).hash());
    expect(Array.from(visitors(migrated as unknown as Bag)["terms"] as Int32Array).slice(0, 7)).toEqual([2, 8, 24, 48, 50, 50, 300]);
  });

  it("gives none to a town of mission 1 that is not held to a purse, or whose goods have no barley", () => {
    const { old } = firstMission();
    const sandbox = v12ToV13.migrate({ ...old, city: { ...part(old, "city"), sandbox: 1 } });
    const barren = v12ToV13.migrate({ ...old, idTables: { ...part(old, "idTables"), goods: ["wheat"] } });
    for (const doc of [sandbox, barren]) {
      expect(visitors(doc)["terms"]).toEqual(new Int32Array(0));
      expect(part(doc, "idTables")["walkers"]).toEqual(part(old, "idTables")["walkers"]);
    }
  });

  it("does not name the drover twice", () => {
    const { old } = firstMission();
    const named = [...(part(old, "idTables")["walkers"] as string[]), "drover"];
    const after = v12ToV13.migrate({ ...old, idTables: { ...part(old, "idTables"), walkers: named } });
    expect(part(after, "idTables")["walkers"]).toEqual(named);
    expect((visitors(after)["terms"] as Int32Array)[7]).toBe(named.length - 1);
  });

  it("imports, loads and runs 1,000 ticks, and is saved as this version", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(12);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect(sim.view.mission.visitors()).toBeNull();
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("loads the town of mission 2, where nobody comes to trade", async () => {
    const own = must(await contentOfFile(second, compression));
    const sim = loadSim(own, must(saveMigrations.upgrade(await docOf(second), 11)) as unknown as SaveDoc);
    for (let i = 0; i < 300; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    expect(sim.view.mission.visitors()).toBeNull();
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, other] = [revive(upgraded(await docOf(file))), revive(upgraded(await docOf(file)))];
    expect(first.hash()).toBe(other.hash());
    expect(runOn(first, 300)).toEqual(runOn(other, 300));
    const doc = await docOf(file);
    expect(() => v12ToV13.migrate({ ...doc, saveVersion: 13 })).toThrow("not a version 12 document");
    for (const bad of [{ ...doc, buildings: 5 }, { ...doc, buildings: { ...part(doc, "buildings"), slots: "3" } }, { ...doc, systems: null }, { ...doc, idTables: { ...part(doc, "idTables"), walkers: 4 } }]) {
      const result = saveMigrations.upgrade(bad, 12);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
