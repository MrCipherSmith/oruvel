// Save version 10 -> 11 on the real version 10 file (fixtures/README.md): the crown, the order and
// the families who come together. An old town gets none of it, and nothing else of the save changes.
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
import { v10ToV11 } from "./v10_to_v11";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v10-scripted-city.rcsave", import.meta.url)));

/** The document exactly as version 10 wrote it. A new copy each time. */
async function v10Doc(): Promise<Bag> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 10)) as unknown as SaveDoc;

const NUMBERS = [
  "orderNext", "orderStage", "orderAsked", "orderTaken", "orderSent", "orderValue", "orderLastDay",
  "waveFamilies", "waveAtResidents", "waveLeadMonths", "waveStage", "waveDay",
];
const ARRAYS = ["knotsOn", "knotsTied", "knotMonths", "orderTerms", "orderGoods"];

/** A version 11 document with everything version 11 added taken out again. */
function without11(doc: Bag): Bag {
  const { strands, knots, ...idTables } = part(doc, "idTables");
  const city = { ...part(doc, "city") };
  for (const name of [...NUMBERS, ...ARRAYS]) {
    expect(city[name], name).toBeDefined();
    delete city[name];
  }
  expect([strands, knots]).toEqual([[], []]);
  return { ...doc, idTables, city };
}

describe("migration from save version 10 to 11", () => {
  it("has the file that was made at version 10, byte for byte, and it does not hold the new fields", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(10);
    expect([file.length, hashBytes(file)]).toEqual([4165, 0x39cb4576]);
    const doc = await v10Doc();
    for (const name of [...NUMBERS, ...ARRAYS]) expect(part(doc, "city")[name]).toBeUndefined();
    expect([part(doc, "idTables")["strands"], part(doc, "idTables")["knots"]]).toEqual([undefined, undefined]);
  });

  it("gives an old town no knots, no order and no families, and changes nothing else; the input is left alone", async () => {
    const before = await v10Doc();
    const doc = await v10Doc();
    const after = v10ToV11.migrate(doc);
    expect(doc).toEqual(before);
    const city = part(after, "city");
    for (const name of NUMBERS) expect(city[name], name).toBe(0);
    expect([city["knotsOn"], city["knotsTied"], city["knotMonths"], city["orderTerms"]]).toEqual([new Uint8Array(0), new Uint8Array(0), new Int32Array(0), new Int32Array(0)]);
    expect(city["orderGoods"]).toEqual(new Uint8Array((part(before, "idTables")["goods"] as string[]).length));
    expect(without11(after)).toEqual(before);
  });

  it("gives a town of mission 1 exactly what a new one is founded with", () => {
    const mission = content.missions.find((entry) => entry.id === "m01_first_furrow") as unknown as MissionDef;
    const width = 40;
    const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
    const sim = createSim(content, map, mission, 3);
    const fresh = sim.serialize();
    const migrated = upgraded({ ...without11(fresh as unknown as Bag), saveVersion: 10 });
    // Numbers of the Keepers that came after save version 18 are not in it: a save names those it has, and the others read as 0.
    const keepers = { ...fresh.systems.keepers, names: migrated.systems.keepers.names };
    // The section of the works is named the same way, and an old save gets it empty (version 20; its own test).
    const { works } = migrated.systems;
    // The same with the numbers of the first child, which came after save version 19.
    const families = { ...fresh.systems.families, names: migrated.systems.families.names, numbers: fresh.systems.families.numbers.slice(0, migrated.systems.families.names.length) };
    expect(migrated).toEqual({ ...fresh, systems: { ...fresh.systems, keepers, families, works } });
    expect(revive(migrated).hash()).toBe(sim.hash());
  });

  it("imports, loads and runs 1,000 ticks; the town has no crown, no order and no families on the way", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(10);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect([sim.view.mission.strands(), sim.view.mission.order(), sim.view.mission.wave()]).toEqual([[], null, null]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect([again.city.orderNext, again.city.orderStage, again.city.waveStage]).toEqual([0, 0, 0]);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, second] = [revive(upgraded(await v10Doc())), revive(upgraded(await v10Doc()))];
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const doc = await v10Doc();
    expect(() => v10ToV11.migrate({ ...doc, saveVersion: 11 })).toThrow("not a version 10 document");
    for (const bad of [{ ...doc, city: 5 }, { ...doc, idTables: {} }, { ...doc, idTables: undefined }]) {
      const result = saveMigrations.upgrade(bad, 10);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
