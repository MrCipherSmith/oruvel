// Save version 2 -> 3 on a real version 2 file (fixtures/README.md) and on both shapes of
// version 2: the older one, written before the city had people and goods, and the later one.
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
import { scriptedCity } from "../fixtures/city";
import { content, revive, runOn } from "../test-support";
import { saveMigrations } from "./index";
import { v2ToV3 } from "./v2_to_v3";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v2-scripted-city.rcsave", import.meta.url)));

/** The document exactly as version 2 wrote it (the older shape). A new copy each time. */
async function v2Doc(): Promise<Record<string, unknown>> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}

const V3_CITY_FIELDS = [
  "floodPresetPlusOne", "startTick", "startFunds", "councilPaysWages", "missionLimits", "missionStatus", "wonTickPlusOne", "goalsMet",
  "devCommandsUsed", "ledgerThisYear", "ledgerLastYear", "allowedBuildings", "allowedRoads", "goals",
];
/** What later versions added to the city: a document of version 2 or 3 holds none of it. */
const LATER_CITY_FIELDS = ["yearlyAllowance", "lowFunds", "rescueGiftSent", "councilGrainDue", "debtLimit", "debtSelective", "debtKinds", "rescueGift", "councilSteps", "councilStepsPaid", "fireFreeDays", "townStood", "famineMonths", "thirstMonths", "fewMonths", "annals", "annalNow"];
const V3_BUILDING_COLUMNS = ["fireRisk", "burnDays", "ruin"];

function without(bag: Record<string, unknown>, names: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(bag).filter(([name]) => !names.includes(name)));
}

/** A document of the later shape of version 2: what today's build writes, less everything version 3 added. */
function laterV2Doc(): Record<string, unknown> {
  const full = scriptedCity(content, false).serialize();
  return {
    ...full,
    saveVersion: 2,
    idTables: without(full.idTables as unknown as Record<string, unknown>, ["ledgerLines", "goalKinds"]),
    buildings: { ...full.buildings, columns: without(full.buildings.columns, V3_BUILDING_COLUMNS) },
    city: without(full.city as unknown as Record<string, unknown>, [...V3_CITY_FIELDS, ...LATER_CITY_FIELDS]),
  };
}

function expectV3Defaults(after: SaveDoc): void {
  const city = after.city;
  expect([city.floodPresetPlusOne, city.startTick, city.startFunds, city.councilPaysWages, city.missionLimits]).toEqual([0, 0, 0, 1, 0]);
  expect([city.missionStatus, city.wonTickPlusOne, city.goalsMet, city.devCommandsUsed]).toEqual([0, 0, 0, 0]);
  expect([city.ledgerThisYear, city.ledgerLastYear, city.goals]).toEqual([new Int32Array(0), new Int32Array(0), new Int32Array(0)]);
  expect(city.allowedBuildings).toEqual(new Uint8Array(after.idTables.buildings.length));
  expect(city.allowedRoads).toEqual(new Uint8Array(after.idTables.roads.length));
  expect([after.idTables.ledgerLines, after.idTables.goalKinds]).toEqual([[], []]);
  for (const name of V3_BUILDING_COLUMNS) expect(after.buildings.columns[name]).toEqual(new Uint8Array(after.buildings.slots));
}

describe("migration from save version 2 to 3", () => {
  it("has the file that was made at version 2, byte for byte: a document of the older shape", async () => {
    expect([file.length, hashBytes(file)]).toEqual([2016, 0xa36f1327]);
    expect(must(fileToEnvelope(file)).saveVersion).toBe(2);
    const doc = await v2Doc();
    expect(doc["saveVersion"]).toBe(2);
    expect(doc["stores"]).toBeUndefined();
    expect(Object.keys((doc["buildings"] as SaveDoc["buildings"]).columns).sort()).toEqual(["alive", "gen", "kind", "state", "timer", "walkerPlusOne", "x", "y"]);
  });

  it("imports, loads and runs 1,000 ticks without an invariant error", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(2);
    const { value: sim, migratedFrom } = must(await service.load(imported.slot.slotId, revive));
    expect(migratedFrom).toBe(2);
    expect([sim.view.tick, sim.view.seed, sim.view.mapId, sim.view.missionId]).toEqual([10270, 411, "fixture-valley", "fixture-mission"]);
    // Such a city has no purse to be held to, no goals, no limits and no developer mark.
    expect(sim.view.city()).toMatchObject({ sandbox: true, funds: 0, population: 0 });
    expect(sim.view.start).toMatchObject({ startTick: 0, startFunds: 0, sandbox: true, councilPaysWages: true });
    expect([sim.view.goals(), sim.view.mission.status, sim.view.mission.limited, sim.view.devCommandsUsed]).toEqual([[], "playing", false, false]);
    expect(sim.view.mission.allowsBuilding("granary")).toBe(true);
    expect(sim.view.ledger().thisYearTotal).toBe(0);
    expect(sim.view.canUndo()).toBe("reject.undo.nothing");
    // The two orders that were waiting in the save are carried out by the first step.
    const count = sim.view.buildings.count;
    expect(sim.step().rejected).toEqual([]);
    expect(sim.view.buildings.count).toBe(count + 1);
    for (let i = 1; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    // What it is now is an ordinary save of this version.
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(Object.keys(again.stores).sort()).toEqual(["policy", "routes", "serviceUntil", "stock", "traces"]);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("completes the older shape: footprints from the kinds of that time, zeroed columns, no goods, no purse", async () => {
    const before = await v2Doc();
    const doc = await v2Doc();
    const after = v2ToV3.migrate(doc) as unknown as SaveDoc;
    expect(doc).toEqual(before); // the input is left alone
    const { alive, kind, w, h } = after.buildings.columns as Record<string, Uint8Array | Uint16Array>;
    const footprints: Record<string, [number, number]> = { well: [1, 1], watch_post: [1, 1], house_lot: [2, 2], granary: [2, 3] };
    let seen = 0;
    for (let i = 0; i < after.buildings.slots; i++) {
      if (alive?.[i] !== 1) {
        expect([w?.[i], h?.[i]]).toEqual([0, 0]);
        continue;
      }
      expect([w?.[i], h?.[i]]).toEqual(footprints[after.idTables.buildings[kind?.[i] as number] as string]);
      seen++;
    }
    expect(seen).toBeGreaterThan(5);
    for (const name of ["builtDay", "staff", "residents", "tier", "cropPlusOne", "work"]) expect(after.buildings.columns[name]?.every((value) => value === 0)).toBe(true);
    for (const name of ["targetPlusOne", "goodPlusOne", "amount", "routePos", "waiting"]) expect(after.walkers.columns[name]?.length).toBe(after.walkers.slots);
    expect([after.idTables.goods, after.idTables.services, after.idTables.resources]).toEqual([[], [], []]);
    expect(after.city).toMatchObject({ lowWaterLevel: 0, sandbox: 1, funds: 0, maxTierPlusOne: 0, entryPlusOne: 0, exitPlusOne: 0, migrantsDue: 0, undoKind: 0, undoRefund: 0, undoUsed: 0 });
    expect([after.city.undoPieces, after.city.freshRoads]).toEqual([new Int32Array(0), new Int32Array(0)]);
    expect(after.stores.stock).toEqual({ width: 0, slots: new Int32Array(0), columns: new Uint8Array(0), values: new Uint16Array(0) });
    expect(after.stores.routes).toEqual({ keys: new Int32Array(0), sizes: new Int32Array(0), bytes: new Uint8Array(0) });
    expectV3Defaults(after);
    // Everything version 2 held is still there, unchanged.
    const olderCity = before["city"] as Record<string, unknown>;
    for (const [name, value] of Object.entries(olderCity)) expect((after.city as unknown as Record<string, unknown>)[name], name).toEqual(value);
    expect(after.grid).toEqual(before["grid"]);
    expect(after.pendingCommands).toEqual(before["pendingCommands"]);
  });

  it("carries every field of the later shape over and adds only what version 3 added", () => {
    const before = laterV2Doc();
    const doc = laterV2Doc();
    const after = v2ToV3.migrate(doc) as unknown as SaveDoc;
    expect(doc).toEqual(before);
    expectV3Defaults(after);
    expect({
      ...after,
      idTables: without(after.idTables as unknown as Record<string, unknown>, ["ledgerLines", "goalKinds"]),
      buildings: { ...after.buildings, columns: without(after.buildings.columns, V3_BUILDING_COLUMNS) },
      city: without(after.city as unknown as Record<string, unknown>, V3_CITY_FIELDS),
    }).toEqual(before);
    // It is a city with people's homes, goods and walkers on their routes; it loads and plays on.
    const sim = revive(must(saveMigrations.upgrade(laterV2Doc(), 2)) as unknown as SaveDoc);
    expect(sim.view.tick).toBe(10270);
    // 804 rings were left of the 1,500, and the scripted city of today has had one yearly allowance of 130 and 60 for two deeds.
    expect(sim.view.city()).toMatchObject({ sandbox: false, funds: 994 });
    expect(sim.view.walkers.count).toBeGreaterThan(0);
    expect(before["stores"]).toEqual(after.stores);
    expect(sim.debugCheck()).toEqual([]);
    for (let i = 0; i < 1000; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    expect(revive(sim.serialize()).hash()).toBe(sim.hash());
  });

  it("gives the same city every time", async () => {
    const first = revive(must(saveMigrations.upgrade(await v2Doc(), 2)) as unknown as SaveDoc);
    const second = revive(must(saveMigrations.upgrade(await v2Doc(), 2)) as unknown as SaveDoc);
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
  });

  it("refuses to run twice, a document with missing parts, and a building of a kind no version 2 save could hold", async () => {
    const once = must(saveMigrations.upgrade(await v2Doc(), 2));
    expect(once["saveVersion"]).toBe(SAVE_VERSION);
    const twice = saveMigrations.upgrade(once, 2);
    expect(twice.ok ? "ok" : twice.reason).toBe("save.corrupt.migrationFailed");
    expect(() => v2ToV3.migrate(once)).toThrow("not a version 2 document");
    const doc = await v2Doc();
    const idTables = doc["idTables"] as SaveDoc["idTables"];
    const buildings = doc["buildings"] as SaveDoc["buildings"];
    const broken = [
      { ...doc, city: 5 }, { ...doc, idTables: [] }, { ...doc, buildings: undefined }, { ...doc, walkers: { slots: 3 } },
      { ...doc, buildings: { ...buildings, columns: { ...buildings.columns, alive: 1e9 } } },
      { ...doc, idTables: { ...idTables, buildings: idTables.buildings.map((id) => (id === "granary" ? "constructor" : id)) } },
      { ...doc, idTables: { ...idTables, roads: 7 } },
    ];
    for (const bad of broken) {
      const result = saveMigrations.upgrade(bad, 2);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
    // A claimed slot count allocates nothing: new columns are as long as the column that is really there.
    const lying = must(saveMigrations.upgrade({ ...doc, buildings: { ...buildings, slots: 2 ** 30 } }, 2)) as unknown as SaveDoc;
    expect(lying.buildings.columns["fireRisk"]?.length).toBe(buildings.columns["alive"]?.length);
    expect(() => revive(lying)).toThrow("load.badShape");
  });
});
