// Save files (SAV-M9, SAV-M12): an exported save is one container whose header carries the
// envelope metadata (and the optional interface and profile sections) and whose single
// section is the payload exactly as stored. An imported file is untrusted input: it is
// measured against a size cap before anything else, every length in it is checked against
// the bytes present, and whatever is wrong with it comes back as a typed result.
import { isSafeJson, packContainer, unpackContainer } from "./container";
import type { ContainerLimits, JsonObject, JsonValue } from "./container";
import { DEFAULT_SAVE_LIMITS, headerOf, readEnvelopeHeader } from "./envelope";
import type { SaveEnvelope, SaveLimits, SlotKind } from "./envelope";
import { fail, ok } from "./result";
import type { SaveResult } from "./result";

export const SAVE_FILE_EXTENSION = ".rcsave";
export const SAVE_FILE_MIME = "application/octet-stream";

const PAYLOAD_SECTION = "payload";

function fileLimits(limits: SaveLimits): ContainerLimits {
  return { maxBytes: limits.maxFileBytes, maxHeaderBytes: limits.maxHeaderBytes, maxSections: 1 };
}

export interface SaveFileOptions {
  readonly limits?: SaveLimits;
  /** What the file says it is: an export, unless it is the kept save itself (storage-files.ts). */
  readonly slotKind?: SlotKind;
}

/** The bytes of a save file for an envelope. The file is marked as an export. */
export function envelopeToFile(envelope: SaveEnvelope, options: SaveFileOptions = {}): SaveResult<Uint8Array> {
  const { limits = DEFAULT_SAVE_LIMITS, slotKind = "export" } = options;
  const meta: JsonObject = { ...(headerOf(envelope) as unknown as JsonObject), slotKind };
  if (envelope.ui !== undefined) meta["ui"] = envelope.ui;
  if (envelope.profile !== undefined) meta["profile"] = envelope.profile;
  return packContainer(meta, [{ name: PAYLOAD_SECTION, data: new Uint8Array(envelope.payload) }], fileLimits(limits));
}

/** A Blob for a download link or a file picker. */
export function saveFileBlob(fileBytes: Uint8Array): Blob {
  return new Blob([fileBytes as Uint8Array<ArrayBuffer>], { type: SAVE_FILE_MIME });
}

function optionalSection(meta: Record<string, JsonValue>, name: string): JsonObject | undefined {
  const value = meta[name];
  return typeof value === "object" && value !== null && !Array.isArray(value) && isSafeJson(value) ? value : undefined;
}

/**
 * Reads the bytes of a save file into an envelope. This checks the file's own structure
 * (size, lengths, checksum, metadata); `openEnvelope` then checks and decodes the payload.
 * A file that is cut short, altered or not a save file is refused; nothing is thrown.
 */
export function fileToEnvelope(fileBytes: Uint8Array, limits: SaveLimits = DEFAULT_SAVE_LIMITS): SaveResult<SaveEnvelope> {
  if (fileBytes.byteLength > limits.maxFileBytes) {
    return fail("save.unsupported.tooLarge", `file of ${String(fileBytes.byteLength)} bytes, the cap is ${String(limits.maxFileBytes)}`);
  }
  const unpacked = unpackContainer(fileBytes, fileLimits(limits));
  if (!unpacked.ok) return unpacked;
  const { meta, sections } = unpacked.value;
  if (typeof meta !== "object" || meta === null || Array.isArray(meta)) return fail("save.corrupt.badEnvelope", "file header is not an object");
  const header = readEnvelopeHeader(meta, limits);
  if (!header.ok) return header;
  const payload = sections[0];
  if (sections.length !== 1 || payload === undefined || payload.name !== PAYLOAD_SECTION || payload.type !== "u8") {
    return fail("save.corrupt.badSection", "a save file holds exactly one payload section");
  }
  const ui = optionalSection(meta, "ui");
  const profile = optionalSection(meta, "profile");
  return ok({
    ...header.value,
    payload: payload.data.buffer as ArrayBuffer,
    ...(ui === undefined ? {} : { ui }),
    ...(profile === undefined ? {} : { profile }),
  });
}
