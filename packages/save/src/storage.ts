// The storage port (ports and adapters): what the save service needs from a place that
// keeps saves, and the slot index kept beside them. Adapters: IndexedDB in the browser
// (storage-indexeddb.ts) and memory for tests and tools (storage-memory.ts). A Godot shell
// would add a file adapter behind the same port.
//
// The functions in this file are pure: both adapters call them inside their own
// all-or-nothing write, so the slot record and the index always change together (SAV-M6).
import type { JsonValue } from "./container";
import { DEFAULT_SAVE_LIMITS, isArrayBuffer, readEnvelopeHeader } from "./envelope";
import type { EnvelopeHeader, SaveEnvelope } from "./envelope";
import { fail, ok } from "./result";
import type { SaveResult } from "./result";

/**
 * `written`: the write completed and nothing has read it since. `verified`: it was read
 * back and checked, or loaded. `damaged`: it failed a check; it is kept, never deleted or
 * overwritten by the game on its own (SAV-X2), and can still be exported for diagnosis.
 */
export const SLOT_STATUSES = ["written", "verified", "damaged"] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export interface SlotInfo {
  readonly slotId: string;
  /** Position in the order of writes: a higher number was written later. Not a clock. */
  readonly seq: number;
  readonly status: SlotStatus;
  /** Bytes of the payload as stored. */
  readonly storedBytes: number;
  /** Envelope metadata for the slot list; null when the record's own metadata is unreadable. */
  readonly header: EnvelopeHeader | null;
}

export interface SaveIndex {
  readonly indexVersion: 1;
  readonly nextSeq: number;
  /** The slot that most recently passed a check and has not been written since, or null. */
  readonly lastGoodSlotId: string | null;
  /** Sorted by slot id. */
  readonly slots: readonly SlotInfo[];
}

/** `create` refuses to touch a slot that exists; `replace` writes either way. */
export type WriteMode = "create" | "replace";

export interface StoredSave {
  readonly slotId: string;
  /** As it came out of storage: untrusted until `openEnvelope` has checked it. */
  readonly envelope: unknown;
}

export interface SaveStorage {
  readIndex(): Promise<SaveResult<SaveIndex>>;
  /** The record of a slot, or null when the slot is empty. */
  readSave(slotId: string): Promise<SaveResult<StoredSave | null>>;
  /** Writes the slot record and the index as one all-or-nothing step. Returns the new index. */
  writeSave(slotId: string, envelope: SaveEnvelope, mode: WriteMode): Promise<SaveResult<SaveIndex>>;
  /** Changes the status of a slot in the index. The record is not touched. */
  markSave(slotId: string, status: SlotStatus): Promise<SaveResult<SaveIndex>>;
  /** Removes a slot. Only ever called because the player asked for it. */
  deleteSave(slotId: string): Promise<SaveResult<SaveIndex>>;
  /** Small values beside the saves (settings, the recorded `persist()` answer). Null when absent. */
  readMeta(key: string): Promise<SaveResult<JsonValue | null>>;
  writeMeta(key: string, value: JsonValue): Promise<SaveResult<null>>;
  /** Removes every save, the index and every small value, as one all-or-nothing step. Only ever called because the player asked for it. */
  clear(): Promise<SaveResult<null>>;
}

const MAX_SLOT_ID_LENGTH = 120;

/** Slot ids are short plain names such as "city-1/auto/0": letters, digits, `.`, `_`, `-`, `/`. */
export function isSlotId(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_SLOT_ID_LENGTH && /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(value);
}

export function emptyIndex(): SaveIndex {
  return { indexVersion: 1, nextSeq: 1, lastGoodSlotId: null, slots: [] };
}

export function findSlot(index: SaveIndex, slotId: string): SlotInfo | null {
  for (const slot of index.slots) if (slot.slotId === slotId) return slot;
  return null;
}

function folderOf(slotId: string): string {
  const slash = slotId.indexOf("/");
  return slash < 0 ? "" : slotId.slice(0, slash);
}

/**
 * Whether two slots hold saves of one city: the first part of the slot id is the same
 * ("city-1/auto/0", "city-1/manual/a") and, where both can be read, so are the map, the
 * mission and the seed (one folder of imports can hold different cities).
 */
function sameCity(a: SlotInfo, b: SlotInfo): boolean {
  if (folderOf(a.slotId) !== folderOf(b.slotId)) return false;
  if (a.header === null || b.header === null) return true;
  return a.header.mapId === b.header.mapId && a.header.missionId === b.header.missionId && a.header.seed === b.header.seed;
}

/** The saves of the same city written before `slotId`, newest first, damaged ones included. */
export function olderSlots(index: SaveIndex, slotId: string): SlotInfo[] {
  const slot = findSlot(index, slotId);
  if (slot === null) return [];
  // A record with unreadable metadata lost its place in the order when the index was
  // rebuilt, so every other save of the city counts.
  return index.slots
    .filter((other) => other.slotId !== slotId && (slot.header === null || other.seq < slot.seq) && sameCity(slot, other))
    .sort((a, b) => b.seq - a.seq);
}

function byId(a: SlotInfo, b: SlotInfo): number {
  return a.slotId < b.slotId ? -1 : a.slotId > b.slotId ? 1 : 0;
}

function storedBytesOf(envelope: unknown): number {
  const payload = (envelope as { payload?: unknown } | null)?.payload;
  return isArrayBuffer(payload) ? payload.byteLength : 0;
}

/** The index after a write of `envelope` to `slotId`, or the reason the write may not happen. */
export function indexAfterWrite(index: SaveIndex, slotId: string, envelope: SaveEnvelope, mode: WriteMode): SaveResult<SaveIndex> {
  if (!isSlotId(slotId)) return fail("save.blocked.slotMissing", "not a slot id");
  if (mode === "create" && findSlot(index, slotId) !== null) return fail("save.blocked.slotExists", slotId);
  const header = readEnvelopeHeader(envelope);
  if (!header.ok) return header;
  const slot: SlotInfo = { slotId, seq: index.nextSeq, status: "written", storedBytes: envelope.payload.byteLength, header: header.value };
  return ok({
    indexVersion: 1,
    nextSeq: index.nextSeq + 1,
    lastGoodSlotId: index.lastGoodSlotId === slotId ? null : index.lastGoodSlotId,
    slots: [...index.slots.filter((s) => s.slotId !== slotId), slot].sort(byId),
  });
}

export function indexAfterMark(index: SaveIndex, slotId: string, status: SlotStatus): SaveResult<SaveIndex> {
  const slot = findSlot(index, slotId);
  if (slot === null) return fail("save.blocked.slotMissing", slotId);
  let { lastGoodSlotId } = index;
  if (status === "verified") lastGoodSlotId = slotId;
  else if (lastGoodSlotId === slotId) lastGoodSlotId = null;
  return ok({ ...index, lastGoodSlotId, slots: index.slots.map((s) => (s.slotId === slotId ? { ...s, status } : s)) });
}

export function indexAfterDelete(index: SaveIndex, slotId: string): SaveResult<SaveIndex> {
  if (findSlot(index, slotId) === null) return fail("save.blocked.slotMissing", slotId);
  return ok({
    ...index,
    lastGoodSlotId: index.lastGoodSlotId === slotId ? null : index.lastGoodSlotId,
    slots: index.slots.filter((s) => s.slotId !== slotId),
  });
}

/** A stored index after checking every field, or null when it cannot be used as it is. */
export function readStoredIndex(value: unknown): SaveIndex | null {
  if (typeof value !== "object" || value === null) return null;
  const { indexVersion, nextSeq, lastGoodSlotId, slots } = value as Record<string, unknown>;
  if (indexVersion !== 1 || typeof nextSeq !== "number" || !Number.isSafeInteger(nextSeq) || nextSeq < 1 || !Array.isArray(slots)) return null;
  if (lastGoodSlotId !== null && !isSlotId(lastGoodSlotId)) return null;
  const out: SlotInfo[] = [];
  for (const entry of slots as unknown[]) {
    if (typeof entry !== "object" || entry === null) return null;
    const { slotId, seq, status, storedBytes, header } = entry as Record<string, unknown>;
    if (!isSlotId(slotId) || typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 1 || seq >= nextSeq) return null;
    if (typeof status !== "string" || !(SLOT_STATUSES as readonly string[]).includes(status)) return null;
    if (typeof storedBytes !== "number" || !Number.isSafeInteger(storedBytes) || storedBytes < 0) return null;
    let checkedHeader: EnvelopeHeader | null = null;
    if (header !== null) {
      // The index is a list for display: it must not refuse to list a save over a size cap.
      const read = readEnvelopeHeader(header, { ...DEFAULT_SAVE_LIMITS, maxPayloadBytes: Number.MAX_SAFE_INTEGER });
      if (!read.ok) return null;
      checkedHeader = read.value;
    }
    if (out.some((s) => s.slotId === slotId)) return null;
    out.push({ slotId, seq, status: status as SlotStatus, storedBytes, header: checkedHeader });
  }
  return { indexVersion: 1, nextSeq, lastGoodSlotId: lastGoodSlotId as string | null, slots: out.sort(byId) };
}

/**
 * An index made from the records themselves, for when the stored index is missing or
 * unreadable. Records keep their place by time of saving; a record whose own metadata is
 * unreadable is listed as damaged, not dropped.
 */
export function rebuildIndex(records: readonly StoredSave[]): SaveIndex {
  const readable: { slotId: string; header: EnvelopeHeader; storedBytes: number }[] = [];
  const unreadable: StoredSave[] = [];
  for (const record of records) {
    const header = readEnvelopeHeader(record.envelope, { ...DEFAULT_SAVE_LIMITS, maxPayloadBytes: Number.MAX_SAFE_INTEGER });
    if (header.ok) readable.push({ slotId: record.slotId, header: header.value, storedBytes: storedBytesOf(record.envelope) });
    else unreadable.push(record);
  }
  readable.sort((a, b) => a.header.createdAt - b.header.createdAt || a.header.tick - b.header.tick || (a.slotId < b.slotId ? -1 : 1));
  let seq = 1;
  const slots: SlotInfo[] = [];
  for (const record of unreadable) {
    slots.push({ slotId: record.slotId, seq: seq++, status: "damaged", storedBytes: storedBytesOf(record.envelope), header: null });
  }
  for (const record of readable) {
    slots.push({ slotId: record.slotId, seq: seq++, status: "written", storedBytes: record.storedBytes, header: record.header });
  }
  return { indexVersion: 1, nextSeq: seq, lastGoodSlotId: null, slots: slots.sort(byId) };
}
