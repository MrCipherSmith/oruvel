// Save version 7 -> 8 on the real version 7 file (fixtures/README.md): the Council's questions.
// A town of mission 1 in progress is asked from its next turn of the year on, any other city
// never; nothing else of an old save changes.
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
import { v7ToV8 } from "./v7_to_v8";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const compression = detectCompression();
const file = new Uint8Array(readFileSync(new URL("../../fixtures/v7-scripted-city.rcsave", import.meta.url)));
const NEW_FIELDS = [
  "councilQuestions", "questionsAsked", "questionFromYear", "questionAskDays", "questionAnswerDays", "questionYear", "questionStage", "questionRowPlusOne", "questionTarget",
  "questionSinceDay", "questionAnswerBy", "questionLastDay", "questionBroken", "questionsMet", "questionsMissed", "questionsDeclined",
];
const YEAR = content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;

/** The document exactly as version 7 wrote it. A new copy each time. */
async function v7Doc(): Promise<Record<string, unknown>> {
  const envelope = must(fileToEnvelope(file));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const cityOf = (doc: Record<string, unknown>): Record<string, unknown> => doc["city"] as Record<string, unknown>;
const upgraded = (doc: Record<string, unknown>): SaveDoc => must(saveMigrations.upgrade(doc, 7)) as unknown as SaveDoc;

describe("migration from save version 7 to 8", () => {
  it("has the file that was made at version 7, byte for byte, and it does not hold the new fields", async () => {
    expect(must(fileToEnvelope(file)).saveVersion).toBe(7);
    expect([file.length, hashBytes(file)]).toEqual([3702, 0x3af37dcb]);
    const city = cityOf(await v7Doc());
    for (const name of NEW_FIELDS) expect(city[name], name).toBeUndefined();
  });

  it("gives a city that is not mission 1 no questions, and changes nothing else; the input is left alone", async () => {
    const before = await v7Doc();
    const doc = await v7Doc();
    const after = v7ToV8.migrate(doc);
    expect(doc).toEqual(before);
    for (const name of NEW_FIELDS) expect(cityOf(after)[name], name).toEqual(name === "councilQuestions" || name === "questionsAsked" ? new Int32Array(0) : 0);
    const { questionKinds, ...idTables } = after["idTables"] as Record<string, unknown>;
    expect(questionKinds).toEqual(["stock", "fed", "watered", "growth", "calm"]);
    const city = Object.fromEntries(Object.entries(cityOf(after)).filter(([name]) => !NEW_FIELDS.includes(name)));
    expect({ ...after, city, idTables }).toEqual(before);
  });

  it("gives a town of mission 1 the questions the mission had at version 8, and none is open", async () => {
    const doc = await v7Doc();
    const sim = revive(upgraded({ ...doc, missionId: "m01_first_furrow" }));
    expect(sim.view.mission.questions).toEqual({ any: true, fromYear: 2, met: 0, missed: 0, declined: 0 });
    expect(sim.view.mission.question()).toBeNull();
    const saved = sim.serialize().city;
    const barley = content.goods.findIndex((good) => good.id === "barley");
    // Kind, subject, last month, rings: the rest is the mission's file of that day.
    expect(Array.from({ length: 5 }, (_, row) => Array.from(saved.councilQuestions.slice(row * 13, row * 13 + 4)))).toEqual([
      [0, barley + 1, 9, 120], [1, 0, 5, 120], [3, 0, 9, 80], [2, 0, 6, 50], [4, 0, 9, 80],
    ]);
    // The save was made on day 17 of year 2, inside the days of asking: this small town is too small for a question, and says nothing.
    for (let i = 0; i < YEAR; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    expect(revive(sim.serialize()).hash()).toBe(sim.hash());
    // A town that is not held to a purse gets none.
    const free = upgraded({ ...doc, missionId: "m01_first_furrow", city: { ...cityOf(doc), sandbox: 1 } });
    expect(free.city.councilQuestions.length).toBe(0);
  });

  it("a migrated town is asked exactly like a town of the same state that had its questions from the start", () => {
    const mission = content.missions.find((entry) => entry.id === "m01_first_furrow") as unknown as MissionDef;
    const width = 40;
    const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
    const fresh = createSim(content, map, mission, 3).serialize();
    const { questionKinds, ...idTables } = fresh.idTables as Record<string, unknown>;
    expect(questionKinds).toBeDefined();
    const old = { ...fresh, saveVersion: 7, idTables, city: Object.fromEntries(Object.entries(fresh.city).filter(([name]) => !NEW_FIELDS.includes(name))) };
    const migrated = upgraded(old as unknown as Record<string, unknown>);
    expect(migrated.city.questionFromYear).toBe(fresh.city.questionFromYear);
    expect(migrated.city.councilQuestions.length).toBe(fresh.city.councilQuestions.length);
  });

  it("imports, loads and runs 1,000 ticks", async () => {
    const service = createSaveService({ storage: createMemoryStorage(), compression });
    const imported = must(await service.importSave(file, { validate: revive }));
    expect(imported.migratedFrom).toBe(7);
    const { value: sim } = must(await service.load(imported.slot.slotId, revive));
    for (let i = 0; i < 1000; i++) {
      sim.step();
      if (i % 50 === 0) expect(sim.debugCheck()).toEqual([]);
    }
    expect(sim.view.mission.question()).toBeNull();
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(revive(again).hash()).toBe(sim.hash());
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    const [first, second] = [revive(upgraded(await v7Doc())), revive(upgraded(await v7Doc()))];
    expect(first.hash()).toBe(second.hash());
    expect(runOn(first, 300)).toEqual(runOn(second, 300));
    const doc = await v7Doc();
    expect(() => v7ToV8.migrate({ ...doc, saveVersion: 8 })).toThrow("not a version 7 document");
    for (const bad of [{ ...doc, city: 5 }, { ...doc, city: undefined }, { ...doc, idTables: undefined }, { ...doc, idTables: { goods: 3 } }]) {
      const result = saveMigrations.upgrade(bad, 7);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
