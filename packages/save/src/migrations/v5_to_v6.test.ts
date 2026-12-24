// Save version 5 -> 6 on the real version 5 file (fixtures/README.md): the terms of the purse
// and the steps the Council pays for.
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
import { v5ToV6 } from "./v5_to_v6";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v5-scripted-city.rcsave", import.meta.url)));
const NEW_FIELDS = ["debtLimit", "debtSelective", "debtKinds", "rescueGift", "councilSteps", "councilStepsPaid", "fireFreeDays"];

/** The document exactly as version 5 wrote it. A new copy each time. */
async function v5Doc(): Promise<Record<string, unknown>> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const cityOf = (doc: Record<string, unknown>): Record<string, unknown> => doc["city"] as Record<string, unknown>;

describe("migration from save version 5 to 6", () => {
  it("has the file that was made at version 5, byte for byte, and it does not hold the new fields", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(5);
    expect([file.length, hashBytes(file)]).toEqual([3280, 0x705d14d4]);
    const doc = await v5Doc();
    for (const name of NEW_FIELDS) expect(cityOf(doc)[name], name).toBeUndefined();
  });

  it("adds the terms the town was founded on and no steps, and changes nothing else; the input is left alone", async () => {
    const before = await v5Doc();
    const doc = await v5Doc();
    const after = v5ToV6.migrate(doc);
    expect(doc).toEqual(before);
    const kinds = ((before["idTables"] as Record<string, unknown>)["buildings"] as unknown[]).length;
    expect(Object.fromEntries(NEW_FIELDS.map((name) => [name, cityOf(after)[name]]))).toEqual({
      debtLimit: -2000, debtSelective: 0, debtKinds: new Uint8Array(kinds).fill(1), rescueGift: 1500, councilSteps: new Int32Array(0), councilStepsPaid: 0, fireFreeDays: 0,
    });
    const { stepKinds, ...idTables } = after["idTables"] as Record<string, unknown>;
    expect(stepKinds).toEqual([]);
    const city = Object.fromEntries(Object.entries(cityOf(after)).filter(([name]) => !NEW_FIELDS.includes(name)));
    expect({ ...after, city, idTables }).toEqual(before);
  });

  it("does not put a town of mission 1 under today's terms: its start funds already held what the steps bring", async () => {
    const doc = v5ToV6.migrate({ ...(await v5Doc()), missionId: "m01_first_furrow" });
    expect(cityOf(doc)).toMatchObject({ debtLimit: -2000, rescueGift: 1500, councilStepsPaid: 0 });
    expect((cityOf(doc)["councilSteps"] as Int32Array).length).toBe(0);
    expect(content.missions.find((mission) => mission.id === "m01_first_furrow")?.councilSteps.length).toBeGreaterThan(0);
  });

  it("imports, loads and runs 1,000 ticks; a town deep in debt goes on building as before", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(5);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    expect(sim.view.city().debtLimit).toBe(-2000);
    expect(sim.view.mission).toMatchObject({ yearlyAllowance: 130, rescueGiftWaiting: 1500, debtSelective: false });
    expect(sim.view.mission.councilSteps()).toEqual([]);
    for (let i = 0; i < 1000; i++) {
      expect(sim.step().events.some((event) => event.kind === "councilStepPaid")).toBe(false);
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());

    const doc = must(saveMigrations.upgrade(await v5Doc(), 5)) as unknown as SaveDoc;
    const deep = revive({ ...doc, city: { ...doc.city, funds: -1800, rescueGiftSent: 1 } });
    expect([deep.view.spendable("house_lot"), deep.view.spendable(null)]).toEqual([200, 200]);
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, second] = [revive(must(saveMigrations.upgrade(await v5Doc(), 5)) as unknown as SaveDoc), revive(must(saveMigrations.upgrade(await v5Doc(), 5)) as unknown as SaveDoc)];
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const once = must(saveMigrations.upgrade(await v5Doc(), 5));
    expect(once["saveVersion"]).toBe(SAVE_VERSION);
    expect(() => v5ToV6.migrate(once)).toThrow("not a version 5 document");
    const doc = await v5Doc();
    expect(() => v5ToV6.migrate({ ...doc, saveVersion: 6 })).toThrow("not a version 5 document");
    for (const bad of [{ ...doc, city: 5 }, { ...doc, city: undefined }, { ...doc, idTables: {} }, { ...doc, idTables: undefined }]) {
      const result = saveMigrations.upgrade(bad, 5);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
