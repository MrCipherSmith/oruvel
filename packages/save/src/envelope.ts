// The save envelope (SAV-M1; architecture.md, "Saves: Document model"): metadata that can
// be shown in a slot list without decoding anything, plus the encoded SaveDoc as an
// ArrayBuffer. Sealing and opening are pure apart from the compression port: the time of
// saving is given by the caller, never read from a clock here.
import type { CalendarDate, SaveDoc, StartParameters } from "@rc/sim-core";
import type { Compression, PayloadEncoding } from "./compression";
import { PAYLOAD_ENCODINGS } from "./compression";
import { isSafeJson, storedChecksum } from "./container";
import type { ContainerLimits, JsonObject } from "./container";
import { decodeDoc, encodeDoc } from "./doc-codec";
import { saveMigrations } from "./migrations/index";
import type { MigrationRegistry } from "./migrations/registry";
import { fail, ok } from "./result";
import type { SaveResult } from "./result";

export const SAVE_FORMAT = "rcsave";
export const SLOT_KINDS = ["auto", "manual", "checkpoint", "export"] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];

/** The date shown in a slot list. The interface turns the indices into words through text keys. */
export type SaveCalendar = Pick<CalendarDate, "yearIndex" | "monthIndex" | "dayIndex">;

/** Everything in an envelope except the payload and the optional sections. */
export interface EnvelopeHeader {
  readonly format: typeof SAVE_FORMAT;
  /** Schema version of the payload: SaveDoc.saveVersion at the time of writing. */
  readonly saveVersion: number;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly missionId: string;
  readonly mapId: string;
  readonly seed: number;
  readonly tick: number;
  readonly calendar: SaveCalendar;
  readonly population: number;
  /** Real time played in this city, in milliseconds, as counted by the shell. */
  readonly playtimeMs: number;
  /** Milliseconds since the epoch, given by the caller. */
  readonly createdAt: number;
  readonly slotKind: SlotKind;
  readonly flags: { readonly devCommandsUsed: boolean };
  /** The values the city was created with (`SimView.start`). Absent in a save written before they were recorded. */
  readonly start?: StartParameters;
  /**
   * The name the player gave a manual save, as typed (at most `MAX_SAVE_NAME_LENGTH` characters).
   * Absent for every other save. It is a label only: nothing is looked up by it.
   */
  readonly name?: string;
  readonly payloadEncoding: PayloadEncoding;
  /** Bytes of the payload before compression. */
  readonly payloadLength: number;
  /** Checksum of the uncompressed payload (see hash.ts), unsigned 32-bit. */
  readonly payloadHash: number;
}

export interface SaveEnvelope extends EnvelopeHeader {
  /** The encoded SaveDoc, compressed or not as `payloadEncoding` says. */
  readonly payload: ArrayBuffer;
  /** Interface section (camera, log, last lens): not simulation state, not hashed, optional. */
  readonly ui?: JsonObject;
  /** Profile section: only in exported files. */
  readonly profile?: JsonObject;
}

/** What the caller knows and the document does not. */
export interface SaveStamp {
  readonly gameVersion: string;
  readonly createdAt: number;
  readonly slotKind: SlotKind;
  readonly calendar: SaveCalendar;
  readonly population: number;
  readonly playtimeMs: number;
  readonly devCommandsUsed: boolean;
  readonly start?: StartParameters;
  /** The player's name for a manual save; longer than `MAX_SAVE_NAME_LENGTH` it is cut. */
  readonly name?: string;
  readonly ui?: JsonObject;
  readonly profile?: JsonObject;
}

export interface SaveLimits {
  /** Largest save file accepted on import, and largest stored payload. */
  readonly maxFileBytes: number;
  /** Largest uncompressed payload accepted. */
  readonly maxPayloadBytes: number;
  readonly maxHeaderBytes: number;
  readonly maxSections: number;
}

/**
 * Starting caps. A 1024 x 1024 map (the largest the state encoding allows) carries about
 * 7 MB of tile layers in M0; the caps leave room for the layers still to come and still
 * stop a file that claims gigabytes.
 */
export const DEFAULT_SAVE_LIMITS: SaveLimits = {
  maxFileBytes: 64 * 1024 * 1024,
  maxPayloadBytes: 128 * 1024 * 1024,
  maxHeaderBytes: 4 * 1024 * 1024,
  maxSections: 4096,
};

export interface EnvelopeOptions {
  /** The compression port; null or absent means "none on this platform". */
  readonly compression?: Compression | null;
  readonly limits?: SaveLimits;
  readonly migrations?: MigrationRegistry;
}

const MAX_TEXT_LENGTH = 200;
/** Longest name of a manual save, in UTF-16 units: a line of the saves list, with room to spare. */
export const MAX_SAVE_NAME_LENGTH = 80;
const INT32_MIN = -0x80000000;
const UINT32_MAX = 0xffffffff;

export function payloadLimits(limits: SaveLimits): ContainerLimits {
  return { maxBytes: limits.maxPayloadBytes, maxHeaderBytes: limits.maxHeaderBytes, maxSections: limits.maxSections };
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_TEXT_LENGTH;
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True for an ArrayBuffer from any realm (a structured clone may come from another one). */
export function isArrayBuffer(value: unknown): value is ArrayBuffer {
  return Object.prototype.toString.call(value) === "[object ArrayBuffer]";
}

/** An optional JSON section: kept when it is a plain object of safe JSON, else dropped. */
function sectionOrNull(value: unknown): JsonObject | null {
  return isRecord(value) && isSafeJson(value) ? (value as JsonObject) : null;
}

/** The start parameters field by field, or null when one of them is not what it should be. */
function readStart(value: unknown): StartParameters | null {
  if (!isRecord(value)) return null;
  const { missionId, mapId, seed, startTick, startFunds, sandbox, councilPaysWages } = value;
  if (!isText(missionId) || !isText(mapId) || !isInt(seed, INT32_MIN, UINT32_MAX) || !isInt(startTick, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!isInt(startFunds, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)) return null;
  if (typeof sandbox !== "boolean" || typeof councilPaysWages !== "boolean") return null;
  return { missionId, mapId, seed, startTick, startFunds, sandbox, councilPaysWages };
}

/**
 * Checks untrusted envelope metadata field by field and returns a fresh object holding the
 * known fields only. Unknown fields are dropped, so nothing from a file is merged blindly.
 */
export function readEnvelopeHeader(value: unknown, limits: SaveLimits = DEFAULT_SAVE_LIMITS): SaveResult<EnvelopeHeader> {
  const bad = (what: string): SaveResult<EnvelopeHeader> => fail("save.corrupt.badEnvelope", what);
  if (!isRecord(value)) return bad("not an object");
  if (value["format"] !== SAVE_FORMAT) return bad("format");
  const { saveVersion, gameVersion, contentVersion, missionId, mapId, seed, tick, calendar, population, playtimeMs, createdAt, slotKind, flags,
    payloadEncoding, payloadLength, payloadHash } = value;
  if (!isInt(saveVersion, 1, Number.MAX_SAFE_INTEGER)) return bad("saveVersion");
  if (!isText(gameVersion) || !isText(contentVersion) || !isText(missionId) || !isText(mapId)) return bad("version or id text");
  if (!isInt(seed, INT32_MIN, UINT32_MAX) || !isInt(tick, 0, Number.MAX_SAFE_INTEGER)) return bad("seed or tick");
  if (!isRecord(calendar)) return bad("calendar");
  const { yearIndex, monthIndex, dayIndex } = calendar;
  if (!isInt(yearIndex, 0, UINT32_MAX) || !isInt(monthIndex, 0, UINT32_MAX) || !isInt(dayIndex, 0, UINT32_MAX)) return bad("calendar");
  if (!isInt(population, 0, UINT32_MAX) || !isInt(playtimeMs, 0, Number.MAX_SAFE_INTEGER) || !isInt(createdAt, 0, Number.MAX_SAFE_INTEGER)) {
    return bad("population or times");
  }
  if (typeof slotKind !== "string" || !(SLOT_KINDS as readonly string[]).includes(slotKind)) return bad("slotKind");
  if (!isRecord(flags) || typeof flags["devCommandsUsed"] !== "boolean") return bad("flags");
  const start = value["start"] === undefined ? undefined : readStart(value["start"]);
  if (start === null) return bad("start");
  // A label only: one that is not a short text is left out, and the save still reads.
  const name = typeof value["name"] === "string" && value["name"] !== "" && value["name"].length <= MAX_SAVE_NAME_LENGTH ? value["name"] : undefined;
  if (typeof payloadEncoding !== "string" || !(PAYLOAD_ENCODINGS as readonly string[]).includes(payloadEncoding)) return bad("payloadEncoding");
  if (!isInt(payloadHash, 0, UINT32_MAX)) return bad("payloadHash");
  if (!isInt(payloadLength, 0, Number.MAX_SAFE_INTEGER)) return bad("payloadLength");
  if (payloadLength > limits.maxPayloadBytes) return fail("save.unsupported.tooLarge", `payload of ${String(payloadLength)} bytes`);
  return ok({
    format: SAVE_FORMAT, saveVersion, gameVersion, contentVersion, missionId, mapId, seed, tick,
    calendar: { yearIndex, monthIndex, dayIndex },
    population, playtimeMs, createdAt,
    slotKind: slotKind as SlotKind,
    flags: { devCommandsUsed: flags["devCommandsUsed"] },
    ...(start === undefined ? {} : { start }),
    ...(name === undefined ? {} : { name }),
    payloadEncoding: payloadEncoding as PayloadEncoding,
    payloadLength, payloadHash,
  });
}

/** The header fields of an envelope, without its payload and sections. */
export function headerOf(envelope: EnvelopeHeader): EnvelopeHeader {
  const { format, saveVersion, gameVersion, contentVersion, missionId, mapId, seed, tick, calendar, population, playtimeMs, createdAt,
    slotKind, flags, start, name, payloadEncoding, payloadLength, payloadHash } = envelope;
  return {
    format, saveVersion, gameVersion, contentVersion, missionId, mapId, seed, tick,
    calendar: { yearIndex: calendar.yearIndex, monthIndex: calendar.monthIndex, dayIndex: calendar.dayIndex },
    population, playtimeMs, createdAt, slotKind,
    flags: { devCommandsUsed: flags.devCommandsUsed },
    ...(start === undefined ? {} : { start: { ...start } }),
    ...(name === undefined ? {} : { name }),
    payloadEncoding, payloadLength, payloadHash,
  };
}

/** Bytes owned by nobody else, as an ArrayBuffer of exactly their length. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Encodes a document and wraps it in an envelope. The payload is gzip when the platform
 * can compress and compressing made it smaller; otherwise it is stored raw.
 */
export async function sealEnvelope(doc: SaveDoc, stamp: SaveStamp, options: EnvelopeOptions = {}): Promise<SaveResult<SaveEnvelope>> {
  const limits = options.limits ?? DEFAULT_SAVE_LIMITS;
  const encoded = encodeDoc(doc, payloadLimits(limits));
  if (!encoded.ok) return encoded;
  const raw = encoded.value;
  let stored = raw;
  let payloadEncoding: PayloadEncoding = "none";
  const compression = options.compression ?? null;
  if (compression !== null) {
    const packed = await compression.compress(raw);
    // A compressor that fails is treated like a missing one: the save is still written.
    if (packed.ok && packed.value.byteLength < raw.byteLength) {
      stored = packed.value;
      payloadEncoding = "gzip";
    }
  }
  if (stored.byteLength > limits.maxFileBytes) return fail("save.unsupported.tooLarge", `payload of ${String(stored.byteLength)} bytes`);
  const header = readEnvelopeHeader({
    format: SAVE_FORMAT,
    saveVersion: doc.saveVersion,
    gameVersion: stamp.gameVersion,
    contentVersion: doc.contentVersion,
    missionId: doc.missionId,
    mapId: doc.mapId,
    seed: doc.city.seed,
    tick: doc.city.tick,
    calendar: stamp.calendar,
    population: stamp.population,
    playtimeMs: stamp.playtimeMs,
    createdAt: stamp.createdAt,
    slotKind: stamp.slotKind,
    flags: { devCommandsUsed: stamp.devCommandsUsed },
    ...(stamp.start === undefined ? {} : { start: stamp.start }),
    ...(stamp.name === undefined ? {} : { name: stamp.name.slice(0, MAX_SAVE_NAME_LENGTH) }),
    payloadEncoding,
    payloadLength: raw.byteLength,
    payloadHash: storedChecksum(raw),
  }, limits);
  // The same checks a reader will apply: a save this build could not read back is not written.
  if (!header.ok) return fail("save.unsupported.notEncodable", header.detail);
  for (const section of [stamp.ui, stamp.profile]) {
    if (section !== undefined && sectionOrNull(section) === null) return fail("save.unsupported.notEncodable", "ui or profile section is not plain JSON");
  }
  return ok({
    ...header.value,
    payload: toArrayBuffer(stored),
    ...(stamp.ui === undefined ? {} : { ui: stamp.ui }),
    ...(stamp.profile === undefined ? {} : { profile: stamp.profile }),
  });
}

export interface OpenedSave {
  readonly header: EnvelopeHeader;
  /**
   * The document at the current schema version. Its bytes passed the checksum, but its
   * contents are checked only by `loadSim`, which trusts nothing in it.
   */
  readonly doc: SaveDoc;
  /** The schema version the document was written with, when it had to be migrated. */
  readonly migratedFrom: number | null;
  /** The interface section, or null when it is missing or unusable (never a reason to refuse a save). */
  readonly ui: JsonObject | null;
  readonly profile: JsonObject | null;
}

/**
 * Opens an envelope from storage or from a file: checks the metadata, the version range,
 * the sizes, the payload checksum and the section bounds, then runs the migration chain.
 * Never throws. A save newer than this build fails as `unsupported` before its payload is
 * touched.
 */
export async function openEnvelope(envelope: unknown, options: EnvelopeOptions = {}): Promise<SaveResult<OpenedSave>> {
  const limits = options.limits ?? DEFAULT_SAVE_LIMITS;
  const migrations = options.migrations ?? saveMigrations;
  const read = readEnvelopeHeader(envelope, limits);
  if (!read.ok) return read;
  const header = read.value;
  const versionOk = migrations.check(header.saveVersion);
  if (!versionOk.ok) return versionOk;

  const payload = (envelope as Record<string, unknown>)["payload"];
  if (!isArrayBuffer(payload)) return fail("save.corrupt.badEnvelope", "payload is not an ArrayBuffer");
  if (payload.byteLength > limits.maxFileBytes) return fail("save.unsupported.tooLarge", `stored payload of ${String(payload.byteLength)} bytes`);
  let raw = new Uint8Array(payload);
  if (header.payloadEncoding === "gzip") {
    const compression = options.compression ?? null;
    if (compression === null) return fail("save.unsupported.noCompression", "a compressed save on a platform without decompression");
    const inflated = await compression.decompress(raw, header.payloadLength);
    if (!inflated.ok) {
      // Longer than the envelope says: the two disagree, so one of them is damaged.
      return inflated.reason === "save.unsupported.tooLarge" ? fail("save.corrupt.badPayload", "longer than the envelope says") : inflated;
    }
    raw = inflated.value as Uint8Array<ArrayBuffer>;
  }
  if (raw.byteLength < header.payloadLength) return fail("save.corrupt.truncated", "payload shorter than the envelope says");
  if (raw.byteLength > header.payloadLength) return fail("save.corrupt.badPayload", "payload longer than the envelope says");

  const decoded = decodeDoc(raw, payloadLimits(limits));
  if (!decoded.ok) return decoded;
  if (decoded.value.checksum !== header.payloadHash) return fail("save.corrupt.hashMismatch", "payload hash differs from the envelope");
  const { doc } = decoded.value;
  if (doc["saveVersion"] !== header.saveVersion) return fail("save.corrupt.badDocument", "document and envelope name different versions");
  const upgraded = migrations.upgrade(doc, header.saveVersion);
  if (!upgraded.ok) return upgraded;

  const sections = envelope as Record<string, unknown>;
  return ok({
    header,
    doc: upgraded.value as unknown as SaveDoc,
    migratedFrom: header.saveVersion === migrations.currentVersion ? null : header.saveVersion,
    ui: sectionOrNull(sections["ui"]),
    profile: sectionOrNull(sections["profile"]),
  });
}
