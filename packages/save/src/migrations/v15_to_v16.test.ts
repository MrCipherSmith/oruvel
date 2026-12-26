// Save version 15 -> 16 on real files (fixtures/README.md): the callers of a town become a list, and nobody is added to it.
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
import { v15ToV16 } from "./v15_to_v16";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const FILES = ["v15-scripted-city.rcsave", "v15-mission-2.rcsave"] as const;

/** The document exactly as the version of the file wrote it. A new copy each time. */
async function docOf(name: string): Promise<Bag> {
  const envelope = must(fileToEnvelope(read(name)));
  expect(envelope.saveVersion).toBe(15);
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const visitors = (doc: Bag): Bag => part(part(doc, "systems"), "visitors");
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 15)) as unknown as SaveDoc;
const rest = (doc: Bag): Bag => {
  const { visitors: gone, ...systems } = part(doc, "systems");
  expect(gone).toBeDefined();
  return { ...doc, systems, saveVersion: 0 };
};

describe("migration from save version 15 to 16", () => {
  it.each(FILES)("%s: the one caravan becomes the first of the list, every number stays, and the input is left alone", async (name) => {
    const [before, doc] = [await docOf(name), await docOf(name)];
    const after = v15ToV16.migrate(doc);
    expect(doc).toEqual(before);
    expect(rest(after)).toEqual(rest(before));
    const { terms, months, buys, wares, wareKinds, numbers } = visitors(before);
    const { purseNext, giftGiven, ...visit } = numbers as Bag;
    expect(visitors(after)).toEqual({ wareKinds, callers: [{ terms, months, buys, wares, purseNext, giftGiven }], numbers: { ...visit, turn: 0, nextPlusOne: 0 } });
  });

  it.each(FILES)("%s: loads, goes on for a year with its one caller, and is saved as this version", async (name) => {
    const content = must(await contentOfFile(read(name), compression));
    const sim = loadSim(content, upgraded(await docOf(name)));
    expect(sim.view.mission.callers()).toHaveLength(1);
    const year = content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;
    let visits = 0;
    for (let i = 0; i < year; i++) for (const event of sim.step().events) if (event.kind === "visitorsArrived") visits++;
    expect(visits).toBeGreaterThan(0);
    expect(sim.debugCheck()).toEqual([]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(loadSim(content, again).hash()).toBe(sim.hash());
  });

  it("a town nobody calls on has an empty list", async () => {
    const doc = await docOf(FILES[0]);
    const none = new Int32Array(0);
    const quiet = { ...visitors(doc), terms: none, months: new Uint8Array(0), buys: none, wares: none };
    const after = v15ToV16.migrate({ ...doc, systems: { ...part(doc, "systems"), visitors: quiet } });
    expect(visitors(after)["callers"]).toEqual([]);
  });

  it("refuses to run twice or on a document without its sections", async () => {
    const doc = await docOf(FILES[0]);
    expect(() => v15ToV16.migrate({ ...v15ToV16.migrate(doc), saveVersion: 16 })).toThrow("version 15");
    for (const bad of [{ ...doc, systems: null }, { ...doc, systems: {} }, { ...doc, systems: { visitors: { numbers: {} } } }]) expect(() => v15ToV16.migrate(bad)).toThrow();
  });
});
