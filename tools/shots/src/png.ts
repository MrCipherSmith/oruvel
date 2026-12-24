// Minimal PNG reader for the screenshot checks: 8-bit RGB or RGBA, non-interlaced, which is
// what headless Chromium writes. Keeps the tool free of image dependencies.

import { inflateSync } from "node:zlib";

export interface Image {
  readonly width: number;
  readonly height: number;
  /** RGBA, 4 bytes per pixel. */
  readonly data: Uint8Array;
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export function decodePng(file: Uint8Array): Image {
  for (let i = 0; i < SIGNATURE.length; i++) {
    if (file[i] !== SIGNATURE[i]) {
      throw new Error("Not a PNG file.");
    }
  }
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat: Uint8Array[] = [];
  while (offset + 8 <= file.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(file[offset + 4] ?? 0, file[offset + 5] ?? 0, file[offset + 6] ?? 0, file[offset + 7] ?? 0);
    const body = offset + 8;
    if (type === "IHDR") {
      width = view.getUint32(body);
      height = view.getUint32(body + 4);
      const bitDepth = file[body + 8];
      const colorType = file[body + 9];
      const interlace = file[body + 12];
      if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6) || interlace !== 0) {
        throw new Error(`Unsupported PNG (bit depth ${bitDepth}, colour type ${colorType}, interlace ${interlace}).`);
      }
      channels = colorType === 6 ? 4 : 3;
    } else if (type === "IDAT") {
      idat.push(file.subarray(body, body + length));
    } else if (type === "IEND") {
      break;
    }
    offset = body + length + 4;
  }
  const total = idat.reduce((sum, part) => sum + part.length, 0);
  const packed = new Uint8Array(total);
  let cursor = 0;
  for (const part of idat) {
    packed.set(part, cursor);
    cursor += part.length;
  }
  const raw = inflateSync(packed);
  const stride = width * channels;
  const pixels = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] ?? 0;
    const line = y * (stride + 1) + 1;
    const out = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? (pixels[out + x - channels] ?? 0) : 0;
      const up = y > 0 ? (pixels[out + x - stride] ?? 0) : 0;
      const upLeft = y > 0 && x >= channels ? (pixels[out + x - stride - channels] ?? 0) : 0;
      let predicted = 0;
      if (filter === 1) {
        predicted = left;
      } else if (filter === 2) {
        predicted = up;
      } else if (filter === 3) {
        predicted = (left + up) >> 1;
      } else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      pixels[out + x] = ((raw[line + x] ?? 0) + predicted) & 255;
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = pixels[i * channels] ?? 0;
    data[i * 4 + 1] = pixels[i * channels + 1] ?? 0;
    data[i * 4 + 2] = pixels[i * channels + 2] ?? 0;
    data[i * 4 + 3] = channels === 4 ? (pixels[i * channels + 3] ?? 255) : 255;
  }
  return { width, height, data };
}

/** Share of pixels (0..1) where any colour channel differs by more than `tolerance`. */
export function differingPixelShare(a: Image, b: Image, tolerance = 0): number {
  if (a.width !== b.width || a.height !== b.height) {
    return 1;
  }
  let different = 0;
  const pixels = a.width * a.height;
  for (let i = 0; i < pixels; i++) {
    const o = i * 4;
    if (
      Math.abs((a.data[o] ?? 0) - (b.data[o] ?? 0)) > tolerance ||
      Math.abs((a.data[o + 1] ?? 0) - (b.data[o + 1] ?? 0)) > tolerance ||
      Math.abs((a.data[o + 2] ?? 0) - (b.data[o + 2] ?? 0)) > tolerance
    ) {
      different++;
    }
  }
  return pixels > 0 ? different / pixels : 0;
}

/** Variance of the luma over all pixels; a blank image gives 0. */
export function lumaVariance(image: Image): number {
  const pixels = image.width * image.height;
  let sum = 0;
  let sumSquares = 0;
  for (let i = 0; i < pixels; i++) {
    const o = i * 4;
    const luma = 0.2126 * (image.data[o] ?? 0) + 0.7152 * (image.data[o + 1] ?? 0) + 0.0722 * (image.data[o + 2] ?? 0);
    sum += luma;
    sumSquares += luma * luma;
  }
  const mean = pixels > 0 ? sum / pixels : 0;
  return pixels > 0 ? sumSquares / pixels - mean * mean : 0;
}

/** Number of distinct colours, counted up to `limit`. */
export function distinctColors(image: Image, limit = 4096): number {
  const seen = new Set<number>();
  const pixels = image.width * image.height;
  for (let i = 0; i < pixels && seen.size < limit; i++) {
    const o = i * 4;
    seen.add(((image.data[o] ?? 0) << 16) | ((image.data[o + 1] ?? 0) << 8) | (image.data[o + 2] ?? 0));
  }
  return seen.size;
}
