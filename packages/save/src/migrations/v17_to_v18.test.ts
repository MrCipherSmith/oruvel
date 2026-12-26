// Save version 17 -> 18 on real files (fixtures/README.md): every town gets an empty list of Keepers (D_keepers)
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
import { v17ToV18 } from "./v17_to_v18";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const FILES = ["v17-scripted-city.rcsave", "v17-mission-2.rcsave", "v17-guests-mission-2.rcsave"] as const;

/** The document exactly as the version of the file wrote it. A new copy each time. */
async function docOf(name: string): Promise<Bag> {
  const envelope = must(fileToEnvelope(read(name)));
  expect(envelope.saveVersion).toBe(17);
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}

describe("migration from save version 17 to 18", () => {
  it.each(FILES)("%s: nobody has arrived, everything else stays, and the input is left alone", async (name) => {
    const [before, doc] = [await docOf(name), await docOf(name)];
    const { keepers, ...systems } = v17ToV18.migrate(doc)["systems"] as Bag;
    expect(doc).toEqual(before);
    expect(keepers).toEqual({ names: ["bond", "served", "all", "servedLast", "allLast"], rows: [] });
    expect({ ...v17ToV18.migrate(doc), systems }).toEqual(before);
  });

  it.each(FILES)("%s: loads, goes on for a year and is saved as this version", async (name) => {
    const content = must(await contentOfFile(read(name), compression));
    const sim = loadSim(content, must(saveMigrations.upgrade(await docOf(name), 17)) as unknown as SaveDoc);
    expect(sim.view.mission.keepers()).toEqual([]);
    const year = content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;
    for (let i = 0; i < year; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(loadSim(content, again).hash()).toBe(sim.hash());
  });

  it("refuses to run twice or on a document without its section", async () => {
    const doc = await docOf(FILES[0]);
    expect(() => v17ToV18.migrate({ ...v17ToV18.migrate(doc), saveVersion: 18 })).toThrow("version 17");
    for (const bad of [{ ...doc, systems: null }, { ...doc, systems: [] }]) expect(() => v17ToV18.migrate(bad)).toThrow("systems");
  });
});
