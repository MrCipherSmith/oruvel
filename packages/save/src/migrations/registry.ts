// Forward-only save migrations (SAV-M3). One migration takes a decoded document of schema
// version N to version N + 1; loading runs the chain up to the version this build writes.
// There is no way back: a document newer than the build is refused and left untouched
// (SAV-M11). A released migration is never edited.
import { describeError, fail, ok } from "../result";
import type { SaveResult } from "../result";

export interface SaveMigration {
  /** The schema version this migration reads. It produces version `from + 1`. */
  readonly from: number;
  /** A pure function: no clock, no randomness, no storage. It may change `doc` in place or return a new object. */
  migrate(doc: Record<string, unknown>): Record<string, unknown>;
}

export interface MigrationRegistry {
  /** The schema version this build reads and writes. */
  readonly currentVersion: number;
  /** The oldest schema version the chain can still bring forward. */
  readonly oldestVersion: number;
  /** Whether a document of `version` can be loaded, and if not, why. */
  check(version: number): SaveResult<number>;
  /** Brings a decoded document of `fromVersion` to `currentVersion`. Never throws. */
  upgrade(doc: Record<string, unknown>, fromVersion: number): SaveResult<Record<string, unknown>>;
}

/**
 * Builds a registry. Throws for a list that could never work (a repeated or missing step,
 * a step from the current version or later): that is a mistake in the build, found by the
 * first test that imports the package, not something a save file can cause.
 */
export function createMigrationRegistry(currentVersion: number, migrations: readonly SaveMigration[]): MigrationRegistry {
  if (!Number.isSafeInteger(currentVersion) || currentVersion < 1) throw new Error("save migrations: bad current version");
  const byFrom = new Map<number, SaveMigration>();
  for (const migration of migrations) {
    const { from } = migration;
    if (!Number.isSafeInteger(from) || from < 1 || from >= currentVersion) {
      throw new Error(`save migrations: a step from version ${String(from)} cannot lead to version ${String(currentVersion)}`);
    }
    if (byFrom.has(from)) throw new Error(`save migrations: two steps from version ${String(from)}`);
    byFrom.set(from, migration);
  }
  let oldestVersion = currentVersion;
  while (byFrom.has(oldestVersion - 1)) oldestVersion--;
  if (currentVersion - oldestVersion !== byFrom.size) throw new Error("save migrations: the chain has a gap");

  const check = (version: number): SaveResult<number> => {
    if (!Number.isSafeInteger(version) || version < 1) return fail("save.corrupt.badEnvelope", "save version is not a positive integer");
    if (version > currentVersion) {
      return fail("save.unsupported.versionTooNew", `save version ${String(version)}, this build reads up to ${String(currentVersion)}`);
    }
    if (version < oldestVersion) {
      return fail("save.unsupported.versionTooOld", `save version ${String(version)}, this build reads from ${String(oldestVersion)}`);
    }
    return ok(version);
  };

  return {
    currentVersion,
    oldestVersion,
    check,
    upgrade(doc, fromVersion) {
      const checked = check(fromVersion);
      if (!checked.ok) return checked;
      let current = doc;
      for (let version = fromVersion; version < currentVersion; version++) {
        const step = byFrom.get(version) as SaveMigration;
        let next: unknown;
        try {
          next = step.migrate(current);
        } catch (error) {
          return fail("save.corrupt.migrationFailed", `step from version ${String(version)}: ${describeError(error)}`);
        }
        if (typeof next !== "object" || next === null || Array.isArray(next)) {
          return fail("save.corrupt.migrationFailed", `step from version ${String(version)} returned no document`);
        }
        current = next as Record<string, unknown>;
        current["saveVersion"] = version + 1;
      }
      return ok(current);
    },
  };
}
