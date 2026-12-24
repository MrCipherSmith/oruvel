// Save version 4 -> 5 on the real version 4 file (fixtures/README.md): the Council's grain.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAVE_VERSION } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { fileToEnvelope } from "../file";
import { hashBytes } from "../hash";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { content, revive, runOn } from "../test-support";
import { saveMigrations } from "./index";
import { v4ToV5 } from "./v4_to_v5";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v4-scripted-city.rcsave", import.meta.url)));

/** The document exactly as version 4 wrote it. A new copy each time. */
async function v4Doc(): Promise<Record<string, unknown>> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}

const due = (doc: Record<string, unknown>): unknown => (doc["city"] as Record<string, unknown>)["councilGrainDue"];

describe("migration from save version 4 to 5", () => {
  it("has the file that was made at version 4, byte for byte, and it does not hold the new field", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(4);
    expect([file.length, hashBytes(file)]).toEqual([3274, 0xd1972bcc]);
    const doc = await v4Doc();
    expect(doc["saveVersion"]).toBe(4);
    expect(due(doc)).toBeUndefined();
  });

  it("adds the one field with 0 and changes nothing else; the input is left alone", async () => {
    const before = await v4Doc();
    const doc = await v4Doc();
    const after = v4ToV5.migrate(doc);
    expect(doc).toEqual(before);
    expect(due(after)).toBe(0);
    const city = Object.fromEntries(Object.entries(after["city"] as Record<string, unknown>).filter(([name]) => name !== "councilGrainDue"));
    expect({ ...after, city }).toEqual(before);
  });

  it("owes no grain to any old town: not to one of mission 1, not to a sandbox city", async () => {
    const doc = await v4Doc();
    expect(due(v4ToV5.migrate({ ...doc, missionId: "m01_first_furrow" }))).toBe(0);
    expect(due(v4ToV5.migrate({ ...doc, city: { ...(doc["city"] as object), sandbox: 1 } }))).toBe(0);
    // The mission's file promises grain today; an old save is not given it after the fact.
    expect(content.missions.find((mission) => mission.id === "m01_first_furrow")?.councilGrain).toBeGreaterThan(0);
  });

  it("imports, loads and runs 1,000 ticks: no grain arrives although a granary with a road stands, and the city plays on", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(4);
    const { value: sim, migratedFrom } = must(await service.load(imported.slot.slotId, revive));
    expect(migratedFrom).toBe(4);
    expect([sim.view.tick, sim.view.missionId, sim.view.funds]).toEqual([10270, "fixture-mission", 934]);
    expect(sim.view.mission).toMatchObject({ councilGrainWaiting: 0, yearlyAllowance: 130, rescueGiftWaiting: content.economy.rescueGift });
    let grain = 0;
    for (let i = 0; i < 1000; i++) {
      for (const event of sim.step().events) if (event.kind === "councilGrain") grain++;
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect(grain).toBe(0);
    const again = sim.serialize();
    expect([again.saveVersion, again.city.councilGrainDue]).toEqual([SAVE_VERSION, 0]);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("gives the same city every time, and refuses to run twice or on a document without a city", async () => {
    const first = revive(must(saveMigrations.upgrade(await v4Doc(), 4)) as unknown as SaveDoc);
    const second = revive(must(saveMigrations.upgrade(await v4Doc(), 4)) as unknown as SaveDoc);
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const once = must(saveMigrations.upgrade(await v4Doc(), 4));
    expect(once["saveVersion"]).toBe(SAVE_VERSION);
    expect(() => v4ToV5.migrate(once)).toThrow("not a version 4 document");
    const doc = await v4Doc();
    for (const bad of [{ ...doc, city: 5 }, { ...doc, city: undefined }, { ...doc, city: [] }]) {
      const result = saveMigrations.upgrade(bad, 4);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
