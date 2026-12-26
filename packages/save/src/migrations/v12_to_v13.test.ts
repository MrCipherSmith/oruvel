// Save version 12 -> 13 on real version 12 files (fixtures/README.md): wear, sickness and the months
// counted for health and discontent start at nothing, and a town of mission 2 may build the
// mender's yard. Nothing else of the save changes.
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
import { v12ToV13 } from "./v12_to_v13";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const file = read("v12-scripted-city.rcsave");
const second = read("v12-mission-2.rcsave");

/** The document exactly as version 12 wrote it. A new copy each time. */
async function v12Doc(from = file): Promise<Bag> {
  const envelope = must(fileToEnvelope(from));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const columns = (doc: Bag): Bag => part(part(doc, "buildings"), "columns");
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 12)) as unknown as SaveDoc;
const flag = (doc: Bag, list: string, kind: string): unknown =>
  (part(doc, "city")[list] as Uint8Array)[(part(doc, "idTables")["buildings"] as string[]).indexOf(kind)];

/** The document without what version 13 added. */
function without13(doc: Bag): Bag {
  const { wear, sickDays, ...rest } = columns(doc);
  const { lowHealthMonths, discontentMonths, ...city } = part(doc, "city");
  expect([wear instanceof Uint8Array, sickDays instanceof Uint8Array, typeof lowHealthMonths, typeof discontentMonths]).toEqual([true, true, "number", "number"]);
  return { ...doc, city, buildings: { ...part(doc, "buildings"), columns: rest } };
}

describe("migration from save version 12 to 13", () => {
  it("has the files that were made at version 12, byte for byte, and they do not hold the new fields", async () => {
    expect([must(fileToEnvelope(file)).saveVersion, must(fileToEnvelope(second)).saveVersion]).toEqual([12, 12]);
    expect([file.length, hashBytes(file), second.length, hashBytes(second)]).toEqual([4333, 0x916f8f46, 10969, 0x56cd1644]);
    for (const from of [file, second]) {
      const doc = await v12Doc(from);
      expect([columns(doc)["wear"], columns(doc)["sickDays"], part(doc, "city")["lowHealthMonths"], part(doc, "city")["discontentMonths"]]).toEqual([undefined, undefined, undefined, undefined]);
    }
  });

  it("starts an old town whole and well, and changes nothing else; the input is left alone", async () => {
    const before = await v12Doc();
    const doc = await v12Doc();
    const after = v12ToV13.migrate(doc);
    expect(doc).toEqual(before);
    const none = new Uint8Array(part(before, "buildings")["slots"] as number);
    expect([columns(after)["wear"], columns(after)["sickDays"]]).toEqual([none, none]);
    expect(part(after, "city")).toMatchObject({ lowHealthMonths: 0, discontentMonths: 0 });
    // The town of mission 1 has no healer's hut on its list, and gets no yard.
    expect(without13(after)).toEqual(before);
  });

  it("lets a town of mission 2 build the mender's yard, on credit as well, and changes no other line of the lists", async () => {
    const before = await v12Doc(second);
    const after = v12ToV13.migrate(await v12Doc(second));
    for (const list of ["allowedBuildings", "debtKinds"]) {
      expect([list, flag(before, list, "mender_yard"), flag(before, list, "healer_hut"), flag(after, list, "mender_yard")]).toEqual([list, 0, 1, 1]);
      const back = (part(after, "city")[list] as Uint8Array).slice();
      back[(part(after, "idTables")["buildings"] as string[]).indexOf("mender_yard")] = 0;
      expect(back).toEqual(part(before, "city")[list]);
    }
  });

  it("gives a town of mission 1 exactly what a new one is founded with", () => {
    const mission = content.missions.find((entry) => entry.id === "m01_first_furrow") as unknown as MissionDef;
    const width = 40;
    const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
    const sim = createSim(content, map, mission, 3);
    const fresh = sim.serialize();
    const migrated = upgraded({ ...without13(fresh as unknown as Bag), saveVersion: 12 });
    // Numbers of the Keepers that came after save version 18 are not in it: a save names those it has, and the others read as 0.
    const keepers = { ...fresh.systems.keepers, names: migrated.systems.keepers.names };
    // The section of the works is named the same way, and an old save gets it empty (version 20; its own test).
    const { works } = migrated.systems;
    // The same with the numbers of the first child, which came after save version 19.
    const families = { ...fresh.systems.families, names: migrated.systems.families.names, numbers: fresh.systems.families.numbers.slice(0, migrated.systems.families.names.length) };
    expect(migrated).toEqual({ ...fresh, systems: { ...fresh.systems, keepers, families, works } });
    expect(revive(migrated).hash()).toBe(sim.hash());
  });

  it("imports, loads and runs 1,000 ticks; nothing wears in mission 1's data", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(12);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect(Array.from(sim.view.buildings.wear).every((wear) => wear === 0)).toBe(true);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("a town of mission 2 begins to wear from the first month after the load", async () => {
    const own = must(await contentOfFile(second, compression));
    const sim = loadSim(own, upgraded(await v12Doc(second)));
    expect(Array.from(sim.view.buildings.wear).every((wear) => wear === 0)).toBe(true);
    for (let i = 0; i < 960; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    expect(sim.view.care()).toMatchObject({ wearOn: true, health: { on: true } });
    const worn = Array.from(sim.view.buildings.wear);
    expect(Math.max(...worn)).toBeGreaterThan(0);
    expect(Math.max(...worn)).toBeLessThan(10);
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, other] = [revive(upgraded(await v12Doc())), revive(upgraded(await v12Doc()))];
    expect(first.hash()).toBe(other.hash());
    expect(runOn(first, 300)).toEqual(runOn(other, 300));
    const doc = await v12Doc();
    expect(() => v12ToV13.migrate({ ...doc, saveVersion: 13 })).toThrow("not a version 12 document");
    for (const bad of [
      { ...doc, buildings: 5 }, { ...doc, buildings: { slots: 3 } }, { ...doc, buildings: { ...part(doc, "buildings"), slots: "3" } }, { ...doc, city: null },
      { ...doc, idTables: {} }, { ...doc, city: { ...part(doc, "city"), debtKinds: "none" } },
    ]) {
      const result = saveMigrations.upgrade(bad, 12);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
