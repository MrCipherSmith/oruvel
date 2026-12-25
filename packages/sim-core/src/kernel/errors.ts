// The two error types the core may throw. Player mistakes never throw: they come back as
// rejections with a reason code (SIM-M10).

/** A broken internal invariant: a bug in the core or state that no command can produce. */
export class SimInvariantError extends Error {
  constructor(detail: string) {
    super(`simulation invariant broken: ${detail}`);
    this.name = "SimInvariantError";
  }
}

/** Reasons a save document cannot be loaded. Each is a text key in the message catalogues. */
export const LOAD_ERROR_CODES = [
  "load.badShape",
  "load.versionTooNew",
  "load.versionTooOld",
  "load.unknownContentId",
  "load.inconsistent",
  /** The town was founded on another data set than the one it is opened with. */
  "load.otherContent",
] as const;
export type LoadErrorCode = (typeof LOAD_ERROR_CODES)[number];

/**
 * A save document that cannot be loaded. `code` is a text key; `detail` is for logs and
 * bug reports only. The save package turns this into its "damaged save" handling.
 */
export class SimLoadError extends Error {
  readonly code: LoadErrorCode;
  readonly detail: string;
  constructor(code: LoadErrorCode, detail: string) {
    super(`${code}: ${detail}`);
    this.name = "SimLoadError";
    this.code = code;
    this.detail = detail;
  }
}
