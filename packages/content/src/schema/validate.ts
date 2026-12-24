// Small hand-written validators for raw content documents. Content errors are developer
// errors (bad data files), so they throw; they never reach a player.

export class ContentError extends Error {
  readonly path: string;
  constructor(path: string, problem: string) {
    super(`content: ${path}: ${problem}`);
    this.name = "ContentError";
    this.path = path;
  }
}

export type RawObject = Readonly<Record<string, unknown>>;

const ID_PATTERN = /^[a-z][a-z0-9_]*$/;
const TEXT_KEY_PATTERN = /^[a-z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;

export function asObject(value: unknown, path: string): RawObject {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ContentError(path, "expected an object");
  }
  return value as RawObject;
}

export function asArray(value: unknown, path: string, minLength: number): readonly unknown[] {
  if (!Array.isArray(value)) throw new ContentError(path, "expected an array");
  if (value.length < minLength) {
    throw new ContentError(path, `expected at least ${String(minLength)} entries`);
  }
  return value as readonly unknown[];
}

export function asInt(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new ContentError(path, "expected an integer");
  }
  if (value < min || value > max) {
    throw new ContentError(path, `expected a value from ${String(min)} to ${String(max)}`);
  }
  return value;
}

export function asBool(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new ContentError(path, "expected true or false");
  return value;
}

export function asId(value: unknown, path: string): string {
  if (typeof value !== "string" || !ID_PATTERN.test(value)) {
    throw new ContentError(path, "expected an id (lower-case letters, digits, underscore)");
  }
  return value;
}

export function asTextKey(value: unknown, path: string): string {
  if (typeof value !== "string" || !TEXT_KEY_PATTERN.test(value)) {
    throw new ContentError(path, "expected a text key such as \"group.name\"");
  }
  return value;
}

/** Every data file starts with a "_note" saying how its starting values were chosen (FR-ORG-03). */
export function requireNote(doc: RawObject, path: string): void {
  const note = doc["_note"];
  if (typeof note !== "string" || note.trim().length === 0) {
    throw new ContentError(`${path}._note`, "every data file needs a note on how its values were derived");
  }
}

/** Throws when two entries of one table share an id. */
export function requireUniqueIds(ids: readonly string[], path: string): void {
  for (let i = 0; i < ids.length; i++) {
    for (let j = 0; j < i; j++) {
      if (ids[i] === ids[j]) throw new ContentError(path, `duplicate id "${String(ids[i])}"`);
    }
  }
}

/** An integer, or `absent` when the key is not in the file. */
export function optInt(value: unknown, path: string, min: number, max: number, absent: number): number {
  return value === undefined ? absent : asInt(value, path, min, max);
}

/** true or false, or `absent` when the key is not in the file. */
export function optBool(value: unknown, path: string, absent: boolean): boolean {
  return value === undefined ? absent : asBool(value, path);
}

/** One of a closed list of words. */
export function asEnum<T extends string>(value: unknown, path: string, allowed: readonly T[]): T {
  for (const option of allowed) {
    if (value === option) return option;
  }
  throw new ContentError(path, `expected one of: ${allowed.join(", ")}`);
}

/** A list of words from a closed list, without repeats. */
export function asEnumList<T extends string>(value: unknown, path: string, allowed: readonly T[], minLength: number): T[] {
  const list = asArray(value, path, minLength).map((entry, i) => asEnum(entry, `${path}[${String(i)}]`, allowed));
  requireUniqueIds(list, path);
  return list;
}

/**
 * Resolves a cross-reference: the index of the entry of `table` whose id is `value`.
 * Throws with the path and the missing id when there is none.
 */
export function refIndex(table: readonly { readonly id: string }[], value: unknown, path: string, what: string): number {
  const id = asId(value, path);
  for (let i = 0; i < table.length; i++) {
    if (table[i]?.id === id) return i;
  }
  throw new ContentError(path, `unknown ${what} "${id}"`);
}

/** A list of cross-references without repeats, as indices in file order. */
export function refIndices(
  table: readonly { readonly id: string }[], value: unknown, path: string, what: string, minLength: number,
): number[] {
  const entries = asArray(value, path, minLength);
  const indices = entries.map((entry, i) => refIndex(table, entry, `${path}[${String(i)}]`, what));
  for (let i = 0; i < indices.length; i++) {
    for (let j = 0; j < i; j++) {
      if (indices[i] === indices[j]) throw new ContentError(path, `"${String(table[indices[i] as number]?.id)}" is listed twice`);
    }
  }
  return indices;
}

/**
 * Throws when a record has a key the schema does not know. Optional values have defaults,
 * so without this a misspelt key would be read as "not given" and pass unnoticed.
 */
export function rejectUnknownKeys(doc: RawObject, path: string, known: readonly string[]): void {
  for (const key of Object.keys(doc)) {
    if (!known.includes(key)) throw new ContentError(`${path}.${key}`, "unknown key");
  }
}
