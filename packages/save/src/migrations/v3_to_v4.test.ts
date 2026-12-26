// Save version 3 -> 4 on the real version 3 file (fixtures/README.md): the Council's purse.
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
import { v3ToV4 } from "./v3_to_v4";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v3-scripted-city.rcsave", import.meta.url)));
const V4_CITY_FIELDS = ["yearlyAllowance", "lowFunds", "debtFails", "rescueGiftSent"];

/** The document exactly as version 3 wrote it. A new copy each time. */
async function v3Doc(): Promise<Record<string, unknown>> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}

const purse = (doc: Record<string, unknown>): unknown[] => V4_CITY_FIELDS.map((name) => (doc["city"] as Record<string, unknown>)[name]);

describe("migration from save version 3 to 4", () => {
  it("has the file that was made at version 3, byte for byte, and it holds none of the new fields", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(3);
    expect([file.length, hashBytes(file)]).toEqual([3266, 0xf2b87874]);
    const doc = await v3Doc();
    expect(doc["saveVersion"]).toBe(3);
    expect(purse(doc)).toEqual([undefined, undefined, undefined, undefined]);
    expect((doc["idTables"] as SaveDoc["idTables"]).ledgerLines).toEqual(["ledger.construction", "ledger.repairs", "ledger.gifts"]);
  });

  it("adds the four fields and changes nothing else; the input is left alone", async () => {
    const before = await v3Doc();
    const doc = await v3Doc();
    const after = v3ToV4.migrate(doc);
    expect(doc).toEqual(before);
    // A city of another mission that is held to a purse: no allowance, no low line, failure by debt as the core's default, gift not sent.
    expect([before["missionId"], (before["city"] as SaveDoc["city"]).sandbox]).toEqual(["fixture-mission", 0]);
    expect(purse(after)).toEqual([0, 0, 1, 0]);
    const city = Object.fromEntries(Object.entries(after["city"] as Record<string, unknown>).filter(([name]) => !V4_CITY_FIELDS.includes(name)));
    expect({ ...after, city }).toEqual(before);
  });

  it("gives a city of mission 1 that mission's purse, and a city without a purse none", async () => {
    const doc = await v3Doc();
    expect(purse(v3ToV4.migrate({ ...doc, missionId: "m01_first_furrow" }))).toEqual([130, 100, 0, 0]);
    const sandbox = { ...doc, city: { ...(doc["city"] as object), sandbox: 1 } };
    expect(purse(v3ToV4.migrate(sandbox))).toEqual([0, 0, 0, 0]);
    expect(purse(v3ToV4.migrate({ ...sandbox, missionId: "m01_first_furrow" }))).toEqual([0, 0, 0, 0]);
    // The values are those of the mission's file at the time of version 4.
    const first = content.missions.find((mission) => mission.id === "m01_first_furrow");
    expect([first?.yearlyAllowance, first?.lowFunds]).toEqual([130, 100]);
  });

  it("imports, loads and runs 1,000 ticks; the ledger has the new line and the city plays on as before", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(3);
    const { value: sim, migratedFrom } = must(await service.load(imported.slot.slotId, revive));
    expect(migratedFrom).toBe(3);
    expect([sim.view.tick, sim.view.missionId, sim.view.funds]).toEqual([10270, "fixture-mission", 804]);
    expect(sim.view.mission).toMatchObject({ yearlyAllowance: 0, rescueGiftWaiting: content.economy.rescueGift });
    expect(sim.view.city()).toMatchObject({ fundsState: "funds.fine", lowFundsBelow: 0 });
    expect(sim.view.ledger().lines.map((line) => [line.line, line.thisYear])).toEqual([
      ["ledger.construction", 0], ["ledger.repairs", 0], ["ledger.gifts", 0], ["ledger.allowance", 0], ["ledger.steps", 0], ["ledger.questions", 0], ["ledger.tax", 0], ["ledger.wages", 0], ["ledger.orders", 0], ["ledger.trade", 0], ["ledger.share", 0], ["ledger.requests", 0],
    ]);
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("a mission 1 city saved in debt gets the rescue gift in the first tick it plays, and the allowance at the turn of the year", async () => {
    const doc = await v3Doc();
    const inDebt = { ...doc, missionId: "m01_first_furrow", city: { ...(doc["city"] as object), funds: -40 } };
    const sim = revive(must(saveMigrations.upgrade(inDebt, 3)) as unknown as SaveDoc);
    expect([sim.view.funds, sim.view.city().fundsState, sim.view.mission.rescueGiftWaiting]).toEqual([-40, "funds.debt", 1500]);
    // The first step also carries out the two orders that waited in the save, so the purse is read after it.
    const gifts = sim.step().events.filter((event) => event.kind === "councilGift");
    expect(gifts).toEqual([{ kind: "councilGift", reason: "council.gift.rescue", amount: 1500, funds: sim.view.funds }]);
    expect(sim.view.funds).toBeGreaterThan(1400);
    expect(sim.view.mission.rescueGiftWaiting).toBe(0);
    // Tick 10,270 is in the second year (9,600 ticks a year): the third begins at 19,200.
    let allowance = 0;
    while (sim.view.tick <= 19200) for (const event of sim.step().events) if (event.kind === "councilGift") allowance += event.amount;
    expect([allowance, sim.view.mission.yearlyAllowance]).toEqual([130, 130]);
  });

  it("gives the same city every time, and refuses to run twice or on a document without a city", async () => {
    const first = revive(must(saveMigrations.upgrade(await v3Doc(), 3)) as unknown as SaveDoc);
    const second = revive(must(saveMigrations.upgrade(await v3Doc(), 3)) as unknown as SaveDoc);
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const once = must(saveMigrations.upgrade(await v3Doc(), 3));
    expect(once["saveVersion"]).toBe(SAVE_VERSION);
    expect(() => v3ToV4.migrate(once)).toThrow("not a version 3 document");
    const doc = await v3Doc();
    for (const bad of [{ ...doc, city: 5 }, { ...doc, city: undefined }, { ...doc, city: [] }, { ...doc, city: { ...(doc["city"] as object), sandbox: 2 } }]) {
      const result = saveMigrations.upgrade(bad, 3);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
