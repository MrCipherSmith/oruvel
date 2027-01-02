// The save service: what the shell calls. It joins the envelope, the compression port and
// the storage port, and holds the safety rules in one place:
//   - a write is all-or-nothing (the storage port), so a failed save leaves the slot as it was;
//   - autosaves rotate over a ring and never replace the only good save (rotation.ts);
//   - a save that fails a check is marked damaged and KEPT; it is reported, never deleted
//     or overwritten by the game on its own (SAV-X2, SAV-M10);
//   - a save newer than this build is refused and left exactly as it is (SAV-M11);
//   - an import always goes to a new slot (SAV-M9);
//   - every write is read back and checked, unless the caller asks not to (SAV-S3);
//   - after an internal error nothing is saved over what is there (`mayWrite`, SAV-X3).
// No function here throws for bad data or failing storage, and none reads a clock: the
// time of saving arrives in the stamp.
import { SimLoadError } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";
import { isSafeJson, packContainer } from "./container";
import type { JsonObject, JsonValue } from "./container";
import { DEFAULT_SAVE_LIMITS, isArrayBuffer, openEnvelope, readEnvelopeHeader, sealEnvelope } from "./envelope";
import type { EnvelopeHeader, EnvelopeOptions, OpenedSave, SaveEnvelope, SaveLimits, SaveStamp } from "./envelope";
import { envelopeToFile, fileToEnvelope } from "./file";
import { describeError, fail, ok } from "./result";
import type { SaveFailure, SaveResult } from "./result";
import { chooseRingSlot, ringSlots } from "./rotation";
import type { RingSpec } from "./rotation";
import { findSlot, olderSlots } from "./storage";
import type { SaveIndex, SaveStorage, SlotInfo, SlotStatus, WriteMode } from "./storage";

export interface SaveServiceOptions extends EnvelopeOptions {
  readonly storage: SaveStorage;
  /**
   * Asked before every save and autosave; while it answers false they fail with
   * `save.blocked.halted` and nothing is written. Normally `() => maySave(crashState)`.
   */
  readonly mayWrite?: () => boolean;
}

/**
 * Turns a decoded document into what the caller wants, normally `(doc) => loadSim(content, doc)`.
 * It is where the core checks its invariants; whatever it throws marks the save as damaged
 * (or, for a `SimLoadError` about versions or another mission's data, as unsupported). It may
 * answer later, when the data of the save's mission has to be fetched first; when that cannot
 * be fetched it throws a `MissionFilesError`, and the save is left as it is.
 */
export type Revive<T> = (doc: SaveDoc, opened: OpenedSave) => T | Promise<T>;

/** The data of a save's mission could not be fetched. Nothing is wrong with the save. */
export class MissionFilesError extends Error {
  override readonly name = "MissionFilesError";
}

export interface LoadedSave<T> {
  readonly slotId: string;
  readonly header: EnvelopeHeader;
  readonly value: T;
  readonly migratedFrom: number | null;
  readonly ui: JsonObject | null;
}

export interface DamagedSave {
  readonly slotId: string;
  /** Why it failed just now, or null when it was already marked damaged and was not tried again. */
  readonly failure: SaveFailure | null;
}

export interface RingLoad<T> {
  /** The newest save of the ring that loads, or null when none does. */
  readonly loaded: LoadedSave<T> | null;
  /** Saves that are damaged. They are still in storage and can be exported. */
  readonly damaged: readonly DamagedSave[];
}

/** The answer to "open this save": the save, or what is wrong with it and what to open instead. */
export type LoadOrOffer<T> =
  | { readonly loaded: LoadedSave<T> }
  | {
    readonly loaded: null;
    /** Why the save that was asked for is damaged. It is kept, and `exportSave` still exports it. */
    readonly failure: SaveFailure;
    /** The next older save of the same city that passed every check just now, or null. Offered, not loaded. */
    readonly offer: SlotInfo | null;
    /** Older saves found damaged while looking. Kept and labelled as well. */
    readonly alsoDamaged: readonly DamagedSave[];
  };

export interface AutosaveReport {
  readonly slot: SlotInfo;
  /** The slot id whose older save was replaced, or null when an unused position was taken. */
  readonly replaced: string | null;
  /** Damaged saves the ring is keeping (and that take up storage until the player removes them). */
  readonly damagedKept: readonly string[];
}

export interface SaveOptions {
  /** Default "replace". "create" refuses to touch an existing slot. */
  readonly mode?: WriteMode;
  /** Read the save back and check it after writing (SAV-S3). Default true. */
  readonly verify?: boolean;
}

export interface AutosaveOptions extends Pick<SaveOptions, "verify"> {
  /** Saves of the ring that this write must leave alone (see `chooseRingSlot`). */
  readonly keep?: readonly string[];
}

export interface ExportedSave {
  readonly fileBytes: Uint8Array;
  /** Null when the save's own metadata is unreadable: the file then holds what is left of the record, for diagnosis. */
  readonly header: EnvelopeHeader | null;
  /** The slot's status when it was exported: a damaged save exports as it is, for diagnosis. */
  readonly status: SlotStatus | null;
}

export interface ImportOptions<T> {
  /** New slots are named this prefix plus a number. Default "import/". */
  readonly slotPrefix?: string;
  /** Checks the document before anything is stored, normally `(doc) => loadSim(content, doc)`. */
  readonly validate?: Revive<T>;
}

export interface ImportReport {
  readonly slot: SlotInfo;
  readonly migratedFrom: number | null;
  /** The profile section of the file, for the caller to merge into the profile store. Never stored in the slot. */
  readonly profile: JsonObject | null;
}

export interface SaveService {
  list(): Promise<SaveResult<SaveIndex>>;
  save(slotId: string, doc: SaveDoc, stamp: SaveStamp, options?: SaveOptions): Promise<SaveResult<SlotInfo>>;
  autosave(ring: RingSpec, doc: SaveDoc, stamp: SaveStamp, options?: AutosaveOptions): Promise<SaveResult<AutosaveReport>>;
  /** Reads a slot back and checks it; marks it verified or damaged. */
  verify(slotId: string): Promise<SaveResult<SlotInfo>>;
  load(slotId: string): Promise<SaveResult<LoadedSave<SaveDoc>>>;
  load<T>(slotId: string, revive: Revive<T>): Promise<SaveResult<LoadedSave<T>>>;
  /** Loads the newest save of a ring that passes every check, stepping over damaged ones. */
  loadNewest(ring: RingSpec): Promise<SaveResult<RingLoad<SaveDoc>>>;
  loadNewest<T>(ring: RingSpec, revive: Revive<T>): Promise<SaveResult<RingLoad<T>>>;
  /** Loads one save; when it is damaged, looks for the next older good save of the same city to offer (FR-SAVE-07). */
  loadOrOffer(slotId: string): Promise<SaveResult<LoadOrOffer<SaveDoc>>>;
  loadOrOffer<T>(slotId: string, revive: Revive<T>): Promise<SaveResult<LoadOrOffer<T>>>;
  exportSave(slotId: string, profile?: JsonObject): Promise<SaveResult<ExportedSave>>;
  /** A save file of the city in memory, without touching storage: the way out when storage fails (FR-SAVE-10). */
  exportCity(doc: SaveDoc, stamp: SaveStamp): Promise<SaveResult<Uint8Array>>;
  importSave<T = SaveDoc>(fileBytes: Uint8Array, options?: ImportOptions<T>): Promise<SaveResult<ImportReport>>;
  /** Removes a slot because the player asked for it. */
  remove(slotId: string): Promise<SaveResult<SaveIndex>>;
}

const CREATE_ATTEMPTS = 4;

/**
 * What is left of a record whose metadata cannot be read, as a container. It is no save
 * file (an import refuses it); it exists so that a damaged save can be handed over.
 */
function rawRecordFile(slotId: string, record: unknown, limits: SaveLimits): SaveResult<Uint8Array> {
  const fields: Record<string, unknown> = typeof record === "object" && record !== null ? { ...record } : { value: record };
  const { payload } = fields;
  delete fields["payload"];
  const meta: Record<string, JsonValue> = {};
  for (const key of Object.keys(fields)) {
    const one = { [key]: fields[key] };
    if (isSafeJson(one)) Object.assign(meta, one);
  }
  return packContainer(
    { kind: "damaged-record", slotId, fields: meta },
    isArrayBuffer(payload) ? [{ name: "payload", data: new Uint8Array(payload) }] : [],
    { maxBytes: limits.maxFileBytes, maxHeaderBytes: limits.maxHeaderBytes, maxSections: 1 },
  );
}

/** Runs `revive` and turns anything it throws into a typed failure. */
async function reviveSafely<T>(revive: Revive<T>, opened: OpenedSave): Promise<SaveResult<T>> {
  try {
    return ok(await revive(opened.doc, opened));
  } catch (error) {
    if (error instanceof MissionFilesError) return fail("save.blocked.missionFiles", error.message);
    if (error instanceof SimLoadError) {
      if (error.code === "load.versionTooNew") return fail("save.unsupported.versionTooNew", error.detail);
      if (error.code === "load.versionTooOld") return fail("save.unsupported.versionTooOld", error.detail);
      // A sound save that was handed the data of another mission: nothing is wrong with it, so it is not marked damaged.
      if (error.code === "load.otherContent") return fail("save.unsupported.otherMission", error.detail);
      return fail("save.corrupt.badDocument", `${error.code}: ${error.detail}`);
    }
    return fail("save.corrupt.badDocument", describeError(error));
  }
}

export function createSaveService(options: SaveServiceOptions): SaveService {
  const { storage } = options;
  const limits: SaveLimits = options.limits ?? DEFAULT_SAVE_LIMITS;
  const halted = (): SaveFailure | null =>
    options.mayWrite?.() === false ? fail("save.blocked.halted", "the city stopped after an internal error") : null;
  const envelopeOptions: EnvelopeOptions = {
    compression: options.compression ?? null,
    limits,
    ...(options.migrations === undefined ? {} : { migrations: options.migrations }),
  };

  /** Marks a slot after a failed check: damaged for corrupt data, untouched for everything else. */
  async function noteFailure(slotId: string, failure: SaveFailure): Promise<void> {
    if (failure.kind === "corrupt") await storage.markSave(slotId, "damaged");
  }

  async function markVerified(slotId: string): Promise<SaveResult<SlotInfo>> {
    const marked = await storage.markSave(slotId, "verified");
    if (!marked.ok) return marked;
    const slot = findSlot(marked.value, slotId);
    return slot === null ? fail("save.blocked.slotMissing", slotId) : ok(slot);
  }

  async function open<T>(slotId: string, revive: Revive<T> | undefined): Promise<SaveResult<LoadedSave<T>>> {
    const read = await storage.readSave(slotId);
    if (!read.ok) return read;
    if (read.value === null) return fail("save.blocked.slotMissing", slotId);
    const opened = await openEnvelope(read.value.envelope, envelopeOptions);
    if (!opened.ok) {
      await noteFailure(slotId, opened);
      return opened;
    }
    const revived = revive === undefined ? ok(opened.value.doc as T) : await reviveSafely(revive, opened.value);
    if (!revived.ok) {
      await noteFailure(slotId, revived);
      return revived;
    }
    const { header, migratedFrom, ui } = opened.value;
    return ok({ slotId, header, value: revived.value, migratedFrom, ui });
  }

  async function verify(slotId: string, expectedHash?: number): Promise<SaveResult<SlotInfo>> {
    const opened = await open(slotId, undefined);
    if (!opened.ok) return opened;
    if (expectedHash !== undefined && opened.value.header.payloadHash !== expectedHash) {
      const failure = fail("save.corrupt.hashMismatch", "the save read back is not the save that was written");
      await noteFailure(slotId, failure);
      return failure;
    }
    return markVerified(slotId);
  }

  async function write(slotId: string, envelope: SaveEnvelope, mode: WriteMode, verifyAfter: boolean): Promise<SaveResult<SlotInfo>> {
    const written = await storage.writeSave(slotId, envelope, mode);
    if (!written.ok) return written;
    if (verifyAfter) return verify(slotId, envelope.payloadHash);
    const slot = findSlot(written.value, slotId);
    return slot === null ? fail("save.blocked.storageFailed", "the written slot is not in the index") : ok(slot);
  }

  async function load<T>(slotId: string, revive?: Revive<T>): Promise<SaveResult<LoadedSave<T>>> {
    const loaded = await open(slotId, revive);
    if (!loaded.ok) return loaded;
    const marked = await markVerified(slotId);
    // The save is in hand; a failure to note that it is good is not a failure to load.
    void marked;
    return loaded;
  }

  async function loadNewest<T>(ring: RingSpec, revive?: Revive<T>): Promise<SaveResult<RingLoad<T>>> {
    const index = await storage.readIndex();
    if (!index.ok) return index;
    const damaged: DamagedSave[] = [];
    for (const slot of ringSlots(index.value, ring)) {
      if (slot.status === "damaged") {
        damaged.push({ slotId: slot.slotId, failure: null });
        continue;
      }
      const loaded = await load(slot.slotId, revive);
      if (loaded.ok) return ok({ loaded: loaded.value, damaged });
      // Only damage is stepped over. A save from a newer build, or storage that cannot be
      // read right now, is reported as it is: an older save must not be offered silently.
      if (loaded.kind !== "corrupt") return loaded;
      damaged.push({ slotId: slot.slotId, failure: loaded });
    }
    return ok({ loaded: null, damaged });
  }

  async function loadOrOffer<T>(slotId: string, revive?: Revive<T>): Promise<SaveResult<LoadOrOffer<T>>> {
    const loaded = await load(slotId, revive);
    if (loaded.ok) return ok({ loaded: loaded.value });
    // Only damage leads to an offer. A save from a newer build, or storage that cannot be
    // read right now, is reported as it is.
    if (loaded.kind !== "corrupt") return loaded;
    const index = await storage.readIndex();
    if (!index.ok) return index;
    const alsoDamaged: DamagedSave[] = [];
    let offer: SlotInfo | null = null;
    for (const slot of olderSlots(index.value, slotId)) {
      if (slot.status === "damaged") continue;
      // Checked before it is offered: an offer that then fails would be no help.
      const older = await load(slot.slotId, revive);
      if (older.ok) {
        offer = { ...slot, status: "verified" };
        break;
      }
      if (older.kind === "corrupt") alsoDamaged.push({ slotId: slot.slotId, failure: older });
    }
    return ok({ loaded: null, failure: loaded, offer, alsoDamaged });
  }

  return {
    list: () => storage.readIndex(),

    async save(slotId, doc, stamp, saveOptions = {}) {
      const refused = halted();
      if (refused !== null) return refused;
      const sealed = await sealEnvelope(doc, stamp, envelopeOptions);
      if (!sealed.ok) return sealed;
      return halted() ?? write(slotId, sealed.value, saveOptions.mode ?? "replace", saveOptions.verify !== false);
    },

    async autosave(ring, doc, stamp, saveOptions: AutosaveOptions = {}) {
      const refused = halted();
      if (refused !== null) return refused;
      // Sealed once, before the index is read: the slot choice is made as late as possible.
      const sealed = await sealEnvelope(doc, stamp, envelopeOptions);
      if (!sealed.ok) return sealed;
      let last: SaveFailure = fail("save.blocked.storageFailed", "no attempt was made");
      for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
        const index = await storage.readIndex();
        if (!index.ok) return index;
        const choice = chooseRingSlot(index.value, ring, saveOptions.keep);
        if (!choice.ok) return choice;
        const { slotId, mode, replaces, damagedKept } = choice.value;
        // The error may have come while this save was being prepared: ask again at the last moment.
        const refusedNow = halted();
        if (refusedNow !== null) return refusedNow;
        const written = await write(slotId, sealed.value, mode, saveOptions.verify !== false);
        if (written.ok) return ok({ slot: written.value, replaced: replaces?.slotId ?? null, damagedKept });
        // Another tab took the unused position between the read and the write: choose again.
        if (written.reason !== "save.blocked.slotExists") return written;
        last = written;
      }
      return last;
    },

    verify: (slotId) => verify(slotId),
    load,
    loadNewest,
    loadOrOffer,

    async exportSave(slotId, profile) {
      const index = await storage.readIndex();
      if (!index.ok) return index;
      const read = await storage.readSave(slotId);
      if (!read.ok) return read;
      if (read.value === null) return fail("save.blocked.slotMissing", slotId);
      const envelope = read.value.envelope as Record<string, unknown> | null;
      // Only the metadata is checked: a save whose payload is damaged still exports, as it is.
      const header = readEnvelopeHeader(envelope, { ...limits, maxPayloadBytes: Number.MAX_SAFE_INTEGER });
      const payload = envelope?.["payload"];
      const status = findSlot(index.value, slotId)?.status ?? null;
      if (!header.ok || !isArrayBuffer(payload)) {
        const rest = rawRecordFile(slotId, envelope, limits);
        return rest.ok ? ok({ fileBytes: rest.value, header: null, status }) : rest;
      }
      const ui = envelope?.["ui"];
      const file = envelopeToFile({
        ...header.value,
        payload,
        ...(typeof ui === "object" && ui !== null && !Array.isArray(ui) ? { ui: ui as JsonObject } : {}),
        ...(profile === undefined ? {} : { profile }),
      }, { limits });
      if (!file.ok) return file;
      return ok({ fileBytes: file.value, header: header.value, status });
    },

    async exportCity(doc, stamp) {
      const sealed = await sealEnvelope(doc, stamp, envelopeOptions);
      return sealed.ok ? envelopeToFile(sealed.value, { limits }) : sealed;
    },

    async importSave<T>(fileBytes: Uint8Array, importOptions: ImportOptions<T> = {}) {
      const fromFile = fileToEnvelope(fileBytes, limits);
      if (!fromFile.ok) return fromFile;
      // The whole check a load would do, migration chain included, before anything is stored.
      const opened = await openEnvelope(fromFile.value, envelopeOptions);
      if (!opened.ok) return opened;
      if (importOptions.validate !== undefined) {
        const valid = await reviveSafely(importOptions.validate, opened.value);
        if (!valid.ok) return valid;
      }
      // Stored as it was written (loading migrates it, as for any older save), as a manual
      // save, without the profile section.
      const envelope: SaveEnvelope = {
        ...opened.value.header,
        slotKind: "manual",
        payload: fromFile.value.payload,
        ...(opened.value.ui === null ? {} : { ui: opened.value.ui }),
      };
      const prefix = importOptions.slotPrefix ?? "import/";
      let last: SaveFailure = fail("save.blocked.storageFailed", "no attempt was made");
      for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
        const index = await storage.readIndex();
        if (!index.ok) return index;
        let number = index.value.nextSeq + attempt;
        while (findSlot(index.value, `${prefix}${String(number)}`) !== null) number++;
        // "create": the storage port refuses to write over a slot that exists.
        const written = await write(`${prefix}${String(number)}`, envelope, "create", true);
        if (written.ok) return ok({ slot: written.value, migratedFrom: opened.value.migratedFrom, profile: opened.value.profile });
        if (written.reason !== "save.blocked.slotExists") return written;
        last = written;
      }
      return last;
    },

    remove: (slotId) => storage.deleteSave(slotId),
  };
}
