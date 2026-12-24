// Payload compression (SAV-M14): gzip through the platform's CompressionStream when the
// platform has one, else the payload is stored raw. Which of the two happened is recorded
// in the envelope as `payloadEncoding`. The platform is reached through a small port so
// that tests and other shells can supply or withhold it.
import { describeError, fail, ok } from "./result";
import type { SaveResult } from "./result";

export const PAYLOAD_ENCODINGS = ["gzip", "none"] as const;
export type PayloadEncoding = (typeof PAYLOAD_ENCODINGS)[number];

/** The compression port. `null` in its place means "this platform has none". */
export interface Compression {
  compress(bytes: Uint8Array): Promise<SaveResult<Uint8Array>>;
  /**
   * Inflates `bytes`. Stops as soon as the output passes `maxBytes` (a guard against
   * files that unfold to an enormous size) and fails with `save.unsupported.tooLarge`;
   * damaged or cut-off input fails with `save.corrupt.badPayload`.
   */
  decompress(bytes: Uint8Array, maxBytes: number): Promise<SaveResult<Uint8Array>>;
}

type StreamPair = { readonly readable: ReadableStream<Uint8Array>; readonly writable: WritableStream<BufferSource> };

/** The globals this module looks for. */
export interface CompressionScope {
  readonly CompressionStream?: new (format: "gzip") => StreamPair;
  readonly DecompressionStream?: new (format: "gzip") => StreamPair;
}

async function pump(pair: StreamPair, input: Uint8Array, maxBytes: number): Promise<Uint8Array | null> {
  const writer = pair.writable.getWriter();
  // A failure on the writing side also fails the reading side, which is where it is
  // reported; this handler only keeps the same failure from surfacing a second time.
  const written = writer.write(input as Uint8Array<ArrayBuffer>).then(() => writer.close()).catch(() => undefined);
  const reader = pair.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      await written;
      return null;
    }
    chunks.push(value);
  }
  await written;
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

/**
 * The platform's gzip, or null when CompressionStream or DecompressionStream is missing.
 * Both are required: a build that could write gzip saves but not read them is no use.
 */
export function detectCompression(scope: CompressionScope = globalThis as CompressionScope): Compression | null {
  const Deflate = scope.CompressionStream;
  const Inflate = scope.DecompressionStream;
  if (typeof Deflate !== "function" || typeof Inflate !== "function") return null;
  return {
    async compress(bytes) {
      try {
        const out = await pump(new Deflate("gzip"), bytes, Number.MAX_SAFE_INTEGER);
        return out === null ? fail("save.unsupported.tooLarge", "compressed output") : ok(out);
      } catch (error) {
        return fail("save.unsupported.noCompression", describeError(error));
      }
    },
    async decompress(bytes, maxBytes) {
      try {
        const out = await pump(new Inflate("gzip"), bytes, maxBytes);
        return out === null ? fail("save.unsupported.tooLarge", `inflates past ${String(maxBytes)} bytes`) : ok(out);
      } catch (error) {
        return fail("save.corrupt.badPayload", describeError(error));
      }
    },
  };
}
