// Save version 11 -> 12 on real version 11 files (fixtures/README.md): the heading a player gives a
// building. In an old town nobody has chosen one, and nothing else of the save changes.
import { readFileSync } from "node:fs";
import type { MapDoc, MissionDef } from "@rc/content";
import { SAVE_VERSION, createSim, loadSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { fileToEnvelope } from "../file";
import { hashBytes } from "../hash";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { contentOfFile } from "../fixtures/check";
import { content, revive, runOn } from "../test-support";
import { saveMigrations } from "./index";
import { v11ToV12 } from "./v11_to_v12";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const file = read("v11-scripted-city.rcsave");
const second = read("v11-mission-2.rcsave");

/** The document exactly as version 11 wrote it. A new copy each time. */
async function v11Doc(from = file): Promise<Bag> {
  const envelope = must(fileToEnvelope(from));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const columns = (doc: Bag): Bag => part(part(doc, "buildings"), "columns");
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 11)) as unknown as SaveDoc;

/** The document without what version 12 added. */
function without12(doc: Bag): Bag {
  const { turnPlusOne, ...rest } = columns(doc);
  expect(turnPlusOne).toBeInstanceOf(Uint8Array);
  return { ...doc, buildings: { ...part(doc, "buildings"), columns: rest } };
}

describe("migration from save version 11 to 12", () => {
  it("has the files that were made at version 11, byte for byte, and they do not hold the new column", async () => {
    expect([must(fileToEnvelope(file)).saveVersion, must(fileToEnvelope(second)).saveVersion]).toEqual([11, 11]);
    expect([file.length, hashBytes(file), second.length, hashBytes(second)]).toEqual([4316, 0xf6e96ddd, 10950, 0xc02f39e4]);
    for (const from of [file, second]) expect(columns(await v11Doc(from))["turnPlusOne"]).toBeUndefined();
  });

  it("gives no building of an old town a heading, and changes nothing else; the input is left alone", async () => {
    for (const from of [file, second]) {
      const before = await v11Doc(from);
      const doc = await v11Doc(from);
      const after = v11ToV12.migrate(doc);
      expect(doc).toEqual(before);
      expect(columns(after)["turnPlusOne"]).toEqual(new Uint8Array(part(before, "buildings")["slots"] as number));
      expect(without12(after)).toEqual(before);
    }
  });

  it("gives a town of mission 1 exactly what a new one is founded with", () => {
    const mission = content.missions.find((entry) => entry.id === "m01_first_furrow") as unknown as MissionDef;
    const width = 40;
    const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
    const sim = createSim(content, map, mission, 3);
    const fresh = sim.serialize();
    const migrated = upgraded({ ...without12(fresh as unknown as Bag), saveVersion: 11 });
    // Numbers of the Keepers that came after save version 18 are not in it: a save names those it has, and the others read as 0.
    const keepers = { ...fresh.systems.keepers, names: migrated.systems.keepers.names };
    // The section of the works is named the same way, and an old save gets it empty (version 20; its own test).
    const { works } = migrated.systems;
    // The same with the numbers of the first child, which came after save version 19.
    const families = { ...fresh.systems.families, names: migrated.systems.families.names, numbers: fresh.systems.families.numbers.slice(0, migrated.systems.families.names.length) };
    expect(migrated).toEqual({ ...fresh, systems: { ...fresh.systems, keepers, families, works } });
    expect(revive(migrated).hash()).toBe(sim.hash());
  });

  it("imports, loads and runs 1,000 ticks; every building goes on looking at its road, and can be turned", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(11);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    const b = sim.view.buildings;
    expect(Array.from(b.turnPlusOne).every((turn) => turn === 0)).toBe(true);
    sim.enqueue({ kind: "turnBuilding", x: 7, y: 7, turn: 2 });
    expect(sim.step().rejected).toEqual([]);
    expect(Array.from(b.turnPlusOne).filter((turn) => turn !== 0)).toEqual([3]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("loads the town of mission 2, whose stores are longer than wide", async () => {
    const own = must(await contentOfFile(second, compression));
    const sim = loadSim(own, upgraded(await v11Doc(second)));
    for (let i = 0; i < 300; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, other] = [revive(upgraded(await v11Doc())), revive(upgraded(await v11Doc()))];
    expect(first.hash()).toBe(other.hash());
    expect(runOn(first, 300)).toEqual(runOn(other, 300));
    const doc = await v11Doc();
    expect(() => v11ToV12.migrate({ ...doc, saveVersion: 12 })).toThrow("not a version 11 document");
    for (const bad of [{ ...doc, buildings: 5 }, { ...doc, buildings: { slots: 3 } }, { ...doc, buildings: { ...part(doc, "buildings"), slots: "3" } }]) {
      const result = saveMigrations.upgrade(bad, 11);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
