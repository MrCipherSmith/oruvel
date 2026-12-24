// 32-bit FNV-1a over raw bytes: the checksum of containers and the `payloadHash` of save
// envelopes. It guards against truncation and storage damage; it is not a security
// measure (a save file is the player's own data).
const FNV_OFFSET = 0x811c9dc5 | 0;
const FNV_PRIME = 0x01000193;

/** Hash of `bytes[start .. end)` as an unsigned 32-bit integer. */
export function hashBytes(bytes: Uint8Array, start = 0, end = bytes.length): number {
  let h = FNV_OFFSET;
  for (let i = start; i < end; i++) h = Math.imul(h ^ (bytes[i] as number), FNV_PRIME);
  return h >>> 0;
}
