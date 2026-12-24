// Placeholder app icons for the installable page (M0-25): `pnpm --filter @rc/game icons`.
//
// The picture is this project's own and is drawn by this file alone: a sun disc half risen
// over a band of river water and a band of dark silt, in flat colours taken by slot name
// from the project palette (`@rc/asset-kit`). No image, font or other artwork is read.
// It stands in until the real icon is designed; the files it writes are committed under
// `public/icons/` and need a record in `assets/origin-log/` like every shipped file.
//
// Output is deterministic: no clock, no randomness; each pixel is the mean of 4 x 4 samples.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

import { slotIndex, slotSrgb } from "@rc/asset-kit";

const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../public/icons");
const SAMPLES = 4;

type Rgb = readonly [number, number, number];

const SKY = slotSrgb(slotIndex("linen_undyed"));
const SUN = slotSrgb(slotIndex("gold_leaf"));
const SUN_RIM = slotSrgb(slotIndex("accent_saffron"));
const WATER = slotSrgb(slotIndex("river_clear"));
const SILT = slotSrgb(slotIndex("soil_wet"));

/** Height of a wavy edge at horizontal position `u` (0..1): one and a half waves across. */
function edge(base: number, u: number, phase: number): number {
  return base + 0.022 * Math.sin((u * 1.5 + phase) * 2 * Math.PI);
}

/** Colour of the picture at a point of the unit square (v grows downwards). */
function colourAt(u: number, v: number): Rgb {
  if (v > edge(0.76, u, 0.35)) {
    return SILT;
  }
  if (v > edge(0.57, u, 0)) {
    return WATER;
  }
  const fromSun = Math.hypot(u - 0.5, v - 0.55);
  if (fromSun < 0.2) {
    return SUN;
  }
  if (fromSun < 0.235) {
    return SUN_RIM;
  }
  return SKY;
}

/** 1 inside a square with rounded corners of radius `radius`, 0 outside. */
function insideRounded(u: number, v: number, radius: number): boolean {
  const du = Math.max(radius - u, u - (1 - radius), 0);
  const dv = Math.max(radius - v, v - (1 - radius), 0);
  return du * du + dv * dv <= radius * radius;
}

/** RGBA pixels of the icon. `cornerRadius` 0 fills the whole square (maskable and Dock icons). */
function drawIcon(size: number, cornerRadius: number): Uint8Array {
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let covered = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const u = (x + (sx + 0.5) / SAMPLES) / size;
          const v = (y + (sy + 0.5) / SAMPLES) / size;
          if (cornerRadius > 0 && !insideRounded(u, v, cornerRadius)) {
            continue;
          }
          const colour = colourAt(u, v);
          r += colour[0];
          g += colour[1];
          b += colour[2];
          covered++;
        }
      }
      const at = (y * size + x) * 4;
      if (covered > 0) {
        pixels[at] = Math.round(r / covered);
        pixels[at + 1] = Math.round(g / covered);
        pixels[at + 2] = Math.round(b / covered);
        pixels[at + 3] = Math.round((covered * 255) / (SAMPLES * SAMPLES));
      }
    }
  }
  return pixels;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) {
    out[4 + i] = type.charCodeAt(i);
  }
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** A PNG file: 8-bit RGBA, no interlace, filter 0 on every row. */
function encodePng(size: number, pixels: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const headerView = new DataView(header.buffer);
  headerView.setUint32(0, size);
  headerView.setUint32(4, size);
  header.set([8, 6, 0, 0, 0], 8);
  const rows = new Uint8Array(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    rows.set(pixels.subarray(y * size * 4, (y + 1) * size * 4), y * (size * 4 + 1) + 1);
  }
  const parts = [
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const ICONS: readonly { readonly file: string; readonly size: number; readonly cornerRadius: number }[] = [
  { file: "icon-192.png", size: 192, cornerRadius: 0.18 },
  { file: "icon-512.png", size: 512, cornerRadius: 0.18 },
  // Maskable: the whole square is filled; the sun sits inside the central safe area.
  { file: "icon-maskable-512.png", size: 512, cornerRadius: 0 },
  // For "Add to Dock" in Safari, which wants an opaque square.
  { file: "apple-touch-icon-180.png", size: 180, cornerRadius: 0 },
];

mkdirSync(OUT_DIR, { recursive: true });
for (const icon of ICONS) {
  const png = encodePng(icon.size, drawIcon(icon.size, icon.cornerRadius));
  writeFileSync(resolve(OUT_DIR, icon.file), png);
  console.log(`${icon.file}  ${String(icon.size)}x${String(icon.size)}  ${String(png.length)} bytes`);
}
