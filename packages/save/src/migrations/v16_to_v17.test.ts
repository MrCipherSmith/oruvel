// Save version 16 -> 17 on real files (fixtures/README.md): who waits becomes a list, and a town of mission 2 is found
// by the guests from far lands (D_far_guests) as a new one would be; any other town gets an empty section.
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
import { v16ToV17 } from "./v16_to_v17";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const [CITY, VISITED, SECOND] = ["v16-scripted-city.rcsave", "v16-naveth-visited.rcsave", "v16-mission-2.rcsave"] as const;

/** The document exactly as the version of the file wrote it. A new copy each time. */
async function docOf(name: string): Promise<Bag> {
  const envelope = must(fileToEnvelope(read(name)));
  expect(envelope.saveVersion).toBe(16);
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const visitors = (doc: Bag): Bag => part(part(doc, "systems"), "visitors");
const guests = (doc: Bag): Bag => part(part(doc, "systems"), "guests");
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 16)) as unknown as SaveDoc;
/** Everything the step has no business with. */
const rest = (doc: Bag): Bag => {
  const { visitors: gone, guests: added, ...systems } = part(doc, "systems");
  const { walkers, ...idTables } = part(doc, "idTables");
  expect([gone, walkers].includes(undefined)).toBe(false);
  void added;
  return { ...doc, systems, idTables, saveVersion: 0 };
};

describe("migration from save version 16 to 17", () => {
  it.each([CITY, VISITED, SECOND])("%s: everything else stays, and the input is left alone", async (name) => {
    const [before, doc] = [await docOf(name), await docOf(name)];
    const after = v16ToV17.migrate(doc);
    expect(doc).toEqual(before);
    expect(rest(after)).toEqual(rest(before));
    const { nextPlusOne, ...numbers } = part(visitors(before), "numbers");
    const old = visitors(before)["callers"] as unknown[];
    expect(visitors(after)["numbers"]).toEqual(numbers);
    expect(Array.from(visitors(after)["waiting"] as Int32Array)).toEqual(nextPlusOne === 0 ? [] : [(nextPlusOne as number) - 1]);
    expect((visitors(after)["callers"] as unknown[]).slice(0, old.length)).toEqual(old);
  });

  it.each([CITY, VISITED])("%s: a town of mission 1 is found by nobody, and keeps its table of walkers", async (name) => {
    const [before, after] = [await docOf(name), v16ToV17.migrate(await docOf(name))];
    expect(guests(after)).toMatchObject({ peoples: [], trees: [], numbers: { year: 0 } });
    expect(guests(after)["calendar"]).toHaveLength(0);
    expect(part(after, "idTables")["walkers"]).toEqual(part(before, "idTables")["walkers"]);
  });

  it("a town of mission 2 gets the terms a new one is founded with", async () => {
    const { missions, walkers } = must(await contentOfFile(read(SECOND), compression));
    const terms = missions[0]?.guests;
    if (terms == null) throw new Error("mission 2 names no guests");
    const after = v16ToV17.migrate(await docOf(SECOND));
    const table = part(after, "idTables")["walkers"] as string[];
    const callers = (visitors(after)["callers"] as { terms: Int32Array }[]).slice(-3);
    expect(callers.map((caller) => table[caller.terms.at(-1) ?? -1])).toEqual(terms.peoples.map((people) => walkers.kinds[people.walker]?.id));
    expect(Array.from(guests(after)["calendar"] as Int32Array)).toEqual([terms.month, terms.firstFrom, terms.firstTo, terms.gapFrom, terms.gapTo]);
    for (const caller of callers) expect(Array.from(caller.terms.slice(0, 5))).toEqual([terms.firstFrom, terms.month, terms.waitDays, terms.stayDays, terms.residents]);
    const codes = guests(after)["gifts"] as string[];
    const goods = part(after, "idTables")["goods"] as string[];
    const told = (guests(after)["peoples"] as { choices: Int32Array }[]).map(({ choices }) => [0, 6].map((at) => {
      const [gift, amount, days, reach, good, units] = Array.from(choices.slice(at, at + 6)) as [number, number, number, number, number, number];
      return { kind: codes[gift], amount, days, reach, good: good === 0 ? -1 : goods[good - 1] === "barley" ? terms.peoples[1]?.choices[0]?.good : -2, units };
    }));
    expect(told).toEqual(terms.peoples.map((people) => people.choices));
  });

  it.each([CITY, VISITED, SECOND])("%s: loads, goes on for a year and is saved as this version", async (name) => {
    const content = must(await contentOfFile(read(name), compression));
    const sim = loadSim(content, upgraded(await docOf(name)));
    const year = content.calendar.months.length * content.calendar.daysPerMonth * content.calendar.ticksPerDay;
    for (let i = 0; i < year; i++) sim.step();
    expect(sim.debugCheck()).toEqual([]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(loadSim(content, again).hash()).toBe(sim.hash());
  });

  it("who waited outside goes on waiting, and refuses to run twice or on a document without its sections", async () => {
    const doc = await docOf(VISITED);
    const waited = { ...doc, systems: { ...part(doc, "systems"), visitors: { ...visitors(doc), numbers: { ...part(visitors(doc), "numbers"), nextPlusOne: 2 } } } };
    expect(Array.from(visitors(v16ToV17.migrate(waited))["waiting"] as Int32Array)).toEqual([1]);
    expect(() => v16ToV17.migrate({ ...v16ToV17.migrate(doc), saveVersion: 17 })).toThrow("version 16");
    for (const bad of [{ ...doc, systems: null }, { ...doc, systems: {} }, { ...doc, systems: { visitors: { numbers: {} } } }]) expect(() => v16ToV17.migrate(bad)).toThrow();
  });
});
