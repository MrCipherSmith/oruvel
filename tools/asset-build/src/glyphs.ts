// The glyph sheet (PRD 5.5, roadmap M1-44): status, severity and control glyphs drawn by code
// on one grid with one stroke width, round caps and round joins. Every glyph was designed here
// for this game from the words of its meaning; no icon set, font or image was used. A glyph has
// no letters or digits: "info" shows two lines of a note, and the mark inside the two alerting
// severity shapes is a bar over a dot.
//
// Shapes are listed back to front. Coordinates are grid units, x to the right, y down, on a
// square of GLYPH.grid units. Colours are palette slots; the ink of every line is one slot.

import { GLYPH, slotIndex, slotSrgb, type SlotName } from "@rc/asset-kit";
import { NO_KEY, encodeRgba, resolveIndexed } from "./indexed.js";

type Point = readonly [number, number];

type Shape =
  /** A line of the one stroke width through the points; `closed` joins the last to the first. */
  | { readonly kind: "stroke"; readonly slot: SlotName; readonly points: readonly Point[]; readonly closed: boolean }
  /** A filled polygon. */
  | { readonly kind: "area"; readonly slot: SlotName; readonly points: readonly Point[] }
  /** A filled circle. */
  | { readonly kind: "disc"; readonly slot: SlotName; readonly c: Point; readonly r: number }
  /** A circle drawn with the one stroke width. */
  | { readonly kind: "ring"; readonly slot: SlotName; readonly c: Point; readonly r: number }
  /** A round hole through everything drawn before it. */
  | { readonly kind: "hole"; readonly c: Point; readonly r: number };

export type GlyphGroup = "control" | "severity" | "status";

export interface Glyph {
  readonly name: string;
  readonly group: GlyphGroup;
  readonly shapes: readonly Shape[];
}

/** The ink of every outline and mark. */
const INK: SlotName = "opening_dark";

const line = (slot: SlotName, ...points: Point[]): Shape => ({ kind: "stroke", slot, points, closed: false });
const loop = (slot: SlotName, ...points: Point[]): Shape => ({ kind: "stroke", slot, points, closed: true });
const area = (slot: SlotName, ...points: Point[]): Shape => ({ kind: "area", slot, points });
const disc = (slot: SlotName, x: number, y: number, r: number): Shape => ({ kind: "disc", slot, c: [x, y], r });
const ring = (slot: SlotName, x: number, y: number, r: number): Shape => ({ kind: "ring", slot, c: [x, y], r });
const hole = (x: number, y: number, r: number): Shape => ({ kind: "hole", c: [x, y], r });
/** A dot as wide as the stroke. */
const dot = (slot: SlotName, x: number, y: number): Shape => line(slot, [x, y], [x, y]);

/** Points of an arc; angles in degrees, 0 to the right, 90 down (y points down). */
function arcPoints(cx: number, cy: number, r: number, from: number, to: number, steps = 12): Point[] {
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return points;
}

const DIAMOND: readonly Point[] = [[12, 3], [21, 12], [12, 21], [3, 12]];
const TRIANGLE: readonly Point[] = [[12, 4], [21, 20], [3, 20]];
const DROP: readonly Point[] = [[12, 3], ...arcPoints(12, 14.5, 6.5, -45, 225, 14)];
const FLAME: readonly Point[] = [
  [13, 3], [14, 7.5], [17.5, 12], [18, 16], [16, 19.5], [12, 21], [8, 19.5], [6, 16], [6.5, 12.5], [8.5, 9.5], [9.5, 12], [11, 8],
];
const HAMMER_HEAD: readonly Point[] = [[19.7, 12.1], [16.1, 15.7], [8.3, 7.9], [11.9, 4.3]];

/** The glyph sheet v1, in atlas order (row by row). New glyphs are appended. */
export const GLYPHS: readonly Glyph[] = [
  { name: "pause", group: "control", shapes: [line(INK, [9, 6], [9, 18]), line(INK, [15, 6], [15, 18])] },
  { name: "speed_1", group: "control", shapes: [line(INK, [9, 6], [15, 12], [9, 18])] },
  { name: "speed_2", group: "control", shapes: [line(INK, [6, 6], [12, 12], [6, 18]), line(INK, [12, 6], [18, 12], [12, 18])] },
  {
    name: "speed_3", group: "control",
    shapes: [line(INK, [4, 7], [9, 12], [4, 17]), line(INK, [9.5, 7], [14.5, 12], [9.5, 17]), line(INK, [15, 7], [20, 12], [15, 17])],
  },
  {
    name: "undo", group: "control",
    shapes: [line(INK, [4, 9], [15, 9], ...arcPoints(15, 13.5, 4.5, -90, 90, 10), [8, 18]), line(INK, [8, 5], [4, 9], [8, 13])],
  },
  { name: "arrow", group: "control", shapes: [line(INK, [4, 12], [20, 12]), line(INK, [14, 6], [20, 12], [14, 18])] },
  {
    name: "info", group: "severity",
    shapes: [disc("river_clear", 12, 12, 9), ring(INK, 12, 12, 9), line(INK, [8.5, 10], [15.5, 10]), line(INK, [8.5, 14], [13, 14])],
  },
  {
    name: "notice", group: "severity",
    shapes: [area("accent_saffron", ...DIAMOND), loop(INK, ...DIAMOND), line(INK, [12, 7.5], [12, 13]), dot(INK, 12, 16.5)],
  },
  {
    name: "warning", group: "severity",
    shapes: [
      area("accent_madder", ...TRIANGLE), loop(INK, ...TRIANGLE),
      line("accent_white", [12, 9.5], [12, 14]), dot("accent_white", 12, 17.2),
    ],
  },
  { name: "check", group: "status", shapes: [line("palm_green", [5, 13], [10, 18], [19, 7])] },
  { name: "cross", group: "status", shapes: [line("accent_madder", [6, 6], [18, 18]), line("accent_madder", [18, 6], [6, 18])] },
  {
    name: "coin", group: "status",
    shapes: [disc("gold_leaf", 12, 12, 9), ring(INK, 12, 12, 9), ring(INK, 12, 12, 3.5), hole(12, 12, 2.5)],
  },
  {
    name: "people", group: "status",
    shapes: [
      ring(INK, 16.5, 7.5, 2.5), line(INK, [17.5, 13], [19, 13], [21, 15.5], [21, 19]),
      ring(INK, 9, 8, 3), line(INK, [3.5, 20], [3.5, 17.5], [6, 14.5], [12, 14.5], [14.5, 17.5], [14.5, 20]),
    ],
  },
  {
    name: "mood", group: "status",
    shapes: [
      disc("crop_gold", 12, 12, 9), ring(INK, 12, 12, 9), dot(INK, 9, 10), dot(INK, 15, 10),
      line(INK, ...arcPoints(12, 11.5, 4.5, 30, 150, 8)),
    ],
  },
  { name: "water_drop", group: "status", shapes: [area("river_clear", ...DROP), loop(INK, ...DROP)] },
  {
    name: "flame", group: "status",
    shapes: [
      area("ember_glow", ...FLAME), area("crop_gold", [12.2, 12], [14.2, 15.5], [14.2, 17.5], [12, 19.5], [9.8, 17.5], [10.2, 15]),
      loop(INK, ...FLAME),
    ],
  },
  {
    name: "hammer", group: "status",
    shapes: [line(INK, [5, 20], [13, 12]), area("copper_metal", ...HAMMER_HEAD), loop(INK, ...HAMMER_HEAD)],
  },
];

function distanceToSegment(x: number, y: number, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared));
  return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
}

function insidePolygon(x: number, y: number, points: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (a === undefined || b === undefined) continue;
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

function covers(shape: Shape, x: number, y: number): boolean {
  const half = GLYPH.stroke / 2;
  if (shape.kind === "area") return insidePolygon(x, y, shape.points);
  if (shape.kind === "disc" || shape.kind === "hole") return Math.hypot(x - shape.c[0], y - shape.c[1]) <= shape.r;
  if (shape.kind === "ring") return Math.abs(Math.hypot(x - shape.c[0], y - shape.c[1]) - shape.r) <= half;
  const last = shape.points.length - (shape.closed ? 0 : 1);
  for (let i = 0; i < Math.max(1, last); i++) {
    const a = shape.points[i];
    const b = shape.points[(i + 1) % shape.points.length];
    if (a !== undefined && b !== undefined && distanceToSegment(x, y, a, b) <= half) return true;
  }
  return false;
}

/** Box around a shape, in grid units: [left, top, right, bottom]. */
function shapeBox(shape: Shape): readonly [number, number, number, number] {
  const half = GLYPH.stroke / 2;
  if (shape.kind === "disc" || shape.kind === "hole" || shape.kind === "ring") {
    const r = shape.r + (shape.kind === "ring" ? half : 0);
    return [shape.c[0] - r, shape.c[1] - r, shape.c[0] + r, shape.c[1] + r];
  }
  const grow = shape.kind === "stroke" ? half : 0;
  const xs = shape.points.map((p) => p[0]);
  const ys = shape.points.map((p) => p[1]);
  return [Math.min(...xs) - grow, Math.min(...ys) - grow, Math.max(...xs) + grow, Math.max(...ys) + grow];
}

const SUPERSAMPLE = 4;

/** Draws one glyph as a square RGBA8 image of `cell` pixels. Every visible pixel is a palette slot colour. */
export function renderGlyph(glyph: Glyph, cell: number): Uint8Array {
  const w = cell * SUPERSAMPLE;
  const samples = new Int32Array(w * w).fill(NO_KEY);
  const unit = GLYPH.grid / w;
  // Back to front: a later shape paints over, or cuts through, what is under it.
  for (const shape of glyph.shapes) {
    const key = shape.kind === "hole" ? NO_KEY : slotIndex(shape.slot);
    const [left, top, right, bottom] = shapeBox(shape);
    const sx0 = Math.max(0, Math.floor(left / unit));
    const sx1 = Math.min(w - 1, Math.ceil(right / unit));
    const sy0 = Math.max(0, Math.floor(top / unit));
    const sy1 = Math.min(w - 1, Math.ceil(bottom / unit));
    for (let sy = sy0; sy <= sy1; sy++) {
      for (let sx = sx0; sx <= sx1; sx++) {
        if (covers(shape, (sx + 0.5) * unit, (sy + 0.5) * unit)) samples[sy * w + sx] = key;
      }
    }
  }
  return resolveIndexed(samples, cell, cell, SUPERSAMPLE, slotSrgb);
}

export const GLYPH_DIR = "glyphs";
export const GLYPH_INDEX_SCHEMA = 1;

/** `icons/glyphs/glyphs.json`: where each glyph sits in the atlases. */
export interface GlyphIndex {
  readonly schema: typeof GLYPH_INDEX_SCHEMA;
  /** Design grid and stroke width, in grid units. */
  readonly grid: number;
  readonly stroke: number;
  /** Glyphs per atlas row. */
  readonly columns: number;
  readonly rows: number;
  /** One atlas per cell size; a glyph's top-left pixel is (col * cell, row * cell). */
  readonly atlases: readonly { readonly file: string; readonly cell: number; readonly width: number; readonly height: number }[];
  readonly glyphs: readonly { readonly name: string; readonly group: GlyphGroup; readonly col: number; readonly row: number }[];
}

export function glyphIndex(): GlyphIndex {
  const rows = Math.ceil(GLYPHS.length / GLYPH.columns);
  return {
    schema: GLYPH_INDEX_SCHEMA,
    grid: GLYPH.grid,
    stroke: GLYPH.stroke,
    columns: GLYPH.columns,
    rows,
    atlases: GLYPH.sizes.map((cell) => ({ file: `glyphs_${cell}.png`, cell, width: GLYPH.columns * cell, height: rows * cell })),
    glyphs: GLYPHS.map((glyph, i) => ({ name: glyph.name, group: glyph.group, col: i % GLYPH.columns, row: Math.floor(i / GLYPH.columns) })),
  };
}

/** All glyphs in one RGBA8 atlas with cells of `cell` pixels. */
export function renderGlyphAtlas(cell: number): { rgba: Uint8Array; width: number; height: number } {
  const index = glyphIndex();
  const width = index.columns * cell;
  const height = index.rows * cell;
  const rgba = new Uint8Array(width * height * 4);
  GLYPHS.forEach((glyph, i) => {
    const pixels = renderGlyph(glyph, cell);
    const x0 = (i % index.columns) * cell;
    const y0 = Math.floor(i / index.columns) * cell;
    for (let y = 0; y < cell; y++) {
      rgba.set(pixels.subarray(y * cell * 4, (y + 1) * cell * 4), ((y0 + y) * width + x0) * 4);
    }
  });
  return { rgba, width, height };
}

let cachedFiles: ReadonlyMap<string, Uint8Array | string> | undefined;

/** The files of the glyph folder: name -> content. They depend on this file alone, so they are drawn once. */
export function glyphFiles(): ReadonlyMap<string, Uint8Array | string> {
  if (cachedFiles !== undefined) return cachedFiles;
  const index = glyphIndex();
  const files = new Map<string, Uint8Array | string>();
  files.set("glyphs.json", `${JSON.stringify(index, null, 2)}\n`);
  for (const atlas of index.atlases) {
    const image = renderGlyphAtlas(atlas.cell);
    files.set(atlas.file, encodeRgba(image.rgba, image.width, image.height));
  }
  cachedFiles = files;
  return files;
}
