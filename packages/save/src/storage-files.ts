// The file adapter of the storage port, for the desktop build (D_desktop_trial): every save is
// a file of its own in the player's folder, in the very format of an exported save, so a file
// taken from there can be brought into the game in a browser, and the other way round.
//
//   <slot>.rcsave    one save; the name is the slot id with its "/" written as "~"
//   index.json       the slot index: order, checks passed
//   settings.json    the small values beside the saves (settings, missions won)
//
// The folder itself is a port of four calls, because a page cannot write files: the desktop
// shell answers them. Each write replaces one file whole or not at all. Two files cannot change
// together, so the save is written first and is the truth; the index is only a list of what is
// there. When the two disagree (the machine stopped between them, or the player put a file into
// the folder or took one out) the list is made again from the saves.
import { isSafeJson } from "./container";
import type { JsonValue } from "./container";
import type { EnvelopeHeader, SaveEnvelope } from "./envelope";
import { envelopeToFile, fileToEnvelope, SAVE_FILE_EXTENSION } from "./file";
import { describeError, fail, ok } from "./result";
import type { SaveFailure, SaveResult } from "./result";
import { emptyIndex, findSlot, indexAfterDelete, indexAfterMark, indexAfterWrite, isSlotId, readStoredIndex, rebuildIndex } from "./storage";
import type { SaveIndex, SaveStorage, StoredSave } from "./storage";

/** Why a call on the folder failed, as far as the game tells the cases apart. */
export type FolderProblem = "full" | "denied" | "failed";

export type FolderAnswer<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly problem: FolderProblem; readonly detail: string };

/** One flat folder of files. */
export interface SaveFolder {
  /** Names of the files that are there. */
  list(): Promise<FolderAnswer<readonly string[]>>;
  /** The bytes of a file, or null when there is none. */
  read(name: string): Promise<FolderAnswer<Uint8Array | null>>;
  /** Replaces the file whole, on the disk before it answers; when it fails the old file is untouched. */
  write(name: string, bytes: Uint8Array): Promise<FolderAnswer<null>>;
  /** A file that is not there is no failure. */
  remove(name: string): Promise<FolderAnswer<null>>;
}

export const INDEX_FILE = "index.json";
export const SETTINGS_FILE = "settings.json";

/**
 * The file of a slot. Slot ids hold letters, digits, ".", "_", "-" and "/"; capitals are marked
 * with "+", because Windows and macOS take "A" and "a" for the same file.
 */
export function fileNameOfSlot(slotId: string): string {
  return slotId.replace(/[A-Z]/g, (letter) => `+${letter.toLowerCase()}`).replaceAll("/", "~") + SAVE_FILE_EXTENSION;
}

/** The slot a file belongs to, or null for a file that is no save of this folder. */
export function slotOfFileName(name: string): string | null {
  if (!name.endsWith(SAVE_FILE_EXTENSION)) return null;
  const slotId = name.slice(0, -SAVE_FILE_EXTENSION.length).replaceAll("~", "/").replace(/\+([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return isSlotId(slotId) && fileNameOfSlot(slotId) === name ? slotId : null;
}

function failureOf(answer: { readonly problem: FolderProblem; readonly detail: string }): SaveFailure {
  switch (answer.problem) {
    case "full": return fail("save.quota.full", answer.detail);
    case "denied": return fail("save.blocked.denied", answer.detail);
    case "failed": return fail("save.blocked.storageFailed", answer.detail);
  }
}

const toBytes = (value: unknown): Uint8Array => new TextEncoder().encode(`${JSON.stringify(value, null, 1)}\n`);

function readJson(bytes: Uint8Array | null): unknown {
  if (bytes === null) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

/** A save is the one the index speaks of when nothing in its header differs. */
function sameHeader(a: EnvelopeHeader, b: EnvelopeHeader): boolean {
  return a.createdAt === b.createdAt && a.tick === b.tick && a.payloadHash === b.payloadHash && a.payloadLength === b.payloadLength && a.slotKind === b.slotKind && a.name === b.name;
}

/** The index as stored when it fits the saves that are there, else one made from them that keeps what is still known. */
export function reconcileIndex(stored: SaveIndex | null, records: readonly StoredSave[]): SaveIndex {
  if (stored === null) return records.length === 0 ? emptyIndex() : rebuildIndex(records);
  const fits = (record: StoredSave): boolean => {
    const slot = findSlot(stored, record.slotId);
    if (slot === null) return false;
    // A file that cannot be read keeps its place in the list: loading it says what is wrong, and offers an older save.
    const header = record.envelope as EnvelopeHeader | null;
    return header === null || (slot.header !== null && sameHeader(slot.header, header));
  };
  if (records.length === stored.slots.length && records.every(fits)) return stored;
  const made = rebuildIndex(records);
  const known = new Set(records.filter(fits).map((record) => record.slotId));
  const slots = made.slots.map((slot) => {
    const before = known.has(slot.slotId) ? findSlot(stored, slot.slotId) : null;
    return before === null ? slot : { ...slot, status: before.status, header: before.header, storedBytes: before.storedBytes };
  });
  return { ...made, slots, lastGoodSlotId: stored.lastGoodSlotId !== null && known.has(stored.lastGoodSlotId) ? stored.lastGoodSlotId : null };
}

export function createFileStorage(folder: SaveFolder): SaveStorage {
  /** What the folder holds; null until it is read, and again after a failure that leaves that open. */
  let index: SaveIndex | null = null;
  let settings: Record<string, JsonValue> | null = null;
  /** One call at a time, in the order they were made. */
  let last: Promise<unknown> = Promise.resolve();

  function inTurn<T>(work: () => Promise<SaveResult<T>>): Promise<SaveResult<T>> {
    const run = last.then(work).catch((error: unknown) => fail("save.blocked.storageFailed", describeError(error)));
    last = run;
    return run;
  }

  async function openIndex(): Promise<SaveResult<SaveIndex>> {
    if (index !== null) return ok(index);
    const names = await folder.list();
    if (!names.ok) return failureOf(names);
    const stored = await folder.read(INDEX_FILE);
    if (!stored.ok) return failureOf(stored);
    const records: StoredSave[] = [];
    for (const name of names.value) {
      const slotId = slotOfFileName(name);
      if (slotId === null) continue;
      const record = await readRecord(slotId);
      if (!record.ok) return record;
      if (record.value !== null) records.push(record.value);
    }
    index = reconcileIndex(readStoredIndex(readJson(stored.value)), records);
    return ok(index);
  }

  /** `envelope` is null for a file that is there and is not a whole save. */
  async function readRecord(slotId: string): Promise<SaveResult<StoredSave | null>> {
    const bytes = await folder.read(fileNameOfSlot(slotId));
    if (!bytes.ok) return failureOf(bytes);
    if (bytes.value === null) return ok(null);
    const envelope = fileToEnvelope(bytes.value);
    return ok({ slotId, envelope: envelope.ok ? envelope.value : null });
  }

  /** The list is told by the saves themselves at the next start, so a list that could not be written is no reason to call a save failed. */
  async function keepIndex(next: SaveIndex): Promise<SaveResult<SaveIndex>> {
    index = next;
    await folder.write(INDEX_FILE, toBytes(next));
    return ok(next);
  }

  async function openSettings(): Promise<SaveResult<Record<string, JsonValue>>> {
    if (settings !== null) return ok(settings);
    const bytes = await folder.read(SETTINGS_FILE);
    if (!bytes.ok) return failureOf(bytes);
    const value = readJson(bytes.value);
    settings = typeof value === "object" && value !== null && !Array.isArray(value) && isSafeJson(value) ? { ...(value as Record<string, JsonValue>) } : {};
    return ok(settings);
  }

  return {
    readIndex: () => inTurn(openIndex),
    readSave: (slotId) => inTurn(() => (isSlotId(slotId) ? readRecord(slotId) : Promise.resolve(ok(null)))),
    writeSave: (slotId, envelope: SaveEnvelope, mode) => inTurn(async () => {
      const now = await openIndex();
      if (!now.ok) return now;
      const next = indexAfterWrite(now.value, slotId, envelope, mode);
      if (!next.ok) return next;
      const file = envelopeToFile(envelope, { slotKind: envelope.slotKind });
      if (!file.ok) return file;
      const written = await folder.write(fileNameOfSlot(slotId), file.value);
      if (!written.ok) return failureOf(written);
      return keepIndex(next.value);
    }),
    markSave: (slotId, status) => inTurn(async () => {
      const now = await openIndex();
      if (!now.ok) return now;
      const next = indexAfterMark(now.value, slotId, status);
      return next.ok ? keepIndex(next.value) : next;
    }),
    deleteSave: (slotId) => inTurn(async () => {
      const now = await openIndex();
      if (!now.ok) return now;
      const next = indexAfterDelete(now.value, slotId);
      if (!next.ok) return next;
      const removed = await folder.remove(fileNameOfSlot(slotId));
      return removed.ok ? keepIndex(next.value) : failureOf(removed);
    }),
    readMeta: (key) => inTurn(async () => {
      const now = await openSettings();
      return now.ok ? ok(Object.hasOwn(now.value, key) ? structuredClone(now.value[key] ?? null) : null) : now;
    }),
    writeMeta: (key, value) => inTurn(async () => {
      const now = await openSettings();
      if (!now.ok) return now;
      if (!isSafeJson(value)) return fail("save.unsupported.notEncodable", key);
      const next = { ...now.value, [key]: structuredClone(value) };
      const written = await folder.write(SETTINGS_FILE, toBytes(next));
      if (!written.ok) return failureOf(written);
      settings = next;
      return ok(null);
    }),
    clear: () => inTurn(async () => {
      const names = await folder.list();
      if (!names.ok) return failureOf(names);
      // Read anew afterwards, whatever came of it: a folder half emptied lists what it still has.
      index = null;
      settings = null;
      for (const name of names.value) {
        if (name !== INDEX_FILE && name !== SETTINGS_FILE && slotOfFileName(name) === null) continue;
        const removed = await folder.remove(name);
        if (!removed.ok) return failureOf(removed);
      }
      return ok(null);
    }),
  };
}
