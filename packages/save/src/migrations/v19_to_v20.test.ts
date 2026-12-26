// Save version 19 -> 20 on real files (fixtures/README.md): every town gets the sections of the valley (D_valley_share_and_requests) and of
// the trade routes (D_trade_routes) with nothing in them, and goes on exactly as it was.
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
import { v19ToV20 } from "./v19_to_v20";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const FILES = ["v19-scripted-city.rcsave", "v19-mission-2.rcsave", "v19-families-mission-2.rcsave"] as const;

/** The document exactly as the version of the file wrote it. A new copy each time. */
async function docOf(name: string): Promise<Bag> {
  const envelope = must(fileToEnvelope(read(name)));
  expect(envelope.saveVersion).toBe(19);
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}

describe("migration from save version 19 to 20", () => {
  it.each(FILES)("%s: nothing is owed, everything else stays, and the input is left alone", async (name) => {
    const [before, doc] = [await docOf(name), await docOf(name)];
    const after = v19ToV20.migrate(doc);
    expect(doc).toEqual(before);
    const { valley, trade, ...systems } = after["systems"] as Bag;
    expect(trade).toMatchObject({ routes: [], closures: [], policies: [] });
    const { names, numbers, rowNames, rows } = valley as { names: string[]; numbers: Int32Array; rowNames: string[]; rows: unknown[] };
    expect([numbers.length, new Set(names).size, new Set(rowNames).size, rows]).toEqual([names.length, names.length, rowNames.length, []]);
    expect(numbers.every((value) => value === 0)).toBe(true);
    expect({ ...after, systems }).toEqual(before);
  });

  it.each(FILES)("%s: loads, goes on for a year and is saved as this version", async (name) => {
    const content = must(await contentOfFile(read(name), compression));
    const sim = loadSim(content, must(saveMigrations.upgrade(await docOf(name), 19)) as unknown as SaveDoc);
    const { mission } = sim.view;
    expect([mission.share(), mission.request(), mission.word(), mission.trade()]).toEqual([null, null, null, null]);
    const year = content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;
    for (let i = 0; i < year; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(loadSim(content, again).hash()).toBe(sim.hash());
  });

  it("refuses to run twice or on a document without its section", async () => {
    const doc = await docOf(FILES[0]);
    expect(() => v19ToV20.migrate({ ...v19ToV20.migrate(doc), saveVersion: 20 })).toThrow("version 19");
    for (const bad of [{ ...doc, systems: null }, { ...doc, systems: [] }]) expect(() => v19ToV20.migrate(bad)).toThrow("systems");
  });
});
