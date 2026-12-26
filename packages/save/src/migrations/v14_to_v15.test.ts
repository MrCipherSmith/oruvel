// Save version 14 -> 15 on real files (fixtures/README.md): the caravan of the player's own first town.
// A town of mission 2 in progress gets the terms a new one has; every other keeps its own.
import { readFileSync } from "node:fs";
import type { MapDoc, MissionDef } from "@rc/content";
import { SAVE_VERSION, createSim, loadSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { describe, expect, it } from "vitest";
import { detectCompression } from "../compression";
import { decodeDoc } from "../doc-codec";
import { contentOfFile } from "../fixtures/check";
import { fileToEnvelope } from "../file";
import type { SaveResult } from "../result";
import { revive } from "../test-support";
import { saveMigrations } from "./index";
import { v14ToV15 } from "./v14_to_v15";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

type Bag = Record<string, unknown>;
const compression = detectCompression();
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const first = read("v14-scripted-city.rcsave");
const second = read("v14-mission-2.rcsave");
const own = must(await contentOfFile(second, compression));

/** The document exactly as the version of the file wrote it. A new copy each time. */
async function docOf(from: Uint8Array): Promise<Bag> {
  const envelope = must(fileToEnvelope(from));
  const raw = must(await (compression as NonNullable<typeof compression>).decompress(new Uint8Array(envelope.payload), envelope.payloadLength));
  return must(decodeDoc(raw)).doc;
}
const part = (doc: Bag, name: string): Bag => doc[name] as Bag;
const visitors = (doc: Bag): Bag => part(part(doc, "systems"), "visitors");
const walkers = (doc: Bag): string[] => part(doc, "idTables")["walkers"] as string[];
const upgraded = (doc: Bag): SaveDoc => must(saveMigrations.upgrade(doc, 14)) as unknown as SaveDoc;
/** The document without the section that changed, and without the walkers' names. */
const rest = (doc: Bag): Bag => {
  const { visitors: gone, ...systems } = part(doc, "systems");
  expect(gone).toBeDefined();
  return { ...doc, systems, saveVersion: 0, idTables: { ...part(doc, "idTables"), walkers: [] } };
};

describe("migration from save version 14 to 15", () => {
  it("has files that were made at version 14, one of each mission, and the one of mission 2 knows no caravan", async () => {
    expect([must(fileToEnvelope(first)).saveVersion, must(fileToEnvelope(second)).saveVersion]).toEqual([14, 14]);
    expect((visitors(await docOf(second))["terms"] as Int32Array).length).toBe(0);
    expect((visitors(await docOf(first))["wares"] as Int32Array).length).toBe(10);
  });

  it("widens the wares of any other caravan and changes nothing else; the input is left alone", async () => {
    const before = await docOf(first);
    const doc = await docOf(first);
    const after = v14ToV15.migrate(doc);
    expect(doc).toEqual(before);
    expect(rest(after)).toEqual(rest(before));
    expect(walkers(after)).toEqual(walkers(before));
    const { wares, wareKinds, numbers, ...section } = visitors(after);
    const { wares: old, wareKinds: oldKinds, numbers: oldNumbers, ...oldSection } = visitors(before);
    expect(section).toEqual(oldSection);
    const rows = Array.from(old as Int32Array);
    expect(Array.from(wares as Int32Array)).toEqual([...rows.slice(0, 5), 0, 0, 0, ...rows.slice(5), 0, 0, 0]);
    expect(wareKinds).toEqual([...(oldKinds as string[]), "good"]);
    expect(numbers).toEqual({ ...(oldNumbers as Bag), loadLeft: 0, giftGiven: 0 });
  });

  it("gives a running town of mission 2 exactly what a new one was founded with when version 15 came, and nothing else; what the caravan buys since is a command", async () => {
    const before = await docOf(second);
    const after = upgraded(await docOf(second)) as unknown as Bag;
    // The guests from far lands came to the document with version 17, the Keepers with version 18, the families with version 19 and the works with version 20, and the valley and the trade routes with version 21 (their own tests).
    const { guests, keepers, families, works, valley, trade, ...systems } = part(after, "systems");
    expect([guests, keepers, families, works, valley, trade]).not.toContain(undefined);
    expect(rest({ ...after, systems })).toEqual(rest(before));
    expect(walkers(after)).toEqual([...walkers(before), "naveth_carter", "ilmeshta", "dorruvan", "berrolum"]);
    const width = 40;
    const map: MapDoc = { id: "migrated", width, height: 20, terrainIds: ["land", "floodplain", "river"], layers: { terrain: new Uint8Array(width * 20), height: new Uint8Array(width * 20).fill(4) } };
    const mission = own.missions[0];
    if (mission?.visitors == null) throw new Error("nobody calls on mission 2");
    const founded = (visitors: object, moreVisitors: object = []): Bag => createSim(own, map, { ...mission, visitors, moreVisitors } as unknown as MissionDef, 3).serialize() as unknown as Bag;
    const then = founded({ ...mission.visitors, buys: [], purseFirst: 0, purseStep: 0, purseMost: 0, stayDays: 48 });
    // The drover came to data set 2 later and without a version of its own: a save that does not name him is read as it is (D_imrel_in_mission_2).
    expect([...walkers(after), "drover"]).toEqual(walkers(then));
    expect(visitors(after)).toEqual(visitors(then));
    // D_naveth_buys_wares: no version of its own, so the page asks for it once.
    const town = loadSim(own, after as unknown as SaveDoc);
    town.enqueue({ kind: "letVisitorsBuy" });
    expect(town.applyCommands().rejected).toEqual([]);
    expect(visitors(town.serialize() as unknown as Bag)["callers"]).toEqual(visitors(founded(mission.visitors, mission.moreVisitors))["callers"]);
  });

  it("gives none to a town of mission 2 that is not held to a purse, or whose goods have no barley", async () => {
    const doc = await docOf(second);
    for (const odd of [{ ...doc, city: { ...part(doc, "city"), sandbox: 1 } }, { ...doc, idTables: { ...part(doc, "idTables"), goods: ["wheat"] } }]) {
      const after = v14ToV15.migrate(odd);
      expect(visitors(after)["terms"]).toEqual(new Int32Array(0));
      expect(walkers(after)).toEqual(walkers(doc));
    }
  });

  it("does not name the carter twice", async () => {
    const doc = await docOf(second);
    const named = [...walkers(doc), "naveth_carter"];
    const after = v14ToV15.migrate({ ...doc, idTables: { ...part(doc, "idTables"), walkers: named } });
    expect(walkers(after)).toEqual(named);
    expect((visitors(after)["terms"] as Int32Array)[7]).toBe(named.length - 1);
  });

  it("the old town of mission 2 is called on in the next month of a visit, with the gift, and is saved as this version", async () => {
    const sim = loadSim(own, upgraded(await docOf(second)));
    const gifts: number[] = [];
    const year = own.calendar.months.length * own.calendar.daysPerMonth * own.calendar.ticksPerDay;
    for (let i = 0; i < year; i++) for (const event of sim.step().events) if (event.kind === "visitorsArrived") gifts.push(event.gift);
    expect(gifts).toEqual([20, 0]);
    expect(sim.debugCheck()).toEqual([]);
    const again = sim.serialize();
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(loadSim(own, again).hash()).toBe(sim.hash());
  });

  it("gives the same city every time, and refuses to run twice or on a document without its sections", async () => {
    expect(revive(upgraded(await docOf(first))).hash()).toBe(revive(upgraded(await docOf(first))).hash());
    const doc = await docOf(second);
    expect(() => v14ToV15.migrate({ ...doc, saveVersion: 15 })).toThrow("not a version 14 document");
    for (const bad of [{ ...doc, systems: null }, { ...doc, city: 5 }, { ...doc, idTables: { ...part(doc, "idTables"), walkers: 4 } }, { ...doc, systems: { ...part(doc, "systems"), visitors: { ...visitors(doc), numbers: null } } }]) {
      const result = saveMigrations.upgrade(bad, 14);
      expect(result.ok ? "ok" : result.reason).toBe("save.corrupt.migrationFailed");
    }
  });
});
