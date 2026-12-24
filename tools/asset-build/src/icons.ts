// Rendered icons (PRD 5.5, roadmap M1-44): every building, ground piece and good recipe
// is drawn from the game camera's direction, fitted to a square, as flat paper in three tones
// of each palette slot. The icon comes from the same recipe as the model, so the two cannot
// drift apart. No outline, no text, clear background.
//
// Output under the icons directory:
//   index.json                         which icon stands for which recipe
//   <category>/<size>/<name>.png       one file per (recipe output, size)
//   glyphs/glyphs.json, glyphs_<cell>.png   the code-drawn glyph atlases (see glyphs.ts)

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  CAMERA, ICON, PALETTE, evaluateRecipe, evaluateRecipeIcon, linearToSrgbByte, listOutputs, slotLinear,
  type AssetCategory, type Geometry, type Recipe,
} from "@rc/asset-kit";
import { listFiles } from "./files.js";
import { GLYPH_DIR, glyphFiles } from "./glyphs.js";
import { NO_KEY, encodeRgba, resolveIndexed } from "./indexed.js";
import { relativePosix } from "./paths.js";
import { cameraBasis, shade } from "./raster.js";

/** The categories that get icons, in index order. Decor props have none; people have portraits (tools/portraits). */
export const ICON_CATEGORIES: readonly AssetCategory[] = ["buildings", "monuments", "ground", "goods"];

export const ICON_INDEX_SCHEMA = 1;
const TONES = ICON.tones.length;
const SUPERSAMPLE = 4;

/** sRGB bytes of a palette slot in one of the icon tones. Tone 0 is the slot colour itself. */
export function iconColour(slot: number, tone: number): readonly [number, number, number] {
  const k = ICON.tones[tone];
  if (k === undefined) throw new Error(`Icon tone ${tone} is out of range`);
  const [r, g, b] = slotLinear(slot);
  return [linearToSrgbByte(r * k), linearToSrgbByte(g * k), linearToSrgbByte(b * k)];
}

/** Every colour a rendered icon may contain, as `r << 16 | g << 8 | b`. `tones` limits the tones. */
export function iconColourSet(tones: number = TONES): Set<number> {
  const set = new Set<number>();
  for (let slot = 0; slot < PALETTE.length; slot++) {
    for (let tone = 0; tone < tones; tone++) {
      const [r, g, b] = iconColour(slot, tone);
      set.add((r << 16) | (g << 8) | b);
    }
  }
  return set;
}

/** The tone of a surface: how strongly the style's sun and ambient light it, in three steps. */
export function iconTone(nx: number, ny: number, nz: number): number {
  const light = shade([1, 1, 1], nx, ny, nz)[1];
  if (light >= ICON.toneAbove[0]) return 0;
  return light >= ICON.toneAbove[1] ? 1 : 2;
}

/** Draws one mesh as a square RGBA8 icon of `size` pixels. */
export function renderIcon(geometry: Geometry, size: number): Uint8Array {
  const basis = cameraBasis(CAMERA.headingDegrees, CAMERA.tiltFromVertical);
  const { positions: p, normals: n, slots, indices } = geometry;
  const count = slots.length;
  const px = new Float64Array(count);
  const py = new Float64Array(count);
  const pz = new Float64Array(count);
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let v = 0; v < count; v++) {
    const x = p[v * 3] ?? 0, y = p[v * 3 + 1] ?? 0, z = p[v * 3 + 2] ?? 0;
    px[v] = basis.right[0] * x + basis.right[1] * y + basis.right[2] * z;
    py[v] = -(basis.up[0] * x + basis.up[1] * y + basis.up[2] * z);
    pz[v] = basis.toEye[0] * x + basis.toEye[1] * y + basis.toEye[2] * z;
    left = Math.min(left, px[v] ?? 0);
    right = Math.max(right, px[v] ?? 0);
    top = Math.min(top, py[v] ?? 0);
    bottom = Math.max(bottom, py[v] ?? 0);
  }
  if (!(right > left) || !(bottom > top)) throw new Error("An icon needs a mesh with some extent");
  // One fixed view; only the scale follows the item, so that every icon fills its square.
  const w = size * SUPERSAMPLE;
  const scale = (w * (1 - 2 * ICON.margin)) / Math.max(right - left, bottom - top);
  const ox = w / 2 - ((left + right) / 2) * scale;
  const oy = w / 2 - ((top + bottom) / 2) * scale;

  const samples = new Int32Array(w * w).fill(NO_KEY);
  const depth = new Float32Array(w * w).fill(-Infinity);
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const i0 = indices[t] ?? 0, i1 = indices[t + 1] ?? 0, i2 = indices[t + 2] ?? 0;
    const x0 = ox + (px[i0] ?? 0) * scale, y0 = oy + (py[i0] ?? 0) * scale;
    const x1 = ox + (px[i1] ?? 0) * scale, y1 = oy + (py[i1] ?? 0) * scale;
    const x2 = ox + (px[i2] ?? 0) * scale, y2 = oy + (py[i2] ?? 0) * scale;
    // Screen Y points down, so a front face has negative area here (as in the sheet rasteriser).
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area >= 0) continue;
    const slot = slots[i0] ?? 0;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(w - 1, Math.ceil(Math.max(y0, y1, y2)));
    for (let sy = minY; sy <= maxY; sy++) {
      for (let sx = minX; sx <= maxX; sx++) {
        const cx = sx + 0.5, cy = sy + 0.5;
        const w0 = ((x1 - cx) * (y2 - cy) - (x2 - cx) * (y1 - cy)) / area;
        const w1 = ((x2 - cx) * (y0 - cy) - (x0 - cx) * (y2 - cy)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const z = w0 * (pz[i0] ?? 0) + w1 * (pz[i1] ?? 0) + w2 * (pz[i2] ?? 0);
        const o = sy * w + sx;
        if (z <= (depth[o] ?? 0)) continue;
        depth[o] = z;
        let nx = w0 * (n[i0 * 3] ?? 0) + w1 * (n[i1 * 3] ?? 0) + w2 * (n[i2 * 3] ?? 0);
        let ny = w0 * (n[i0 * 3 + 1] ?? 0) + w1 * (n[i1 * 3 + 1] ?? 0) + w2 * (n[i2 * 3 + 1] ?? 0);
        let nz = w0 * (n[i0 * 3 + 2] ?? 0) + w1 * (n[i1 * 3 + 2] ?? 0) + w2 * (n[i2 * 3 + 2] ?? 0);
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        samples[o] = slot * TONES + iconTone(nx, ny, nz);
      }
    }
  }
  return resolveIndexed(samples, size, size, SUPERSAMPLE, (key) => iconColour(Math.floor(key / TONES), key % TONES));
}

/** One recipe in the icon index. */
export interface IconEntry {
  /** The output whose icon stands for the recipe: use this one in lists and trays. */
  readonly icon: string;
  /** Every icon of the recipe: `icon` first if it is a picture of its own, then one per output (variants, slices) in recipe order. */
  readonly all: readonly string[];
}

/** `icons/index.json`: what the interface reads to find an icon file. */
export interface IconIndex {
  readonly schema: typeof ICON_INDEX_SCHEMA;
  /** Sides in pixels; every icon exists in every size. */
  readonly sizes: readonly number[];
  /** File of an icon, relative to the index: replace the three placeholders. */
  readonly file: "{category}/{size}/{name}.png";
  /** Category -> recipe id (the catalogue id) -> its icons. */
  readonly categories: Readonly<Record<string, Readonly<Record<string, IconEntry>>>>;
}

export interface BuiltIcon {
  readonly category: AssetCategory;
  readonly id: string;
  readonly name: string;
  readonly size: number;
  /** Path relative to the icons directory. */
  readonly file: string;
  readonly bytes: number;
}

/**
 * Renders the icons of the given recipes and the glyph atlases into the icons directory, writes
 * the two index files, and removes any other file from that directory. The same input gives
 * byte-identical output.
 */
export function buildIcons(recipes: readonly Recipe[], iconsDir: string): BuiltIcon[] {
  const outDir = resolve(iconsDir);
  const written = new Set<string>();
  const write = (rel: string, bytes: Uint8Array | string): void => {
    mkdirSync(dirname(join(outDir, rel)), { recursive: true });
    writeFileSync(join(outDir, rel), bytes);
    written.add(rel);
  };
  const built: BuiltIcon[] = [];
  const categories: Record<string, Record<string, IconEntry>> = {};
  for (const category of ICON_CATEGORIES) {
    const entries: Record<string, IconEntry> = {};
    for (const recipe of recipes) {
      if (recipe.category !== category) continue;
      const outputs = listOutputs(recipe);
      for (const output of outputs) {
        const geometry = evaluateRecipe(recipe, output);
        for (const size of ICON.sizes) {
          const rel = `${category}/${size}/${output.name}.png`;
          const bytes = encodeRgba(renderIcon(geometry, size), size, size);
          write(rel, bytes);
          built.push({ category, id: recipe.id, name: output.name, size, file: rel, bytes: bytes.length });
        }
      }
      const names = outputs.map((o) => o.name);
      const kind = evaluateRecipeIcon(recipe);
      if (!names.includes(kind.name)) {
        // A picture of the kind that is none of its outputs (a stretch of path laid from the pieces).
        for (const size of ICON.sizes) {
          const rel = `${category}/${size}/${kind.name}.png`;
          const bytes = encodeRgba(renderIcon(kind.geometry, size), size, size);
          write(rel, bytes);
          built.push({ category, id: recipe.id, name: kind.name, size, file: rel, bytes: bytes.length });
        }
        names.unshift(kind.name);
      }
      entries[recipe.id] = { icon: kind.name, all: names };
    }
    if (Object.keys(entries).length > 0) categories[category] = entries;
  }
  const index: IconIndex = { schema: ICON_INDEX_SCHEMA, sizes: [...ICON.sizes], file: "{category}/{size}/{name}.png", categories };
  write("index.json", `${JSON.stringify(index, null, 2)}\n`);
  for (const [name, bytes] of glyphFiles()) write(`${GLYPH_DIR}/${name}`, bytes);
  // An icon whose recipe is gone must not stay behind: it would ship without a source.
  for (const stale of listFiles(outDir, "")) {
    if (!written.has(relativePosix(outDir, stale))) rmSync(stale);
  }
  return built;
}
