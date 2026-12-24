import { describe, expect, it } from "vitest";
import { hashArray, hashByte, hashFinish, hashInit, hashInt, hashOfString, hashString } from "./hash";

describe("hash", () => {
  it("matches the published FNV-1a test values for byte strings", () => {
    // Empty input, "a", and "foobar" fed as single bytes.
    expect(hashFinish(hashInit())).toBe(0x811c9dc5);
    expect(hashFinish(hashByte(hashInit(), 0x61))).toBe(0xe40c292c);
    let h = hashInit();
    for (const c of "foobar") h = hashByte(h, c.charCodeAt(0));
    expect(hashFinish(h)).toBe(0xbf9cf968);
  });

  it("feeds integers low byte first, signed and unsigned alike", () => {
    let bytes = hashInit();
    for (const b of [0x78, 0x56, 0x34, 0x12]) bytes = hashByte(bytes, b);
    expect(hashInt(hashInit(), 0x12345678)).toBe(bytes);
    expect(hashInt(hashInit(), -1)).toBe(hashInt(hashInit(), 0xffffffff));
  });

  it("hashes typed arrays by value, whatever their element width", () => {
    const values = [0, 1, 200, 255];
    const u8 = hashArray(hashInit(), Uint8Array.from(values), 4);
    const u16 = hashArray(hashInit(), Uint16Array.from(values), 4);
    const i32 = hashArray(hashInit(), Int32Array.from(values), 4);
    // Widths differ, so the byte streams differ; each is stable.
    expect(new Set([u8, u16, i32]).size).toBe(3);
    expect(hashArray(hashInit(), Uint16Array.from(values), 4)).toBe(u16);
    // Element-wise feeding equals feeding the same integers one by one.
    let manual = hashInt(hashInit(), 4);
    for (const v of values) manual = hashInt(manual, v);
    expect(i32).toBe(manual);
  });

  it("covers only the requested length", () => {
    const a = Int32Array.from([1, 2, 3, 99]);
    const b = Int32Array.from([1, 2, 3, -5, 7]);
    expect(hashArray(hashInit(), a, 3)).toBe(hashArray(hashInit(), b, 3));
    expect(hashArray(hashInit(), a, 4)).not.toBe(hashArray(hashInit(), b, 4));
  });

  it("separates strings by length prefix", () => {
    const ab = hashString(hashString(hashInit(), "ab"), "c");
    const abc = hashString(hashString(hashInit(), "a"), "bc");
    expect(ab).not.toBe(abc);
    expect(hashOfString("walkers")).toBe(hashOfString("walkers"));
    expect(hashOfString("walkers")).not.toBe(hashOfString("flood"));
    expect(hashOfString("flood")).toBeGreaterThanOrEqual(0);
  });

  it("changes when one element changes", () => {
    const a = new Uint8Array(1000);
    const before = hashFinish(hashArray(hashInit(), a, a.length));
    a[777] = 1;
    expect(hashFinish(hashArray(hashInit(), a, a.length))).not.toBe(before);
  });
});
