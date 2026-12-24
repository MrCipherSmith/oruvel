// SaveDoc <-> container bytes. The codec does not know the shape of a SaveDoc: it carries
// any tree of plain objects, arrays, strings, finite numbers, booleans, nulls and integer
// typed arrays. The tree goes into the container header as JSON with a `null` standing in
// each typed array's place (so key order survives); each typed array becomes one section
// named by its path in the tree, written as a JSON Pointer ("/grid/layers/terrain").
import { DEFAULT_CONTAINER_LIMITS, MAX_JSON_DEPTH, isForbiddenKey, packContainer, sectionTypeOf, unpackContainer } from "./container";
import type { ContainerLimits, JsonValue, SectionInput } from "./container";
import { fail, ok } from "./result";
import type { SaveFailure, SaveResult } from "./result";

const DOC_KIND = "savedoc";

function pointerOf(path: readonly string[]): string {
  let out = "";
  for (const part of path) out += `/${part.replaceAll("~", "~0").replaceAll("/", "~1")}`;
  return out;
}

/** The parts of a pointer, or null when it is not one this codec writes. */
function partsOf(pointer: string): string[] | null {
  if (!pointer.startsWith("/")) return null;
  const parts = pointer.slice(1).split("/");
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i] as string;
    if (/~(?![01])/.test(part)) return null;
    parts[i] = part.replaceAll("~1", "/").replaceAll("~0", "~");
  }
  return parts;
}

interface EncodeState {
  readonly sections: SectionInput[];
  problem: SaveFailure | null;
}

function toJsonTree(value: unknown, path: string[], state: EncodeState): JsonValue {
  const refuse = (what: string): null => {
    state.problem ??= fail("save.unsupported.notEncodable", `${pointerOf(path) || "/"}: ${what}`);
    return null;
  };
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : refuse("not a finite number");
  if (typeof value !== "object") return refuse(`a ${typeof value}`);
  if (ArrayBuffer.isView(value)) {
    if (sectionTypeOf(value) === null) return refuse("unsupported typed array");
    if (path.length === 0) return refuse("the document itself is a typed array");
    state.sections.push({ name: pointerOf(path), data: value as SectionInput["data"] });
    return null;
  }
  if (path.length >= MAX_JSON_DEPTH) return refuse("nested too deeply");
  if (Array.isArray(value)) {
    const out: JsonValue[] = [];
    for (let i = 0; i < value.length; i++) {
      path.push(String(i));
      out.push(toJsonTree(value[i], path, state));
      path.pop();
    }
    return out;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return refuse("not a plain object");
  const out: { [key: string]: JsonValue } = {};
  for (const key of Object.keys(value)) {
    const child = (value as Record<string, unknown>)[key];
    if (child === undefined) continue; // as JSON does
    if (isForbiddenKey(key)) return refuse(`key ${key}`);
    path.push(key);
    out[key] = toJsonTree(child, path, state);
    path.pop();
  }
  return out;
}

/** Encodes a document tree into container bytes (the uncompressed save payload). */
export function encodeDoc(doc: unknown, limits: ContainerLimits = DEFAULT_CONTAINER_LIMITS): SaveResult<Uint8Array> {
  if (typeof doc !== "object" || doc === null || Array.isArray(doc) || ArrayBuffer.isView(doc)) {
    return fail("save.unsupported.notEncodable", "the document must be a plain object");
  }
  const state: EncodeState = { sections: [], problem: null };
  const tree = toJsonTree(doc, [], state);
  if (state.problem !== null) return state.problem;
  return packContainer({ kind: DOC_KIND, doc: tree }, state.sections, limits);
}

export interface DecodedDoc {
  /** The tree with its typed arrays back in place. Its shape is NOT checked here. */
  readonly doc: Record<string, unknown>;
  /** Checksum of the payload container, verified against its bytes. */
  readonly checksum: number;
}

function isArrayIndex(part: string, length: number): boolean {
  if (!/^(0|[1-9][0-9]{0,9})$/.test(part)) return false;
  return Number(part) < length;
}

/** Decodes payload bytes. Never throws; nothing in the bytes is trusted. */
export function decodeDoc(bytes: Uint8Array, limits: ContainerLimits = DEFAULT_CONTAINER_LIMITS): SaveResult<DecodedDoc> {
  const unpacked = unpackContainer(bytes, limits);
  if (!unpacked.ok) return unpacked;
  const { meta, sections, checksum } = unpacked.value;
  if (typeof meta !== "object" || meta === null || Array.isArray(meta) || meta["kind"] !== DOC_KIND) {
    return fail("save.corrupt.badDocument", "not a save document");
  }
  const root = meta["doc"];
  if (typeof root !== "object" || root === null || Array.isArray(root)) return fail("save.corrupt.badDocument", "document root");

  for (const section of sections) {
    const parts = partsOf(section.name);
    if (parts === null) return fail("save.corrupt.badSection", `section name ${section.name}`);
    let node: unknown = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i] as string;
      const last = i === parts.length - 1;
      let holder: Record<string, unknown>;
      if (Array.isArray(node)) {
        if (!isArrayIndex(part, node.length)) return fail("save.corrupt.badSection", `section ${section.name}: no such index`);
        holder = node as unknown as Record<string, unknown>;
      } else if (typeof node === "object" && node !== null && !ArrayBuffer.isView(node)) {
        if (isForbiddenKey(part) || !Object.hasOwn(node, part)) return fail("save.corrupt.badSection", `section ${section.name}: no such key`);
        holder = node as Record<string, unknown>;
      } else {
        return fail("save.corrupt.badSection", `section ${section.name}: path leaves the tree`);
      }
      if (!last) {
        node = holder[part];
      } else {
        // Only the placeholder written by the encoder may be filled, and only once.
        if (holder[part] !== null) return fail("save.corrupt.badSection", `section ${section.name}: place is taken`);
        holder[part] = section.data;
      }
    }
  }
  return ok({ doc: root as Record<string, unknown>, checksum });
}
