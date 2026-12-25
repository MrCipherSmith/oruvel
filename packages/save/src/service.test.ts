// Slots: the 3-slot autosave rotation, and what happens to saves that turn out damaged.
// They are reported with typed results and kept; the game never deletes or overwrites one
// on its own, and never replaces the only good save (SAV-M7, SAV-X2, SAV-M10, SAV-M11).
import { describe, expect, it } from "vitest";
import { loadContentFor } from "@rc/content";
import { SAVE_VERSION, createSim, loadSim } from "@rc/sim-core";
import type { Sim } from "@rc/sim-core";
import { detectCompression } from "./compression";
import { sealEnvelope } from "./envelope";
import type { SaveEnvelope } from "./envelope";
import type { SaveResult } from "./result";
import { AUTOSAVE_RING_SIZE, chooseRingSlot, ringSlots } from "./rotation";
import type { RingSpec } from "./rotation";
import { createSaveService } from "./service";
import type { SaveService } from "./service";
import { emptyIndex, indexAfterMark, indexAfterWrite, readStoredIndex, rebuildIndex } from "./storage";
import type { SaveIndex, SaveStorage } from "./storage";
import { createMemoryStorage } from "./storage-memory";
import type { MemorySaveStorage } from "./storage-memory";
import { revive, smallCity, stamp } from "./test-support";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

const compression = detectCompression();
const ring: RingSpec = { prefix: "city-1/auto/", size: AUTOSAVE_RING_SIZE };

/**
 * Turns over sixteen bytes in the middle of the stored payload of a slot, as a failing disk
 * would. One changed bit is not enough: in a compressed run of equal bytes it can change
 * how far back a copy reaches and nothing in what comes out, and such a save is not damaged.
 */
function damage(storage: MemorySaveStorage, slotId: string): void {
  const record = storage.records.get(slotId) as SaveEnvelope;
  const bytes = new Uint8Array(record.payload.slice(0));
  const middle = bytes.length >> 1;
  for (let at = middle; at < middle + 16 && at < bytes.length; at++) bytes[at] = (bytes[at] as number) ^ 0xff;
  storage.records.set(slotId, { ...record, payload: bytes.buffer });
}

interface Fixture {
  readonly storage: MemorySaveStorage;
  readonly service: SaveService;
  readonly sim: Sim;
  /** Advances the city 40 ticks, autosaves, and returns the slot id written and the state hash saved. */
  autosave(): Promise<{ slotId: string; replaced: string | null; damagedKept: readonly string[]; hash: number }>;
}

function fixture(quotaBytes?: number): Fixture {
  const storage = createMemoryStorage(quotaBytes === undefined ? {} : { quotaBytes });
  const service = createSaveService({ storage, compression });
  const sim = smallCity(0);
  let time = 1000;
  return {
    storage, service, sim,
    async autosave() {
      for (let i = 0; i < 40; i++) sim.step();
      time += 300000;
      const report = must(await service.autosave(ring, sim.serialize(), stamp(time)));
      return { slotId: report.slot.slotId, replaced: report.replaced, damagedKept: report.damagedKept, hash: sim.hash() };
    },
  };
}

describe("autosave rotation", () => {
  it("fills three slots, then always writes over the oldest", async () => {
    const f = fixture();
    const written: string[] = [];
    const replaced: (string | null)[] = [];
    for (let i = 0; i < 8; i++) {
      const report = await f.autosave();
      written.push(report.slotId.slice(ring.prefix.length));
      replaced.push(report.replaced === null ? null : report.replaced.slice(ring.prefix.length));
    }
    expect(written).toEqual(["0", "1", "2", "0", "1", "2", "0", "1"]);
    expect(replaced).toEqual([null, null, null, "0", "1", "2", "0", "1"]);
    expect(f.storage.records.size).toBe(3);
    const index = must(await f.service.list());
    expect(ringSlots(index, ring).map((slot) => slot.header?.tick)).toEqual([320, 280, 240]); // newest first
  });

  it("an autosave that is told to keep a save writes over the oldest of the others", async () => {
    const f = fixture();
    const first = await f.autosave();
    await f.autosave();
    await f.autosave();
    const written: string[] = [];
    for (let i = 0; i < 4; i++) {
      for (let step = 0; step < 40; step++) f.sim.step();
      const report = must(await f.service.autosave(ring, f.sim.serialize(), stamp(5_000_000 + i), { keep: [first.slotId] }));
      written.push(report.slot.slotId.slice(ring.prefix.length));
    }
    expect(written).toEqual(["1", "2", "1", "2"]);
    expect(must(await f.service.load(first.slotId, revive)).value.hash()).toBe(first.hash);
    expect(f.storage.records.size).toBe(3);
  });

  it("each slot loads back to the state that was saved into it", async () => {
    const f = fixture();
    const hashes = new Map<string, number>();
    for (let i = 0; i < 5; i++) {
      const report = await f.autosave();
      hashes.set(report.slotId, report.hash);
    }
    expect(hashes.size).toBe(3);
    for (const [slotId, hash] of hashes) {
      expect(must(await f.service.load(slotId, revive)).value.hash()).toBe(hash);
    }
    const newest = must(await f.service.loadNewest(ring, revive));
    expect(newest.loaded?.value.hash()).toBe(f.sim.hash());
    expect(newest.damaged).toEqual([]);
  });

  it("keeps a damaged save, reports it, and offers the next older one", async () => {
    const f = fixture();
    const first = await f.autosave();
    const second = await f.autosave();
    const third = await f.autosave();
    damage(f.storage, third.slotId);
    const before = f.storage.records.get(third.slotId);

    const direct = await f.service.load(third.slotId, revive);
    expect(direct.ok).toBe(false);
    expect(direct.ok ? "" : direct.kind).toBe("corrupt");

    const newest = must(await f.service.loadNewest(ring, revive));
    expect(newest.loaded?.slotId).toBe(second.slotId);
    expect(newest.loaded?.value.hash()).toBe(second.hash);
    expect(newest.damaged.map((d) => d.slotId)).toEqual([third.slotId]);

    // Still there, byte for byte, marked damaged, and exportable for diagnosis.
    expect(f.storage.records.get(third.slotId)).toBe(before);
    const index = must(await f.service.list());
    expect(index.slots.map((slot) => [slot.slotId, slot.status])).toEqual([
      [first.slotId, "verified"], [second.slotId, "verified"], [third.slotId, "damaged"],
    ]);
    expect(index.lastGoodSlotId).toBe(second.slotId);
    const exported = must(await f.service.exportSave(third.slotId));
    expect(exported.status).toBe("damaged");
    expect(exported.fileBytes.byteLength).toBeGreaterThan(0);
  });

  it("never writes over a damaged save and never over the only good one", async () => {
    const f = fixture();
    const first = await f.autosave();
    const second = await f.autosave();
    const third = await f.autosave();
    // The two newest saves turn out damaged: the oldest is now the only good save.
    damage(f.storage, second.slotId);
    damage(f.storage, third.slotId);
    expect(must(await f.service.loadNewest(ring, revive)).loaded?.slotId).toBe(first.slotId);
    const damagedRecords = [f.storage.records.get(second.slotId), f.storage.records.get(third.slotId)];
    const onlyGood = f.storage.records.get(first.slotId);

    // The next autosaves go to new positions: the ring holds three good saves plus the damaged ones it keeps.
    const fourth = await f.autosave();
    expect(fourth.replaced).toBeNull();
    expect(fourth.slotId).toBe(`${ring.prefix}3`);
    expect(fourth.damagedKept).toEqual([second.slotId, third.slotId]);
    expect(f.storage.records.get(first.slotId)).toBe(onlyGood);
    const fifth = await f.autosave();
    expect(fifth.slotId).toBe(`${ring.prefix}4`);
    expect(fifth.replaced).toBeNull();
    // Only now, with three good saves in the ring, is the oldest good one replaced.
    const sixth = await f.autosave();
    expect(sixth.replaced).toBe(first.slotId);
    expect(sixth.damagedKept).toEqual([second.slotId, third.slotId]);
    for (let i = 0; i < 6; i++) await f.autosave();

    expect(f.storage.records.get(second.slotId)).toBe(damagedRecords[0]);
    expect(f.storage.records.get(third.slotId)).toBe(damagedRecords[1]);
    expect(f.storage.records.size).toBe(5);
    const index = must(await f.service.list());
    expect(index.slots.filter((slot) => slot.status === "damaged").map((slot) => slot.slotId)).toEqual([second.slotId, third.slotId]);
    expect(must(await f.service.loadNewest(ring, revive)).loaded?.value.hash()).toBe(f.sim.hash());
  });

  it("takes another position when another tab filled the unused one first", async () => {
    const inner = createMemoryStorage();
    let raced = false;
    const storage: SaveStorage = {
      ...inner,
      async readIndex() {
        const index = await inner.readIndex();
        if (!raced) {
          raced = true;
          const other = must(await sealEnvelope(smallCity(5, 3).serialize(), stamp(1), { compression }));
          must(await inner.writeSave(`${ring.prefix}0`, other, "create"));
        }
        return index;
      },
    };
    const service = createSaveService({ storage, compression });
    const sim = smallCity(20);
    const theirs = inner.records.get(`${ring.prefix}0`);
    const report = must(await service.autosave(ring, sim.serialize(), stamp(2)));
    expect(report.slot.slotId).toBe(`${ring.prefix}1`);
    expect(inner.records.get(`${ring.prefix}0`)).not.toBeUndefined();
    expect(theirs).toBeUndefined(); // it was written during the autosave, not before
    expect(must(await service.load(`${ring.prefix}1`, revive)).value.hash()).toBe(sim.hash());
    expect(must(await service.load(`${ring.prefix}0`, revive)).value.hash()).not.toBe(sim.hash());
  });

  it("reports when no save of the ring loads, without removing anything", async () => {
    const f = fixture();
    const ids = [(await f.autosave()).slotId, (await f.autosave()).slotId, (await f.autosave()).slotId];
    for (const id of ids) damage(f.storage, id);
    const result = must(await f.service.loadNewest(ring, revive));
    expect(result.loaded).toBeNull();
    expect(result.damaged.map((d) => d.slotId).sort()).toEqual([...ids].sort());
    expect(result.damaged.every((d) => d.failure?.kind === "corrupt")).toBe(true);
    expect(f.storage.records.size).toBe(3);
    // Asked again, the same answer comes from the index without the saves being tried again.
    const again = must(await f.service.loadNewest(ring, revive));
    expect(again.damaged.map((d) => d.failure)).toEqual([null, null, null]);
    // The player removes one; only then is it gone.
    must(await f.service.remove(ids[0] as string));
    expect(f.storage.records.size).toBe(2);
    expect(reason(await f.service.remove(ids[0] as string))).toBe("save.blocked.slotMissing");
  });

  it("a write that fails leaves the slot it was replacing exactly as it was", async () => {
    const probe = fixture();
    const size = (await probe.autosave()) && probe.storage.usedBytes();
    const f = fixture(size * 3 + (size >> 1)); // room for three saves and not for a fourth beside them
    const first = await f.autosave();
    await f.autosave();
    await f.autosave();
    const untouched = f.storage.records.get(first.slotId);
    const indexBefore = must(await f.service.list());
    // A fourth save of the same size replaces the oldest and fits; a much larger one does not.
    const bigger = smallCity(40, 99).serialize();
    const padded = { ...bigger, grid: { ...bigger.grid } };
    const noise = new Uint8Array(size * 4);
    for (let i = 0; i < noise.length; i++) noise[i] = (i * 2654435761) >>> 24; // does not compress
    (padded as unknown as Record<string, unknown>)["ballast"] = noise;
    const result = await f.service.autosave(ring, padded, stamp(5));
    expect(reason(result)).toBe("save.quota.full");
    expect(result.ok ? "" : result.kind).toBe("quota");
    expect(f.storage.records.get(first.slotId)).toBe(untouched);
    expect(must(await f.service.list())).toEqual(indexBefore);
    expect(must(await f.service.load(first.slotId, revive)).value.hash()).toBe(first.hash);
  });

  it("refuses a save handed the data of another mission, without marking it damaged; with its own data it loads", async () => {
    const f = fixture();
    const own = await loadContentFor("m02_clay_and_reed");
    const map = { id: "bend", width: 24, height: 24, terrainIds: ["land"], layers: { terrain: new Uint8Array(24 * 24), height: new Uint8Array(24 * 24).fill(4) } };
    const town = createSim(own, map, { id: "m02_clay_and_reed" }, 5);
    must(await f.service.save("bend/manual/1", town.serialize(), stamp(9)));
    const listed = must(await f.service.list()).slots.find((slot) => slot.slotId === "bend/manual/1");
    expect(listed?.header?.missionId).toBe("m02_clay_and_reed");
    expect(reason(await f.service.load("bend/manual/1", revive))).toBe("save.unsupported.otherMission");
    expect(must(await f.service.list()).slots.every((slot) => slot.status !== "damaged")).toBe(true);
    const right = await loadContentFor(listed?.header?.missionId ?? "");
    expect(must(await f.service.load("bend/manual/1", (doc) => loadSim(right, doc))).value.hash()).toBe(town.hash());
  });

  it("refuses a save from a newer build without marking it damaged or stepping past it silently", async () => {
    const f = fixture();
    await f.autosave();
    const newest = await f.autosave();
    const record = f.storage.records.get(newest.slotId) as SaveEnvelope;
    f.storage.records.set(newest.slotId, { ...record, saveVersion: SAVE_VERSION + 1 });
    const direct = await f.service.load(newest.slotId, revive);
    expect(reason(direct)).toBe("save.unsupported.versionTooNew");
    expect(reason(await f.service.loadNewest(ring, revive))).toBe("save.unsupported.versionTooNew");
    const index = must(await f.service.list());
    expect(index.slots.every((slot) => slot.status !== "damaged")).toBe(true);
    expect((f.storage.records.get(newest.slotId) as SaveEnvelope).payload).toBe(record.payload);
  });

  it("marks a save damaged when the core refuses its contents, whatever the core throws", async () => {
    const f = fixture();
    const saved = await f.autosave();
    const refusing = (): never => {
      throw new TypeError("the core met something it did not expect");
    };
    const result = await f.service.load(saved.slotId, refusing);
    expect(reason(result)).toBe("save.corrupt.badDocument");
    expect(must(await f.service.list()).slots[0]?.status).toBe("damaged");
    // A later successful load clears the mark: the status follows the last check.
    expect(must(await f.service.load(saved.slotId, revive)).value.hash()).toBe(saved.hash);
    expect(must(await f.service.list()).slots[0]?.status).toBe("verified");
  });

  it("answers for an empty slot and an empty ring with typed results", async () => {
    const f = fixture();
    expect(reason(await f.service.load("city-1/auto/0"))).toBe("save.blocked.slotMissing");
    expect(reason(await f.service.verify("nowhere"))).toBe("save.blocked.slotMissing");
    expect(reason(await f.service.exportSave("nowhere"))).toBe("save.blocked.slotMissing");
    expect(must(await f.service.loadNewest(ring))).toEqual({ loaded: null, damaged: [] });
    expect(reason(await f.service.autosave({ prefix: "x/", size: 1 }, f.sim.serialize(), stamp(1)))).toBe("save.unsupported.ring");
    expect(reason(await f.service.save("bad slot id!", f.sim.serialize(), stamp(1)))).toBe("save.blocked.slotMissing");
  });

  it("manual saves: create refuses an existing slot, replace writes over it, rings do not mix", async () => {
    const f = fixture();
    await f.autosave();
    const doc = f.sim.serialize();
    must(await f.service.save("city-1/manual/a", doc, stamp(1, { slotKind: "manual" }), { mode: "create", verify: true }));
    expect(reason(await f.service.save("city-1/manual/a", doc, stamp(2), { mode: "create" }))).toBe("save.blocked.slotExists");
    must(await f.service.save("city-1/manual/a", doc, stamp(3, { slotKind: "manual" })));
    const index = must(await f.service.list());
    expect(index.slots.map((slot) => slot.slotId)).toEqual(["city-1/auto/0", "city-1/manual/a"]);
    expect(ringSlots(index, ring).map((slot) => slot.slotId)).toEqual(["city-1/auto/0"]);
    expect(ringSlots(index, { prefix: "city-2/auto/", size: 3 })).toEqual([]);
  });
});

describe("slot choice and index (pure)", () => {
  const envelope = (createdAt: number): SaveEnvelope => ({
    format: "rcsave", saveVersion: 1, gameVersion: "t", contentVersion: "c", missionId: "m", mapId: "map", seed: 1, tick: createdAt,
    calendar: { yearIndex: 0, monthIndex: 0, dayIndex: 0 }, population: 0, playtimeMs: 0, createdAt, slotKind: "auto",
    flags: { devCommandsUsed: false }, payloadEncoding: "none", payloadLength: 4, payloadHash: 0, payload: new ArrayBuffer(4),
  });
  const write = (index: SaveIndex, slotId: string, at: number): SaveIndex => must(indexAfterWrite(index, slotId, envelope(at), "replace"));

  it("chooses the lowest unused position, then the oldest good save by order of writing, not by clock", () => {
    let index = emptyIndex();
    expect(must(chooseRingSlot(index, ring)).slotId).toBe("city-1/auto/0");
    index = write(index, "city-1/auto/0", 9000); // the clock ran backwards afterwards
    index = write(index, "city-1/auto/1", 50);
    index = write(index, "city-1/auto/2", 10);
    index = write(index, "city-1/auto/other", 1); // not a ring position
    const choice = must(chooseRingSlot(index, ring));
    expect([choice.slotId, choice.mode, choice.replaces?.slotId]).toEqual(["city-1/auto/0", "replace", "city-1/auto/0"]);
    index = must(indexAfterMark(index, "city-1/auto/1", "damaged"));
    expect(must(chooseRingSlot(index, ring))).toEqual({ slotId: "city-1/auto/3", mode: "create", replaces: null, damagedKept: ["city-1/auto/1"] });
  });

  it("leaves a kept save alone: the oldest other good save is replaced, and a ring of kept saves grows", () => {
    let index = emptyIndex();
    for (const [position, at] of [[0, 10], [1, 20], [2, 30]] as const) index = write(index, `city-1/auto/${String(position)}`, at);
    const kept = must(chooseRingSlot(index, ring, ["city-1/auto/0"]));
    expect([kept.slotId, kept.mode, kept.replaces?.slotId]).toEqual(["city-1/auto/1", "replace", "city-1/auto/1"]);
    // A save outside the ring, or one that is not there, changes nothing.
    expect(must(chooseRingSlot(index, ring, ["city-2/auto/0", "city-1/manual/1"])).slotId).toBe("city-1/auto/0");
    const all = must(chooseRingSlot(index, ring, ["city-1/auto/0", "city-1/auto/1", "city-1/auto/2"]));
    expect(all).toEqual({ slotId: "city-1/auto/3", mode: "create", replaces: null, damagedKept: [] });
    // While the ring is not full, the unused position is taken as before.
    const two = write(write(emptyIndex(), "city-1/auto/0", 10), "city-1/auto/1", 20);
    expect(must(chooseRingSlot(two, ring, ["city-1/auto/0"])).slotId).toBe("city-1/auto/2");
  });

  it("keeps the last-known-good pointer honest", () => {
    let index = write(emptyIndex(), "a", 1);
    expect(index.lastGoodSlotId).toBeNull();
    index = must(indexAfterMark(index, "a", "verified"));
    expect(index.lastGoodSlotId).toBe("a");
    expect(must(indexAfterMark(index, "a", "damaged")).lastGoodSlotId).toBeNull();
    expect(write(index, "a", 2).lastGoodSlotId).toBeNull(); // written again: not yet checked
    expect(write(index, "b", 2).lastGoodSlotId).toBe("a");
    expect(reason(indexAfterMark(index, "zz", "damaged"))).toBe("save.blocked.slotMissing");
  });

  it("refuses a stored index that is not one, and rebuilds an index from the records", () => {
    const index = write(write(emptyIndex(), "a", 1), "b", 2);
    expect(readStoredIndex(structuredClone(index))).toEqual(index);
    for (const bad of [null, 5, {}, { ...index, indexVersion: 2 }, { ...index, nextSeq: 1 }, { ...index, slots: [{}] },
      { ...index, slots: [...index.slots, index.slots[0]] }, { ...index, lastGoodSlotId: 7 }]) {
      expect(readStoredIndex(bad)).toBeNull();
    }
    const rebuilt = rebuildIndex([
      { slotId: "late", envelope: envelope(500) }, { slotId: "early", envelope: envelope(100) }, { slotId: "broken", envelope: { format: "?" } },
    ]);
    expect(rebuilt.slots.map((slot) => [slot.slotId, slot.status, slot.header === null])).toEqual([
      ["broken", "damaged", true], ["early", "written", false], ["late", "written", false],
    ]);
    const seqOf = (id: string): number => rebuilt.slots.find((slot) => slot.slotId === id)?.seq ?? -1;
    expect(seqOf("late")).toBeGreaterThan(seqOf("early"));
    expect(rebuilt.nextSeq).toBe(4);
  });
});
