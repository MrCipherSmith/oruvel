// `navigator.storage.persist()` and `estimate()` behind typed results (SAV-M8, SAV-S2).
// Browsers decide persistence by their own rules and some have no such API at all: a
// missing API is the result `unsupported`, a refusal is the ordinary answer `false`, and
// a call that rejects is `blocked`. Nothing here throws.
import { describeError, fail, ok } from "./result";
import type { SaveResult } from "./result";

/** The part of the browser's StorageManager this module uses. Every member may be missing. */
export interface StorageManagerLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
}

export interface StorageEstimateReport {
  /** Bytes in use by this origin, or null when the browser does not say. */
  readonly usage: number | null;
  /** Bytes this origin may use, or null when the browser does not say. */
  readonly quota: number | null;
  /** `quota - usage`, never below zero; null when either is unknown. */
  readonly headroom: number | null;
}

/** The page's storage manager, or undefined where there is none (old browsers, Node). */
export function platformStorageManager(): StorageManagerLike | undefined {
  const nav = (globalThis as { navigator?: { storage?: StorageManagerLike } }).navigator;
  return nav?.storage ?? undefined;
}

/**
 * Asks the browser to keep this origin's data. Call it after the first user gesture and
 * record the answer. `true`: storage is persistent. `false`: the browser declined, and the
 * player should be shown the export option.
 */
export async function requestPersistence(manager: StorageManagerLike | undefined = platformStorageManager()): Promise<SaveResult<boolean>> {
  if (manager === undefined || typeof manager.persist !== "function") return fail("save.unsupported.noPersistApi", "no storage.persist()");
  try {
    return ok((await manager.persist()) === true);
  } catch (error) {
    return fail("save.blocked.denied", describeError(error));
  }
}

/** Whether the origin's data is persistent right now, without asking for it. */
export async function isPersisted(manager: StorageManagerLike | undefined = platformStorageManager()): Promise<SaveResult<boolean>> {
  if (manager === undefined || typeof manager.persisted !== "function") return fail("save.unsupported.noPersistApi", "no storage.persisted()");
  try {
    return ok((await manager.persisted()) === true);
  } catch (error) {
    return fail("save.blocked.denied", describeError(error));
  }
}

function countOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export async function estimateStorage(manager: StorageManagerLike | undefined = platformStorageManager()): Promise<SaveResult<StorageEstimateReport>> {
  if (manager === undefined || typeof manager.estimate !== "function") return fail("save.unsupported.noEstimateApi", "no storage.estimate()");
  try {
    const estimate: unknown = await manager.estimate();
    const fields = (typeof estimate === "object" && estimate !== null ? estimate : {}) as Record<string, unknown>;
    const usage = countOrNull(fields["usage"]);
    const quota = countOrNull(fields["quota"]);
    return ok({ usage, quota, headroom: usage === null || quota === null ? null : Math.max(0, quota - usage) });
  } catch (error) {
    return fail("save.blocked.denied", describeError(error));
  }
}

/**
 * Whether a save of `neededBytes` fits with `reserveBytes` to spare. "unknown" when the
 * browser gave no numbers: the save is then simply attempted.
 */
export function headroomFor(report: StorageEstimateReport, neededBytes: number, reserveBytes: number): "enough" | "low" | "unknown" {
  if (report.headroom === null) return "unknown";
  return report.headroom >= neededBytes + reserveBytes ? "enough" : "low";
}
