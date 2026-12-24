// Contact sheets for the icon set (NFR-ART-03): `icons.png` shows every rendered icon and
// `glyphs.png` every glyph, read back from the built files, at both sizes on a light and on a
// dark backing. Labels are on the sheet only; no shipped image contains text.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GLYPH, slotIndex, slotSrgb } from "@rc/asset-kit";
import { PNG } from "pngjs";
import { drawText, GLYPH_HEIGHT, textWidth } from "./font.js";
import { GLYPH_DIR, type GlyphIndex } from "./glyphs.js";
import type { IconIndex } from "./icons.js";
import type { SheetImage } from "./sheet.js";

interface Tile {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;
  /** Whole-number enlargement without smoothing. */
  readonly zoom: number;
  readonly dark: boolean;
}

export interface IconSheetEntry {
  readonly title: string;
  readonly detail: string;
  readonly tiles: readonly Tile[];
}

const PAD = 14;
const TEXT_SCALE = 2;
const LINE = GLYPH_HEIGHT * TEXT_SCALE + 6;

export function renderIconSheet(heading: string, entries: readonly IconSheetEntry[], columns: number): SheetImage {
  if (entries.length === 0) throw new Error("An icon sheet needs at least one entry");
  const tilesWidth = (e: IconSheetEntry): number => e.tiles.reduce((sum, t) => sum + t.width * t.zoom + PAD, -PAD);
  const bodyHeight = Math.max(...entries.map((e) => Math.max(...e.tiles.map((t) => t.height * t.zoom))));
  const cellWidth = Math.max(...entries.map((e) => Math.max(tilesWidth(e), textWidth(e.title, TEXT_SCALE), textWidth(e.detail, TEXT_SCALE)))) + 2 * PAD;
  const cellHeight = bodyHeight + 2 * LINE + 3 * PAD;
  const cols = Math.min(columns, entries.length);
  const rows = Math.ceil(entries.length / cols);
  const headerHeight = LINE + 2 * PAD;
  const width = Math.max(cols * cellWidth + 1, textWidth(heading, TEXT_SCALE) + 2 * PAD);
  const height = headerHeight + rows * cellHeight + 1;

  const background = slotSrgb(slotIndex("lime_wash"));
  const rule = slotSrgb(slotIndex("chalkstone_shade"));
  const ink = slotSrgb(slotIndex("opening_dark"));
  const faint = slotSrgb(slotIndex("granite_dark"));
  const darkBacking = slotSrgb(slotIndex("soil_wet"));
  const rgba = new Uint8Array(width * height * 4);
  const fill = (x0: number, y0: number, w: number, h: number, colour: readonly [number, number, number]): void => {
    for (let y = Math.max(0, y0); y < Math.min(height, y0 + h); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x0 + w); x++) rgba.set([colour[0], colour[1], colour[2], 255], (y * width + x) * 4);
    }
  };
  fill(0, 0, width, height, background);
  drawText(rgba, width, height, PAD, PAD, heading, TEXT_SCALE, ink);
  entries.forEach((entry, index) => {
    const cx = (index % cols) * cellWidth;
    const cy = headerHeight + Math.floor(index / cols) * cellHeight;
    fill(cx, cy, cellWidth + 1, 1, rule);
    fill(cx, cy + cellHeight, cellWidth + 1, 1, rule);
    fill(cx, cy, 1, cellHeight, rule);
    fill(cx + cellWidth, cy, 1, cellHeight, rule);
    drawText(rgba, width, height, cx + PAD, cy + PAD, entry.title, TEXT_SCALE, ink);
    drawText(rgba, width, height, cx + PAD, cy + PAD + LINE, entry.detail, TEXT_SCALE, faint);
    let x = cx + PAD;
    const bottom = cy + 2 * PAD + 2 * LINE + bodyHeight;
    for (const tile of entry.tiles) {
      const w = tile.width * tile.zoom;
      const h = tile.height * tile.zoom;
      const y = bottom - h;
      fill(x - 1, y - 1, w + 2, h + 2, rule);
      fill(x, y, w, h, tile.dark ? darkBacking : background);
      for (let ty = 0; ty < h; ty++) {
        for (let tx = 0; tx < w; tx++) {
          const s = (Math.floor(ty / tile.zoom) * tile.width + Math.floor(tx / tile.zoom)) * 4;
          const alpha = (tile.rgba[s + 3] ?? 0) / 255;
          if (alpha === 0) continue;
          const t = ((y + ty) * width + x + tx) * 4;
          for (let c = 0; c < 3; c++) rgba[t + c] = Math.round((tile.rgba[s + c] ?? 0) * alpha + (rgba[t + c] ?? 0) * (1 - alpha));
        }
      }
      x += w + PAD;
    }
  });
  return { width, height, rgba };
}

function readPng(file: string): { rgba: Uint8Array; width: number; height: number } {
  const png = PNG.sync.read(readFileSync(file));
  return { rgba: new Uint8Array(png.data), width: png.width, height: png.height };
}

/** Sheet entries for every rendered icon in the built icons directory; empty when none is built. */
export function iconSheetEntries(iconsDir: string): IconSheetEntry[] {
  let index: IconIndex;
  try {
    index = JSON.parse(readFileSync(join(iconsDir, "index.json"), "utf8")) as IconIndex;
  } catch {
    return [];
  }
  const entries: IconSheetEntry[] = [];
  const sizes = [...index.sizes].sort((a, b) => b - a);
  for (const [category, recipes] of Object.entries(index.categories)) {
    for (const [id, entry] of Object.entries(recipes)) {
      for (const name of entry.all) {
        const tiles: Tile[] = [];
        for (const size of sizes) {
          const image = readPng(join(iconsDir, index.file.replace("{category}", category).replace("{size}", String(size)).replace("{name}", name)));
          tiles.push({ ...image, zoom: 1, dark: false }, { ...image, zoom: 1, dark: true });
        }
        entries.push({ title: name, detail: `${category}${name === entry.icon ? `  ICON OF ${id}` : ""}`, tiles });
      }
    }
  }
  return entries;
}

/** Sheet entries for every glyph: enlarged with no smoothing, then at both sizes. */
export function glyphSheetEntries(iconsDir: string): IconSheetEntry[] {
  let index: GlyphIndex;
  try {
    index = JSON.parse(readFileSync(join(iconsDir, GLYPH_DIR, "glyphs.json"), "utf8")) as GlyphIndex;
  } catch {
    return [];
  }
  const atlases = [...index.atlases].sort((a, b) => b.cell - a.cell).map((atlas) => ({ atlas, image: readPng(join(iconsDir, GLYPH_DIR, atlas.file)) }));
  return index.glyphs.map((glyph) => {
    const cells = atlases.map(({ atlas, image }) => {
      const rgba = new Uint8Array(atlas.cell * atlas.cell * 4);
      for (let y = 0; y < atlas.cell; y++) {
        const from = ((glyph.row * atlas.cell + y) * image.width + glyph.col * atlas.cell) * 4;
        rgba.set(image.rgba.subarray(from, from + atlas.cell * 4), y * atlas.cell * 4);
      }
      return { rgba, width: atlas.cell, height: atlas.cell };
    });
    const tiles: Tile[] = [];
    const largest = cells[0];
    if (largest !== undefined) tiles.push({ ...largest, zoom: 3, dark: false });
    for (const cell of cells) tiles.push({ ...cell, zoom: 1, dark: false }, { ...cell, zoom: 1, dark: true });
    return { title: glyph.name, detail: `${glyph.group}  GRID ${GLYPH.grid} STROKE ${GLYPH.stroke}`, tiles };
  });
}
