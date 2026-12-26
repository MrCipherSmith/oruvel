// Save version 18 -> 19 on real files (fixtures/README.md): every town gets the section of families and ages (D_families_and_ages), off and empty,
// and goes on exactly as it was.
import { readFileSync } from "node:fs";
import { SAVE_VERSION, loadSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { contentOfFile } from "../fixtures/check";
import { fileToEnvelope } from "../file";
import type { SaveResult } from "../result";
import { saveMigrations } from "./index";
import { v18ToV19 } from "./v18_to_v19";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const FILES = ["v18-scripted-city.rcsave", "v18-mission-2.rcsave"] as const;

/** The document exactly as the version of the file wrote it. A new copy each time. */
async function docOf(name: string): Promise<Bag> {
  const envelope = must(fileToEnvelope(read(name)));
  expect(envelope.saveVersion).toBe(18);
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}

describe("migration from save version 18 to 19", () => {
  it.each(FILES)("%s: the rule is off, everything else stays, and the input is left alone", async (name) => {
    const [before, doc] = [await docOf(name), await docOf(name)];
    const { families, ...systems } = v18ToV19.migrate(doc)["systems"] as Bag;
    expect(doc).toEqual(before);
    const { names, numbers, ages, seekers, chance } = families as { names: string[]; numbers: Int32Array; ages: Bag; seekers: Bag; chance: Uint32Array };
    expect([names.slice(0, 3), names.length, new Set(names).size]).toEqual([["on", "sinceYear", "newcomers"], numbers.length, numbers.length]);
    expect([...numbers, ...chance].every((value) => value === 0)).toBe(true);
    expect([ages, seekers].map((cells) => [cells["width"], (cells["slots"] as Int32Array).length])).toEqual([[48, 0], [1, 0]]);
    expect({ ...v18ToV19.migrate(doc), systems }).toEqual(before);
  });

  it.each(FILES)("%s: loads, goes on for a year and is saved as this version", async (name) => {
    const content = must(await contentOfFile(read(name), compression));
    const sim = loadSim(content, must(saveMigrations.upgrade(await docOf(name), 18)) as unknown as SaveDoc);
    // A town of mission 1 has no such rule; one of mission 2 may be offered it one day.
    expect(sim.view.families()?.stage ?? "none").toBe(name.includes("mission-2") ? "later" : "none");
    const year = content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;
    for (let i = 0; i < year; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(loadSim(content, again).hash()).toBe(sim.hash());
  });

  it("refuses to run twice or on a document without its section", async () => {
    const doc = await docOf(FILES[0]);
    expect(() => v18ToV19.migrate({ ...v18ToV19.migrate(doc), saveVersion: 19 })).toThrow("version 18");
    for (const bad of [{ ...doc, systems: null }, { ...doc, systems: [] }]) expect(() => v18ToV19.migrate(bad)).toThrow("systems");
  });
});
