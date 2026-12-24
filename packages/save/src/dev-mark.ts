// The developer mark (FR-SAVE-16): a city in which a developer command was used carries
// `flags.devCommandsUsed` in every save made of it from then on. The mark can be set and
// never cleared, and a marked save is no source for tools: not a fixture, not a golden
// replay, not a seed of a balance run.
import { openEnvelope } from "./envelope";
import type { EnvelopeHeader, EnvelopeOptions, OpenedSave } from "./envelope";
import { fileToEnvelope } from "./file";
import { fail, ok } from "./result";
import type { SaveResult } from "./result";

/** The mark of the city being played. There is deliberately no way to unset it. */
export interface DevMark {
  /** For `SaveStamp.devCommandsUsed`. */
  readonly used: boolean;
  /** Call when a developer command is given to the city. */
  set(): void;
}

/**
 * One mark per city in play: `createDevMark()` for a new city, `createDevMark(header)` for
 * a loaded one, which takes over the mark of its save.
 */
export function createDevMark(loadedFrom: Pick<EnvelopeHeader, "flags"> | null = null): DevMark {
  let used = loadedFrom?.flags.devCommandsUsed === true;
  return {
    get used() {
      return used;
    },
    set() {
      used = true;
    },
  };
}

/** Passes the header on unless the save carries the developer mark. */
export function refuseDevSave(header: EnvelopeHeader): SaveResult<EnvelopeHeader> {
  return header.flags.devCommandsUsed ? fail("save.unsupported.devCommands", "developer commands were used in this city") : ok(header);
}

/**
 * The one way a tool (fixtures, replays, balance runs) opens a save file: every check of an
 * import, and marked saves are refused.
 */
export async function openForTools(fileBytes: Uint8Array, options: EnvelopeOptions = {}): Promise<SaveResult<OpenedSave>> {
  const envelope = fileToEnvelope(fileBytes, options.limits);
  if (!envelope.ok) return envelope;
  const clean = refuseDevSave(envelope.value);
  if (!clean.ok) return clean;
  return openEnvelope(envelope.value, options);
}
