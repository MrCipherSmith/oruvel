import { deflateSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { decodePng, differingPixelShare, distinctColors, lumaVariance } from "./png.js";

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i++) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

/** Encodes RGBA rows with a chosen filter type per row (0 none, 1 sub, 2 up). */
function encodePng(width: number, height: number, rgba: Uint8Array, filters: readonly number[]): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const filter = filters[y % filters.length] ?? 0;
    raw[y * (stride + 1)] = filter;
    for (let x = 0; x < stride; x++) {
      const value = rgba[y * stride + x] ?? 0;
      const left = x >= 4 ? (rgba[y * stride + x - 4] ?? 0) : 0;
      const up = y > 0 ? (rgba[(y - 1) * stride + x] ?? 0) : 0;
      raw[y * (stride + 1) + 1 + x] = (value - (filter === 1 ? left : filter === 2 ? up : 0)) & 255;
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const parts = [Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

describe("png helpers", () => {
  const width = 5;
  const height = 4;
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels.set([i * 12, 255 - i * 7, (i * 31) & 255, 255], i * 4);
  }

  it("decodes rows with the none, sub and up filters", () => {
    const image = decodePng(encodePng(width, height, pixels, [0, 1, 2]));
    expect(image.width).toBe(width);
    expect(image.height).toBe(height);
    expect(Array.from(image.data)).toEqual(Array.from(pixels));
  });

  it("measures differences and blankness", () => {
    const a = decodePng(encodePng(width, height, pixels, [0]));
    const changed = Uint8Array.from(pixels);
    changed[0] = (changed[0] ?? 0) + 9;
    const b = decodePng(encodePng(width, height, changed, [1]));
    expect(differingPixelShare(a, a)).toBe(0);
    expect(differingPixelShare(a, b)).toBeCloseTo(1 / (width * height));
    expect(differingPixelShare(a, b, 10)).toBe(0);
    const blank = decodePng(encodePng(2, 2, new Uint8Array(16).fill(200), [0]));
    expect(lumaVariance(blank)).toBeCloseTo(0);
    expect(distinctColors(blank)).toBe(1);
    expect(lumaVariance(a)).toBeGreaterThan(50);
  });

  it("rejects files that are not PNG", () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toThrow();
  });
});
