// Save version 6 -> 7 on the real version 6 file (fixtures/README.md): a town can be lost, and
// keeps annals; no old save opens as a lost town or in the middle of a count.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAVE_VERSION } from "@rc/sim-core";
import type { SaveDoc, SimEvent } from "@rc/sim-core";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { fileToEnvelope } from "../file";
import { hashBytes } from "../hash";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { content, revive, runOn } from "../test-support";
import { saveMigrations } from "./index";
import { v6ToV7 } from "./v6_to_v7";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v6-scripted-city.rcsave", import.meta.url)));
const NEW_FIELDS = ["townStood", "famineMonths", "thirstMonths", "fewMonths", "annals", "annalNow"];

/** The document exactly as version 6 wrote it. A new copy each time. */
async function v6Doc(): Promise<Record<string, unknown>> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const cityOf = (doc: Record<string, unknown>): Record<string, unknown> => doc["city"] as Record<string, unknown>;

describe("migration from save version 6 to 7", () => {
  it("has the file that was made at version 6, byte for byte, and it does not hold the new fields", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(6);
    expect([file.length, hashBytes(file)]).toEqual([3410, 0x68f26c35]);
    const city = cityOf(await v6Doc());
    for (const name of NEW_FIELDS) expect(city[name], name).toBeUndefined();
    expect(city["debtFails"]).toBe(0);
  });

  it("starts every count at nothing, takes the debt switch away and changes nothing else; the input is left alone", async () => {
    const before = await v6Doc();
    const doc = await v6Doc();
    const after = v6ToV7.migrate(doc);
    expect(doc).toEqual(before);
    expect(Object.fromEntries(NEW_FIELDS.map((name) => [name, cityOf(after)[name]]))).toEqual({
      townStood: 0, famineMonths: 0, thirstMonths: 0, fewMonths: 0, annals: new Int32Array(0), annalNow: new Int32Array(0),
    });
    const { annalFields, ...idTables } = after["idTables"] as Record<string, unknown>;
    expect(annalFields).toEqual([]);
    const city = Object.fromEntries(Object.entries(cityOf(after)).filter(([name]) => !NEW_FIELDS.includes(name)));
    expect({ ...after, city: { ...city, debtFails: 0 }, idTables }).toEqual(before);
  });

  it("imports, loads and runs 1,000 ticks; the annals begin with the month in which it was opened", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(6);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    expect(sim.view.annals()).toEqual([]);
    expect(sim.view.trouble).toMatchObject({ stage: "none", stood: false });
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect(sim.view.annals().map((row) => row.month)).toEqual([10]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("a town that lies empty in an old save is not lost, however long it is left", async () => {
    const doc = must(saveMigrations.upgrade(await v6Doc(), 6)) as unknown as SaveDoc;
    const people = doc.buildings.columns["residents"] as Uint8Array;
    const empty = revive({ ...doc, buildings: { ...doc.buildings, columns: { ...doc.buildings.columns, residents: people.slice().fill(0) } } });
    const told: SimEvent["kind"][] = [];
    for (let i = 0; i < 2 * content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay; i++) for (const event of empty.step().events) told.push(event.kind);
    expect(told.filter((kind) => kind === "townFew" || kind === "townWant" || kind === "townLost")).toEqual([]);
    expect(empty.view.mission.status).toBe("playing");
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, second] = [revive(must(saveMigrations.upgrade(await v6Doc(), 6)) as unknown as SaveDoc), revive(must(saveMigrations.upgrade(await v6Doc(), 6)) as unknown as SaveDoc)];
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const doc = await v6Doc();
    expect(() => v6ToV7.migrate({ ...doc, saveVersion: 7 })).toThrow("not a version 6 document");
    for (const bad of [{ ...doc, city: 5 }, { ...doc, city: undefined }, { ...doc, idTables: undefined }]) {
      const result = saveMigrations.upgrade(bad, 6);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
