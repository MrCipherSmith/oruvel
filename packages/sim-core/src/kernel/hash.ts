// 32-bit FNV-1a hashing over a canonical byte stream (SIM-M6, "Hashing" in architecture.md).
// The hash is fed value by value in a fixed order; multi-byte values are always fed low
// byte first, whatever the byte order of the machine, so every engine and any later port
// gets the same number.
const FNV_OFFSET = 0x811c9dc5 | 0;
const FNV_PRIME = 0x01000193;

/** A typed array of integers, as used for all simulation state. */
export type IntArray = Uint8Array | Uint16Array | Int16Array | Int32Array | Uint32Array;

/** Starting value of a hash. Hash values in flight are signed 32-bit integers. */
export function hashInit(): number {
  return FNV_OFFSET;
}

export function hashByte(h: number, byte: number): number {
  return Math.imul(h ^ (byte & 0xff), FNV_PRIME);
}

/** Feeds a 32-bit integer (signed or unsigned), low byte first. */
export function hashInt(h: number, value: number): number {
  h = Math.imul(h ^ (value & 0xff), FNV_PRIME);
  h = Math.imul(h ^ ((value >>> 8) & 0xff), FNV_PRIME);
  h = Math.imul(h ^ ((value >>> 16) & 0xff), FNV_PRIME);
  return Math.imul(h ^ (value >>> 24), FNV_PRIME);
}

/** Feeds the first `length` elements of a typed array, each at its own element width. */
export function hashArray(h: number, values: IntArray, length: number): number {
  const width = values.BYTES_PER_ELEMENT;
  h = hashInt(h, length);
  if (width === 1) {
    for (let i = 0; i < length; i++) h = Math.imul(h ^ (values[i] as number), FNV_PRIME);
  } else if (width === 2) {
    for (let i = 0; i < length; i++) {
      const v = values[i] as number;
      h = Math.imul(h ^ (v & 0xff), FNV_PRIME);
      h = Math.imul(h ^ ((v >>> 8) & 0xff), FNV_PRIME);
    }
  } else {
    for (let i = 0; i < length; i++) h = hashInt(h, values[i] as number);
  }
  return h;
}

/** Feeds a string: its length, then each UTF-16 code unit as two bytes. */
export function hashString(h: number, text: string): number {
  h = hashInt(h, text.length);
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    h = Math.imul(h ^ (unit & 0xff), FNV_PRIME);
    h = Math.imul(h ^ (unit >>> 8), FNV_PRIME);
  }
  return h;
}

/** Final form of a hash: an unsigned 32-bit integer. */
export function hashFinish(h: number): number {
  return h >>> 0;
}

/** Hash of one string as an unsigned 32-bit integer (used to derive random stream seeds). */
export function hashOfString(text: string): number {
  return hashFinish(hashString(hashInit(), text));
}
