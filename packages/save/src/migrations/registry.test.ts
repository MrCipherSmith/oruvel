// The forward-only migration chain (SAV-M3, SAV-M11), shown with test-only steps. The
// shipped steps have tests of their own (v1_to_v2.test.ts).
import { describe, expect, it } from "vitest";
import { SAVE_VERSION } from "@rc/sim-core";
import { openEnvelope, sealEnvelope } from "../envelope";
import type { SaveResult } from "../result";
import { createSaveService } from "../service";
import { createMemoryStorage } from "../storage-memory";
import { revive, smallCity, stamp } from "../test-support";
import { saveMigrations } from "./index";
import { createMigrationRegistry } from "./registry";
import type { SaveMigration } from "./registry";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

/** Test migration: version N + 1 of the schema adds a `festivals` section to `systems`. */
const addFestivals = (from: number): SaveMigration => ({
  from,
  migrate(doc) {
    const systems = doc["systems"] as Record<string, unknown>;
    return { ...doc, systems: { ...systems, festivals: { held: 0, fromVersion: from } } };
  },
});
/** Test migration: the next version renames `mapId` to `map`. Changes the document in place. */
const renameMap = (from: number): SaveMigration => ({
  from,
  migrate(doc) {
    doc["map"] = doc["mapId"];
    delete doc["mapId"];
    return doc;
  },
});

describe("migration registry", () => {
  it("ships a chain from version 1 to the current one and passes a current document through unchanged", () => {
    expect(saveMigrations.currentVersion).toBe(SAVE_VERSION);
    expect(saveMigrations.oldestVersion).toBe(1);
    const doc = { saveVersion: SAVE_VERSION, anything: 1 };
    expect(must(saveMigrations.upgrade(doc, SAVE_VERSION))).toBe(doc);
  });

  it("runs every step from the document's version up to the current one, in order", () => {
    const registry = createMigrationRegistry(3, [renameMap(2), addFestivals(1)]); // listed out of order on purpose
    expect([registry.oldestVersion, registry.currentVersion]).toEqual([1, 3]);
    const upgraded = must(registry.upgrade({ saveVersion: 1, mapId: "valley", systems: {} }, 1));
    expect(upgraded).toEqual({ saveVersion: 3, map: "valley", systems: { festivals: { held: 0, fromVersion: 1 } } });
    expect(must(registry.upgrade({ saveVersion: 2, mapId: "delta", systems: { festivals: { held: 4 } } }, 2)))
      .toEqual({ saveVersion: 3, map: "delta", systems: { festivals: { held: 4 } } });
  });

  it("only goes forward: a newer document is refused as unsupported, a too-old one likewise", () => {
    const registry = createMigrationRegistry(3, [renameMap(2)]);
    expect(reason(registry.upgrade({ saveVersion: 4 }, 4))).toBe("save.unsupported.versionTooNew");
    expect(reason(registry.upgrade({ saveVersion: 1 }, 1))).toBe("save.unsupported.versionTooOld");
    expect(reason(registry.check(0))).toBe("save.corrupt.badEnvelope");
    expect(reason(registry.check(2.5))).toBe("save.corrupt.badEnvelope");
    expect(reason(registry.check(2))).toBe("ok");
  });

  it("turns a failing step into a typed result", () => {
    const throwing = createMigrationRegistry(2, [{ from: 1, migrate: () => { throw new Error("no such field"); } }]);
    const result = throwing.upgrade({ saveVersion: 1 }, 1);
    expect(reason(result)).toBe("save.corrupt.migrationFailed");
    expect(result.ok ? "" : result.detail).toContain("no such field");
    const empty = createMigrationRegistry(2, [{ from: 1, migrate: () => null as unknown as Record<string, unknown> }]);
    expect(reason(empty.upgrade({ saveVersion: 1 }, 1))).toBe("save.corrupt.migrationFailed");
  });

  it("refuses to be built with a chain that cannot work", () => {
    expect(() => createMigrationRegistry(3, [addFestivals(1)])).toThrow(/gap/);
    expect(() => createMigrationRegistry(3, [addFestivals(1), addFestivals(1), renameMap(2)])).toThrow(/two steps/);
    expect(() => createMigrationRegistry(2, [addFestivals(2)])).toThrow(/cannot lead/);
    expect(() => createMigrationRegistry(2, [addFestivals(0)])).toThrow(/cannot lead/);
    expect(() => createMigrationRegistry(0, [])).toThrow(/current version/);
  });

  it("a save written at an older version loads through the chain, from storage and from a file", async () => {
    const sim = smallCity(90);
    const doc = sim.serialize();
    // The build one version ahead: its schema has a `festivals` section the old save lacks.
    const next = createMigrationRegistry(SAVE_VERSION + 1, [addFestivals(SAVE_VERSION)]);
    const storage = createMemoryStorage();
    const oldBuild = createSaveService({ storage });
    must(await oldBuild.save("city/manual/1", doc, stamp(1)));
    const file = must(await oldBuild.exportSave("city/manual/1")).fileBytes;

    const newBuild = createSaveService({ storage, migrations: next });
    const loaded = must(await newBuild.load("city/manual/1"));
    expect(loaded.migratedFrom).toBe(SAVE_VERSION);
    expect(loaded.value.saveVersion).toBe(SAVE_VERSION + 1);
    expect((loaded.value.systems as Record<string, unknown>)["festivals"]).toEqual({ held: 0, fromVersion: SAVE_VERSION });
    // Everything the old version held is carried over untouched: with the version number
    // put back, the core of this build loads it to the same state.
    expect(revive({ ...loaded.value, saveVersion: SAVE_VERSION, systems: doc.systems }).hash()).toBe(sim.hash());
    // The stored record itself is not rewritten by loading.
    expect((storage.records.get("city/manual/1") as { saveVersion: number }).saveVersion).toBe(SAVE_VERSION);

    const imported = must(await newBuild.importSave(file));
    expect(imported.migratedFrom).toBe(SAVE_VERSION);

    // And the old build refuses what the new build writes, leaving it untouched.
    const newer = must(await sealEnvelope({ ...doc, saveVersion: SAVE_VERSION + 1 }, stamp(2), { migrations: next }));
    expect(reason(await openEnvelope(newer))).toBe("save.unsupported.versionTooNew");
    must(await storage.writeSave("city/manual/2", newer, "create"));
    expect(reason(await oldBuild.load("city/manual/2", revive))).toBe("save.unsupported.versionTooNew");
    expect(must(await oldBuild.list()).slots.map((slot) => slot.status)).toEqual(["verified", "written", "verified"]);
  });
});
