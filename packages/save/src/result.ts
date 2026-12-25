// Typed results of every save, storage and file operation (SAV-M13). Nothing in this
// package throws for damaged data, a full disk or a missing browser API: the caller gets a
// failure with one of four kinds and a finer reason code. Each reason code is a text key in
// both catalogues, and `explain.ts` adds the suggested next step; `detail` is for logs only
// and is never shown.

/** The four failure kinds of SAV-M13. */
export const SAVE_FAILURE_KINDS = ["quota", "blocked", "corrupt", "unsupported"] as const;
export type SaveFailureKind = (typeof SAVE_FAILURE_KINDS)[number];

/** Finer reason codes. Each belongs to exactly one kind, named by its second part. */
export const SAVE_FAILURE_REASONS = [
  // quota
  "save.quota.full",
  // blocked
  "save.blocked.upgrade",
  "save.blocked.slotExists",
  "save.blocked.slotMissing",
  "save.blocked.storageFailed",
  "save.blocked.unavailable",
  "save.blocked.aborted",
  "save.blocked.denied",
  "save.blocked.halted",
  "save.blocked.missionFiles",
  // corrupt
  "save.corrupt.truncated",
  "save.corrupt.badMagic",
  "save.corrupt.badHeader",
  "save.corrupt.badSection",
  "save.corrupt.badChecksum",
  "save.corrupt.badEnvelope",
  "save.corrupt.badPayload",
  "save.corrupt.hashMismatch",
  "save.corrupt.badDocument",
  "save.corrupt.migrationFailed",
  "save.corrupt.badRecord",
  // unsupported
  "save.unsupported.noStorage",
  "save.unsupported.noCompression",
  "save.unsupported.noPersistApi",
  "save.unsupported.noEstimateApi",
  "save.unsupported.versionTooNew",
  "save.unsupported.versionTooOld",
  "save.unsupported.otherMission",
  "save.unsupported.tooLarge",
  "save.unsupported.notEncodable",
  "save.unsupported.byteOrder",
  "save.unsupported.ring",
  "save.unsupported.devCommands",
] as const;
export type SaveFailureReason = (typeof SAVE_FAILURE_REASONS)[number];

export interface SaveFailure {
  readonly ok: false;
  readonly kind: SaveFailureKind;
  readonly reason: SaveFailureReason;
  /** For logs and bug bundles. Never shown to the player. */
  readonly detail: string;
}

export interface SaveSuccess<T> {
  readonly ok: true;
  readonly value: T;
}

export type SaveResult<T> = SaveSuccess<T> | SaveFailure;

export function ok<T>(value: T): SaveSuccess<T> {
  return { ok: true, value };
}

/** The kind is the second part of the reason code. */
function kindOfReason(reason: SaveFailureReason): SaveFailureKind {
  const part = reason.split(".")[1];
  for (const kind of SAVE_FAILURE_KINDS) if (kind === part) return kind;
  return "corrupt";
}

export function fail(reason: SaveFailureReason, detail = ""): SaveFailure {
  return { ok: false, kind: kindOfReason(reason), reason, detail };
}

/** Text of an unknown thrown value, for `detail`. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}
