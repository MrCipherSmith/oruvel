// The file adapter against a folder in memory: what each file is, what a new start finds, and
// what becomes of a list that no longer fits the saves. The real disk: apps/desktop/src/folder.test.ts.
import { describe, expect, it } from "vitest";
import { detectCompression } from "./compression";
import { fileToEnvelope } from "./file";
import type { SaveResult } from "./result";
import { AUTOSAVE_RING_SIZE } from "./rotation";
import { createSaveService } from "./service";
import { INDEX_FILE, SETTINGS_FILE, createFileStorage, fileNameOfSlot, slotOfFileName } from "./storage-files";
import type { FolderProblem, SaveFolder } from "./storage-files";
import { revive, smallCity, stamp } from "./test-support";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}
const reason = (result: SaveResult<unknown>): string => (result.ok ? "ok" : result.reason);

interface TestFolder extends SaveFolder {
  readonly files: Map<string, Uint8Array>;
  /** Writes of these files fail from now on. */
  readonly failing: Map<string, FolderProblem>;
}

function testFolder(): TestFolder {
  const files = new Map<string, Uint8Array>();
  const failing = new Map<string, FolderProblem>();
  return {
    files, failing,
    list: () => Promise.resolve({ ok: true, value: [...files.keys()].sort() }),
    read: (name) => Promise.resolve({ ok: true, value: files.get(name)?.slice() ?? null }),
    write(name, bytes) {
      const problem = failing.get(name);
      if (problem !== undefined) return Promise.resolve({ ok: false, problem, detail: name });
      files.set(name, bytes.slice());
      return Promise.resolve({ ok: true, value: null });
    },
    remove(name) {
      files.delete(name);
      return Promise.resolve({ ok: true, value: null });
    },
  };
}

const compression = detectCompression();
const city = smallCity(160);
const doc = city.serialize();
const serviceOn = (folder: SaveFolder) => createSaveService({ storage: createFileStorage(folder), compression });
const ids = async (folder: SaveFolder): Promise<[string, string][]> => must(await serviceOn(folder).list()).slots.map((slot) => [slot.slotId, slot.status]);

describe("names of files", () => {
  it("go from a slot to a file and back, also where the disk takes capitals for small letters", () => {
    for (const slotId of ["city-1/auto/0", "city-12/manual/3", "City/A.b_c-D", "a"]) expect(slotOfFileName(fileNameOfSlot(slotId))).toBe(slotId);
    expect(fileNameOfSlot("city-1/auto/0")).toBe("city-1~auto~0.rcsave");
    expect(fileNameOfSlot("A").toLowerCase()).not.toBe(fileNameOfSlot("a").toLowerCase());
  });
  it("other files are no saves", () => {
    for (const name of [INDEX_FILE, SETTINGS_FILE, "city-1~auto~0.rcsave.tmp", "my town.rcsave", "City.rcsave", "~a.rcsave"]) expect(slotOfFileName(name)).toBeNull();
  });
});

describe("file storage", () => {
  it("keeps each save as a file that reads like an exported one, and opens it after a new start", async () => {
    const folder = testFolder();
    must(await serviceOn(folder).save("city-1/manual/0", doc, stamp(5, { slotKind: "manual", name: "Town" }), { verify: true }));
    expect([...folder.files.keys()].sort()).toEqual(["city-1~manual~0.rcsave", "index.json"]);
    const envelope = must(fileToEnvelope(folder.files.get("city-1~manual~0.rcsave") ?? new Uint8Array()));
    expect([envelope.slotKind, envelope.name]).toEqual(["manual", "Town"]);

    const again = serviceOn(folder);
    expect(must(await again.list()).slots.map((slot) => [slot.slotId, slot.status, slot.header?.slotKind])).toEqual([["city-1/manual/0", "verified", "manual"]]);
    expect(must(await again.load("city-1/manual/0", revive)).value.hash()).toBe(city.hash());
    // A file copied out of the folder is brought into another game as an exported save is.
    const other = createSaveService({ storage: createFileStorage(testFolder()), compression });
    const copied = must(await other.importSave(folder.files.get("city-1~manual~0.rcsave") ?? new Uint8Array(), { validate: revive }));
    expect(must(await other.load(copied.slot.slotId, revive)).value.hash()).toBe(city.hash());
  });

  it("turns the autosaves round over three files, over new starts too", async () => {
    const folder = testFolder();
    const ring = { prefix: "city-1/auto/", size: AUTOSAVE_RING_SIZE };
    const written: string[] = [];
    for (let i = 0; i < 5; i++) written.push(must(await serviceOn(folder).autosave(ring, doc, stamp(i))).slot.slotId);
    expect(written).toEqual(["city-1/auto/0", "city-1/auto/1", "city-1/auto/2", "city-1/auto/0", "city-1/auto/1"]);
    expect([...folder.files.keys()].filter((name) => name.endsWith(".rcsave")).length).toBe(3);
  });

  it("a save that cannot be written changes nothing, and says why", async () => {
    const folder = testFolder();
    must(await serviceOn(folder).save("a", doc, stamp(1)));
    const before = folder.files.get("a.rcsave");
    for (const [problem, said] of [["full", "save.quota.full"], ["denied", "save.blocked.denied"], ["failed", "save.blocked.storageFailed"]] as const) {
      folder.failing.set("a.rcsave", problem);
      const service = serviceOn(folder);
      expect(reason(await service.save("a", doc, stamp(2)))).toBe(said);
      expect(must(await service.list()).slots[0]?.header?.createdAt).toBe(1);
    }
    expect(folder.files.get("a.rcsave")).toBe(before);
  });

  it("finds a save whose list was never written, and takes its turn by the time it was saved", async () => {
    const folder = testFolder();
    must(await serviceOn(folder).save("old", doc, stamp(1), { verify: true }));
    folder.failing.set(INDEX_FILE, "full");
    must(await serviceOn(folder).save("new", doc, stamp(2)));
    must(await serviceOn(folder).save("old", doc, stamp(3)));
    folder.failing.clear();
    const index = must(await serviceOn(folder).list());
    expect([...index.slots].sort((a, b) => a.seq - b.seq).map((slot) => [slot.slotId, slot.status, slot.header?.createdAt])).toEqual([["new", "written", 2], ["old", "written", 3]]);
    expect(index.lastGoodSlotId).toBeNull();
  });

  it("takes in a file the player put into the folder, and forgets one that was taken out; the rest keep what is known of them", async () => {
    const folder = testFolder();
    must(await serviceOn(folder).save("city-1/manual/0", doc, stamp(1), { verify: true }));
    must(await serviceOn(folder).save("city-1/manual/1", doc, stamp(2), { verify: true }));
    const file = folder.files.get("city-1~manual~0.rcsave") ?? new Uint8Array();
    folder.files.set("city-2~manual~0.rcsave", file);
    folder.files.delete("city-1~manual~0.rcsave");
    expect(await ids(folder)).toEqual([["city-1/manual/1", "verified"], ["city-2/manual/0", "written"]]);
  });

  it("lists a damaged file, does not open it, and leaves it where it is", async () => {
    const folder = testFolder();
    must(await serviceOn(folder).save("city-1/auto/0", doc, stamp(1)));
    must(await serviceOn(folder).save("city-1/auto/1", doc, stamp(2)));
    const bad = folder.files.get("city-1~auto~1.rcsave")?.slice(0, 200) ?? new Uint8Array();
    folder.files.set("city-1~auto~1.rcsave", bad);
    const service = serviceOn(folder);
    expect(must(await service.list()).slots.map((slot) => slot.header?.createdAt)).toEqual([1, 2]);
    expect(reason(await service.load("city-1/auto/1", revive))).toBe("save.corrupt.badEnvelope");
    expect(must(await service.loadNewest({ prefix: "city-1/auto/", size: 3 }, revive)).loaded?.slotId).toBe("city-1/auto/0");
    expect(folder.files.get("city-1~auto~1.rcsave")).toEqual(bad);
    // Without the list too.
    folder.files.delete(INDEX_FILE);
    expect(await ids(folder)).toEqual([["city-1/auto/0", "written"], ["city-1/auto/1", "damaged"]]);
  });

  it("an index that cannot be read hides nothing", async () => {
    const folder = testFolder();
    must(await serviceOn(folder).save("a", doc, stamp(1)));
    folder.files.set(INDEX_FILE, new TextEncoder().encode("{ half"));
    expect(await ids(folder)).toEqual([["a", "written"]]);
  });

  it("keeps small values, several at once, and clears everything of its own but no file of the player's", async () => {
    const folder = testFolder();
    const storage = createFileStorage(folder);
    await Promise.all([storage.writeMeta("a", 1), storage.writeMeta("b", { c: [true] }), storage.writeMeta("a", 2)]);
    const again = createFileStorage(folder);
    expect([must(await again.readMeta("a")), must(await again.readMeta("b")), must(await again.readMeta("toString"))]).toEqual([2, { c: [true] }, null]);
    must(await createSaveService({ storage: again, compression }).save("a", doc, stamp(1)));
    folder.files.set("holiday notes.rcsave", new Uint8Array(3));
    must(await again.clear());
    expect([...folder.files.keys()]).toEqual(["holiday notes.rcsave"]);
    expect(must(await again.readMeta("a"))).toBeNull();
    expect(must(await again.readIndex()).slots).toEqual([]);
  });
});
