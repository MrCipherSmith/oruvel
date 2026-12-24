// The binary container: round trip, and refusal of every kind of damaged or hostile input
// with a typed result (SAV-M12, SEC-M3). Nothing here may throw.
import { describe, expect, it } from "vitest";
import { DEFAULT_CONTAINER_LIMITS, packContainer, unpackContainer } from "./container";
import type { JsonValue } from "./container";
import { decodeDoc, encodeDoc } from "./doc-codec";
import { hashBytes } from "./hash";
import type { SaveResult } from "./result";

function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

/** A container with a correct prefix and checksum around any header text and data: what a hostile file would be. */
function craft(header: unknown, data: Uint8Array = new Uint8Array(0), headerLengthField?: number): Uint8Array {
  const text = typeof header === "string" ? header : JSON.stringify(header);
  const headerBytes = new TextEncoder().encode(text);
  const out = new Uint8Array(8 + headerBytes.length + data.length + 4);
  const view = new DataView(out.buffer);
  out.set([0x52, 0x43, 0x42, 0x31], 0);
  view.setUint32(4, headerLengthField ?? headerBytes.length, true);
  out.set(headerBytes, 8);
  out.set(data, 8 + headerBytes.length);
  view.setUint32(out.length - 4, hashBytes(out, 0, out.length - 4), true);
  return out;
}

const sample = (): Uint8Array => must(packContainer({ note: "valley", n: 3 }, [
  { name: "bytes", data: new Uint8Array([1, 2, 3]) },
  { name: "words", data: new Uint16Array([500, 65535]) },
  { name: "signed-words", data: new Int16Array([-2, 7]) },
  { name: "ints", data: new Int32Array([-1, 123456789]) },
  { name: "unsigned", data: new Uint32Array([0xffffffff]) },
  { name: "empty", data: new Uint8Array(0) },
]));

describe("binary container", () => {
  it("round-trips the meta value and every section type", () => {
    const bytes = sample();
    const { meta, sections, checksum } = must(unpackContainer(bytes));
    expect(meta).toEqual({ note: "valley", n: 3 });
    expect(sections.map((s) => [s.name, s.type])).toEqual([
      ["bytes", "u8"], ["words", "u16"], ["signed-words", "i16"], ["ints", "i32"], ["unsigned", "u32"], ["empty", "u8"],
    ]);
    expect(sections[0]?.data).toEqual(new Uint8Array([1, 2, 3]));
    expect(sections[1]?.data).toEqual(new Uint16Array([500, 65535]));
    expect(sections[2]?.data).toEqual(new Int16Array([-2, 7]));
    expect(sections[3]?.data).toEqual(new Int32Array([-1, 123456789]));
    expect(sections[4]?.data).toEqual(new Uint32Array([0xffffffff]));
    expect(sections[5]?.data.length).toBe(0);
    expect(checksum).toBe(hashBytes(bytes, 0, bytes.length - 4));
  });

  it("stores multi-byte values low byte first and starts every section on a multiple of 8", () => {
    const bytes = must(packContainer(null, [
      { name: "a", data: new Uint8Array([9]) },
      { name: "b", data: new Uint32Array([0x04030201]) },
    ]));
    const headerLength = new DataView(bytes.buffer).getUint32(4, true);
    const dataStart = 8 + headerLength;
    expect(dataStart % 8).toBe(0);
    expect(Array.from(bytes.subarray(dataStart, dataStart + 12))).toEqual([9, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4]);
  });

  it("hands out copies: changing the source bytes afterwards changes nothing that was read", () => {
    const bytes = sample();
    const { sections } = must(unpackContainer(bytes));
    bytes.fill(0);
    expect(sections[3]?.data).toEqual(new Int32Array([-1, 123456789]));
  });

  it("reads from a view into a larger buffer (as a Node Buffer or a file slice is)", () => {
    const bytes = sample();
    const padded = new Uint8Array(bytes.length + 24);
    padded.set(bytes, 16);
    const view = padded.subarray(16, 16 + bytes.length);
    expect(must(unpackContainer(view)).sections[1]?.data).toEqual(new Uint16Array([500, 65535]));
  });

  it("refuses a container cut short at any length, with a typed result", () => {
    const bytes = sample();
    for (let length = 0; length < bytes.length; length++) {
      const result = unpackContainer(bytes.subarray(0, length));
      expect(result.ok, `cut at ${String(length)}`).toBe(false);
      if (!result.ok) expect(result.kind, `cut at ${String(length)}`).toBe("corrupt");
    }
  });

  it("refuses a container with any single bit changed", () => {
    const bytes = sample();
    for (let at = 0; at < bytes.length; at++) {
      const damaged = bytes.slice();
      damaged[at] = (damaged[at] as number) ^ (1 << (at % 8));
      expect(unpackContainer(damaged).ok, `bit flipped in byte ${String(at)}`).toBe(false);
    }
  });

  it("refuses bytes after the end and anything that is not a container", () => {
    const bytes = sample();
    const longer = new Uint8Array(bytes.length + 1);
    longer.set(bytes);
    expect(unpackContainer(longer).ok).toBe(false);
    expect(reason(unpackContainer(new TextEncoder().encode("this is not a save file at all")))).toBe("save.corrupt.badMagic");
    expect(reason(unpackContainer(new Uint8Array(0)))).toBe("save.corrupt.truncated");
  });

  it("checks every length in the header against the bytes that are present", () => {
    const data = new Uint8Array(16);
    const table = (sections: unknown, dataLength: unknown = 16): Uint8Array => craft({ dataLength, sections, meta: null }, data);
    const one = (entry: Record<string, unknown>): string => reason(unpackContainer(table([{ name: "s", type: "u8", offset: 0, length: 4, ...entry }])));

    expect(one({})).toBe("ok");
    expect(one({ offset: 13, length: 4 })).toBe("save.corrupt.badSection"); // runs past the data
    expect(one({ offset: 17, length: 0 })).toBe("save.corrupt.badSection");
    expect(one({ length: 0xffffffff })).toBe("save.corrupt.badSection");
    expect(one({ length: Number.MAX_SAFE_INTEGER })).toBe("save.corrupt.badSection");
    expect(one({ offset: -1 })).toBe("save.corrupt.badSection");
    expect(one({ length: -4 })).toBe("save.corrupt.badSection");
    expect(one({ length: 2.5 })).toBe("save.corrupt.badSection");
    expect(one({ offset: "0" })).toBe("save.corrupt.badSection");
    expect(one({ type: "f64" })).toBe("save.corrupt.badSection");
    expect(one({ type: "u32", length: 6 })).toBe("save.corrupt.badSection"); // not whole elements
    expect(one({ name: 5 })).toBe("save.corrupt.badSection");
    expect(one({ name: "n".repeat(600) })).toBe("save.corrupt.badSection");
    expect(reason(unpackContainer(table([null])))).toBe("save.corrupt.badSection");
    // Two sections over the same bytes: the copies could add up to more than the file holds.
    expect(reason(unpackContainer(table([
      { name: "a", type: "u8", offset: 0, length: 16 },
      { name: "b", type: "u8", offset: 0, length: 16 },
    ])))).toBe("save.corrupt.badSection");

    expect(reason(unpackContainer(table([], 17)))).toBe("save.corrupt.truncated"); // claims more data than present
    expect(reason(unpackContainer(table([], 15)))).toBe("save.corrupt.badHeader"); // claims less
    expect(reason(unpackContainer(table([], -16)))).toBe("save.corrupt.badHeader");
    expect(reason(unpackContainer(table("none")))).toBe("save.corrupt.badHeader");
    expect(reason(unpackContainer(craft({ dataLength: 0, sections: [] })))).toBe("save.corrupt.badHeader"); // no meta
    expect(reason(unpackContainer(craft("[1,2,3]")))).toBe("save.corrupt.badHeader");
    expect(reason(unpackContainer(craft("{ not json")))).toBe("save.corrupt.badHeader");
    // A header length field that points past the end of the file.
    expect(reason(unpackContainer(craft({ dataLength: 0, sections: [], meta: null }, new Uint8Array(0), 5000)))).toBe("save.corrupt.truncated");
  });

  it("refuses headers that are not valid UTF-8, are nested absurdly deep, or carry prototype keys", () => {
    const broken = craft({ dataLength: 0, sections: [], meta: "ab" });
    const at = new TextDecoder().decode(broken).indexOf("ab");
    broken[at] = 0xff;
    new DataView(broken.buffer).setUint32(broken.length - 4, hashBytes(broken, 0, broken.length - 4), true);
    expect(reason(unpackContainer(broken))).toBe("save.corrupt.badHeader");

    const deep = `{"dataLength":0,"sections":[],"meta":${"[".repeat(200)}${"]".repeat(200)}}`;
    expect(reason(unpackContainer(craft(deep)))).toBe("save.corrupt.badHeader");
    const veryDeep = `{"dataLength":0,"sections":[],"meta":${"[".repeat(200000)}${"]".repeat(200000)}}`;
    expect(reason(unpackContainer(craft(veryDeep)))).toBe("save.corrupt.badHeader");

    for (const key of ["__proto__", "constructor", "prototype"]) {
      const text = `{"dataLength":0,"sections":[],"meta":{"a":{"${key}":{"polluted":true}}}}`;
      expect(reason(unpackContainer(craft(text))), key).toBe("save.corrupt.badHeader");
    }
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });

  it("applies the size caps before reading", () => {
    const bytes = sample();
    const tight = { ...DEFAULT_CONTAINER_LIMITS, maxBytes: bytes.length - 1 };
    expect(reason(unpackContainer(bytes, tight))).toBe("save.unsupported.tooLarge");
    expect(reason(unpackContainer(bytes, { ...DEFAULT_CONTAINER_LIMITS, maxHeaderBytes: 16 }))).toBe("save.unsupported.tooLarge");
    expect(reason(unpackContainer(bytes, { ...DEFAULT_CONTAINER_LIMITS, maxSections: 5 }))).toBe("save.unsupported.tooLarge");
    expect(reason(packContainer(null, [{ name: "a", data: new Uint8Array(64) }], { ...DEFAULT_CONTAINER_LIMITS, maxBytes: 64 }))).toBe("save.unsupported.tooLarge");
  });

  it("refuses to write what it could not read back", () => {
    expect(reason(packContainer(null, [{ name: "f", data: new Float32Array(2) as unknown as Uint8Array }]))).toBe("save.unsupported.notEncodable");
    expect(reason(packContainer({ bad: Number.NaN } as unknown as JsonValue, []))).toBe("save.unsupported.notEncodable");
  });
});

describe("document codec", () => {
  const tree = (): Record<string, unknown> => ({
    saveVersion: 1,
    name: "a/b~c",
    nothing: null,
    flags: [true, false],
    grid: { width: 2, layers: { terrain: new Uint8Array([1, 2, 3, 4]), occupant: new Int32Array([-1, -1, 7, 7]) } },
    "odd/key~name": { rng: new Uint32Array([1, 2, 3, 4]) },
    list: [{ column: new Uint16Array([9]) }, new Int16Array([-5])],
    after: "last",
  });

  it("round-trips a tree of plain data and typed arrays, keeping key order", () => {
    const bytes = must(encodeDoc(tree()));
    const { doc } = must(decodeDoc(bytes));
    expect(doc).toEqual(tree());
    expect(Object.keys(doc)).toEqual(Object.keys(tree()));
    expect(Object.keys((doc["grid"] as { layers: object }).layers)).toEqual(["terrain", "occupant"]);
    expect((doc["grid"] as { layers: Record<string, unknown> }).layers["occupant"]).toBeInstanceOf(Int32Array);
  });

  it("drops undefined properties as JSON does and refuses what it cannot carry", () => {
    const { doc } = must(decodeDoc(must(encodeDoc({ a: 1, b: undefined }))));
    expect(doc).toEqual({ a: 1 });
    for (const bad of [
      { n: Number.NaN }, { n: Number.POSITIVE_INFINITY }, { f: () => 0 }, { b: 10n }, { d: new Date(0) }, { m: new Map() },
      { f: new Float64Array(1) }, { list: [undefined] }, JSON.parse('{"__proto__": {"x": 1}}') as object,
    ]) {
      expect(reason(encodeDoc(bad))).toBe("save.unsupported.notEncodable");
    }
    expect(reason(encodeDoc(new Uint8Array(4)))).toBe("save.unsupported.notEncodable");
    expect(reason(encodeDoc([1, 2]))).toBe("save.unsupported.notEncodable");
    expect(reason(encodeDoc(null))).toBe("save.unsupported.notEncodable");
  });

  it("refuses sections that point outside the tree, at a taken place, or twice at the same place", () => {
    const withSections = (names: string[], doc: unknown = { a: null, list: [null], b: { c: null }, taken: 5 }): string =>
      reason(decodeDoc(must(packContainer({ kind: "savedoc", doc: doc as JsonValue }, names.map((name) => ({ name, data: new Uint8Array(2) }))))));
    expect(withSections(["/a", "/list/0", "/b/c"])).toBe("ok");
    expect(withSections(["/missing"])).toBe("save.corrupt.badSection");
    expect(withSections(["/taken"])).toBe("save.corrupt.badSection");
    expect(withSections(["/a", "/a"])).toBe("save.corrupt.badSection");
    expect(withSections(["/list/1"])).toBe("save.corrupt.badSection");
    expect(withSections(["/list/-1"])).toBe("save.corrupt.badSection");
    expect(withSections(["/list/length"])).toBe("save.corrupt.badSection");
    expect(withSections(["/a/deeper"])).toBe("save.corrupt.badSection");
    expect(withSections(["/b/c/d"])).toBe("save.corrupt.badSection");
    expect(withSections(["a"])).toBe("save.corrupt.badSection");
    expect(withSections([""])).toBe("save.corrupt.badSection");
    expect(withSections(["/b/~2"])).toBe("save.corrupt.badSection");
    expect(withSections(["/__proto__"])).toBe("save.corrupt.badSection");
    expect(withSections(["/b/constructor"])).toBe("save.corrupt.badSection");
    expect(withSections(["/toString"])).toBe("save.corrupt.badSection");
    expect(reason(decodeDoc(must(packContainer({ kind: "something-else", doc: {} }, []))))).toBe("save.corrupt.badDocument");
    expect(reason(decodeDoc(must(packContainer({ kind: "savedoc", doc: [1] }, []))))).toBe("save.corrupt.badDocument");
    expect(reason(decodeDoc(must(packContainer("savedoc", []))))).toBe("save.corrupt.badDocument");
  });
});
