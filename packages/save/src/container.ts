// The binary container of this project (architecture.md, "Saves: Encoding"): a JSON header
// that describes sections (name, element type, byte offset, byte length) followed by the
// raw bytes of typed arrays, little-endian, and a closing checksum. Save payloads and
// exported save files use it; the map codec reuses it (M1-08).
//
//   offset 0   4 bytes   magic "RCB1"
//   offset 4   u32 LE    headerLength: bytes of the JSON header, padding spaces included
//   offset 8   header    UTF-8 JSON { dataLength, sections: [{ name, type, offset, length }], meta }
//                        padded with spaces so that the data starts on a multiple of 8
//   then       data      dataLength bytes; every section starts on a multiple of 8
//   then       u32 LE    checksum: FNV-1a of every byte before it
//
// Reading trusts nothing (SAV-M12): every length is checked against the bytes actually
// present and against caps before anything is allocated, and a failure is a typed result.
import type { IntArray } from "@rc/sim-core";
import { hashBytes } from "./hash";
import { describeError, fail, ok } from "./result";
import type { SaveResult } from "./result";

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

/** Element types a section may have. */
export const SECTION_TYPES = ["u8", "u16", "i16", "i32", "u32"] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export interface SectionInput {
  readonly name: string;
  readonly data: IntArray;
}

export interface Section {
  readonly name: string;
  readonly type: SectionType;
  /** A copy: it does not share memory with the bytes it was read from. */
  readonly data: IntArray;
}

export interface Container {
  readonly meta: JsonValue;
  readonly sections: readonly Section[];
  /** The checksum stored in the container, already verified against its bytes. */
  readonly checksum: number;
}

export interface ContainerLimits {
  /** Largest whole container accepted, in bytes. */
  readonly maxBytes: number;
  /** Largest JSON header accepted, in bytes. */
  readonly maxHeaderBytes: number;
  /** Largest number of sections accepted. */
  readonly maxSections: number;
}

export const DEFAULT_CONTAINER_LIMITS: ContainerLimits = {
  maxBytes: 128 * 1024 * 1024,
  maxHeaderBytes: 4 * 1024 * 1024,
  maxSections: 4096,
};

const MAGIC = [0x52, 0x43, 0x42, 0x31] as const; // "RCB1"
const PREFIX_BYTES = 8;
const CHECKSUM_BYTES = 4;
const ALIGN = 8;
const MAX_NAME_LENGTH = 512;
/** Deepest nesting of JSON accepted in a header. */
export const MAX_JSON_DEPTH = 48;
/** Object keys that are never accepted from a file (SAV-M12: no prototype-polluting merges). */
const FORBIDDEN_KEYS: readonly string[] = ["__proto__", "constructor", "prototype"];

const TAG_TO_TYPE: Readonly<Record<string, SectionType>> = {
  "[object Uint8Array]": "u8",
  "[object Uint16Array]": "u16",
  "[object Int16Array]": "i16",
  "[object Int32Array]": "i32",
  "[object Uint32Array]": "u32",
};
const BYTES_PER_ELEMENT: Readonly<Record<SectionType, number>> = { u8: 1, u16: 2, i16: 2, i32: 4, u32: 4 };

/** The section type of a typed array, or null when the container cannot carry it. */
export function sectionTypeOf(value: unknown): SectionType | null {
  return TAG_TO_TYPE[Object.prototype.toString.call(value)] ?? null;
}

export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEYS.includes(key);
}

function littleEndianHost(): boolean {
  return new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
}

function alignUp(n: number): number {
  return Math.ceil(n / ALIGN) * ALIGN;
}

function makeArray(type: SectionType, buffer: ArrayBuffer): IntArray {
  switch (type) {
    case "u8": return new Uint8Array(buffer);
    case "u16": return new Uint16Array(buffer);
    case "i16": return new Int16Array(buffer);
    case "i32": return new Int32Array(buffer);
    case "u32": return new Uint32Array(buffer);
  }
}

/**
 * True when a parsed JSON value is safe to hand on: no forbidden keys and no nesting
 * deeper than MAX_JSON_DEPTH. (JSON.parse itself can only produce plain data.)
 */
export function isSafeJson(value: unknown, depth = 0): value is JsonValue {
  if (value === null) return true;
  switch (typeof value) {
    case "string": case "boolean": return true;
    case "number": return Number.isFinite(value);
    case "object": break;
    default: return false;
  }
  if (depth >= MAX_JSON_DEPTH) return false;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) if (!isSafeJson(value[i], depth + 1)) return false;
    return true;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  for (const key of Object.keys(value)) {
    if (isForbiddenKey(key)) return false;
    if (!isSafeJson((value as Record<string, unknown>)[key], depth + 1)) return false;
  }
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** The checksum a container carries in its last four bytes (not verified here). */
export function storedChecksum(container: Uint8Array): number {
  if (container.byteLength < CHECKSUM_BYTES) return 0;
  return new DataView(container.buffer, container.byteOffset, container.byteLength).getUint32(container.byteLength - CHECKSUM_BYTES, true);
}

/** Builds a container. Fails only for programmer errors (unsupported array type, sizes over the limits). */
export function packContainer(
  meta: JsonValue,
  sections: readonly SectionInput[],
  limits: ContainerLimits = DEFAULT_CONTAINER_LIMITS,
): SaveResult<Uint8Array> {
  if (!littleEndianHost()) return fail("save.unsupported.byteOrder", "big-endian host");
  if (sections.length > limits.maxSections) return fail("save.unsupported.tooLarge", "too many sections");
  if (!isSafeJson(meta)) return fail("save.unsupported.notEncodable", "container meta is not plain JSON");
  const table: { name: string; type: SectionType; offset: number; length: number }[] = [];
  let dataLength = 0;
  for (const section of sections) {
    const type = sectionTypeOf(section.data);
    if (type === null) return fail("save.unsupported.notEncodable", `section ${section.name}: unsupported array type`);
    if (section.name.length > MAX_NAME_LENGTH) return fail("save.unsupported.notEncodable", "section name too long");
    const offset = alignUp(dataLength);
    table.push({ name: section.name, type, offset, length: section.data.byteLength });
    dataLength = offset + section.data.byteLength;
  }
  let headerText: string;
  try {
    headerText = JSON.stringify({ dataLength, sections: table, meta });
  } catch (error) {
    return fail("save.unsupported.notEncodable", describeError(error));
  }
  const headerBytes = new TextEncoder().encode(headerText);
  const headerLength = alignUp(PREFIX_BYTES + headerBytes.length) - PREFIX_BYTES;
  if (headerLength > limits.maxHeaderBytes) return fail("save.unsupported.tooLarge", "header over the limit");
  const total = PREFIX_BYTES + headerLength + dataLength + CHECKSUM_BYTES;
  if (total > limits.maxBytes) return fail("save.unsupported.tooLarge", "container over the limit");

  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  out.set(MAGIC, 0);
  view.setUint32(4, headerLength, true);
  out.set(headerBytes, PREFIX_BYTES);
  out.fill(0x20, PREFIX_BYTES + headerBytes.length, PREFIX_BYTES + headerLength);
  const dataStart = PREFIX_BYTES + headerLength;
  sections.forEach((section, i) => {
    const { data } = section;
    out.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), dataStart + (table[i]?.offset ?? 0));
  });
  view.setUint32(total - CHECKSUM_BYTES, hashBytes(out, 0, total - CHECKSUM_BYTES), true);
  return ok(out);
}

/** Reads a container. Never throws: every problem is a typed failure. */
export function unpackContainer(
  bytes: Uint8Array,
  limits: ContainerLimits = DEFAULT_CONTAINER_LIMITS,
): SaveResult<Container> {
  if (!littleEndianHost()) return fail("save.unsupported.byteOrder", "big-endian host");
  const total = bytes.byteLength;
  if (total > limits.maxBytes) return fail("save.unsupported.tooLarge", `container of ${String(total)} bytes`);
  if (total < PREFIX_BYTES + CHECKSUM_BYTES) return fail("save.corrupt.truncated", "shorter than the fixed parts");
  for (let i = 0; i < MAGIC.length; i++) {
    if (bytes[i] !== MAGIC[i]) return fail("save.corrupt.badMagic", "not a container");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, total);
  const headerLength = view.getUint32(4, true);
  if (headerLength > limits.maxHeaderBytes) return fail("save.unsupported.tooLarge", "header over the limit");
  if (headerLength > total - PREFIX_BYTES - CHECKSUM_BYTES) return fail("save.corrupt.truncated", "header runs past the end");

  let header: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(PREFIX_BYTES, PREFIX_BYTES + headerLength));
    header = JSON.parse(text) as unknown;
  } catch (error) {
    return fail("save.corrupt.badHeader", describeError(error));
  }
  if (!isRecord(header) || !isSafeJson(header)) return fail("save.corrupt.badHeader", "header is not a plain object");
  const dataLength = header["dataLength"];
  const table = header["sections"];
  const meta = header["meta"];
  if (!isCount(dataLength) || !Array.isArray(table) || meta === undefined) return fail("save.corrupt.badHeader", "header fields");
  const expected = PREFIX_BYTES + headerLength + dataLength + CHECKSUM_BYTES;
  if (expected > total) return fail("save.corrupt.truncated", `${String(total)} bytes of ${String(expected)}`);
  if (expected < total) return fail("save.corrupt.badHeader", "bytes after the end");
  // Lengths agree with the bytes present; now the checksum, before any section is read.
  const checksum = view.getUint32(total - CHECKSUM_BYTES, true);
  if (hashBytes(bytes, 0, total - CHECKSUM_BYTES) !== checksum) return fail("save.corrupt.badChecksum", "checksum differs");

  if (table.length > limits.maxSections) return fail("save.unsupported.tooLarge", "too many sections");
  const dataStart = PREFIX_BYTES + headerLength;
  const sections: Section[] = [];
  let previousEnd = 0;
  for (let i = 0; i < table.length; i++) {
    const entry: unknown = table[i];
    if (!isRecord(entry)) return fail("save.corrupt.badSection", `section ${String(i)}`);
    const { name, type, offset, length } = entry;
    if (typeof name !== "string" || name.length > MAX_NAME_LENGTH) return fail("save.corrupt.badSection", `section ${String(i)} name`);
    if (typeof type !== "string" || !(SECTION_TYPES as readonly string[]).includes(type)) {
      return fail("save.corrupt.badSection", `section ${name} type`);
    }
    const sectionType = type as SectionType;
    // Sections lie in order and never overlap, so the copies made below cannot add up to
    // more than the data that is present.
    if (!isCount(offset) || !isCount(length) || offset < previousEnd || offset > dataLength || length > dataLength - offset) {
      return fail("save.corrupt.badSection", `section ${name} bounds`);
    }
    if (length % BYTES_PER_ELEMENT[sectionType] !== 0) return fail("save.corrupt.badSection", `section ${name} length`);
    previousEnd = offset + length;
    // Not `bytes.slice`: on a Node Buffer that returns a view, not a copy.
    const copy = new Uint8Array(length);
    copy.set(bytes.subarray(dataStart + offset, dataStart + offset + length));
    sections.push({ name, type: sectionType, data: makeArray(sectionType, copy.buffer) });
  }
  return ok({ meta: meta as JsonValue, sections, checksum });
}
