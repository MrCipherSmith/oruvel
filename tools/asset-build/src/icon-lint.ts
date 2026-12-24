// Icon lint (roadmap M1-44): the checks every rendered icon and glyph atlas must pass.
//   icon-size          a PNG of exactly the size its place in the index says
//   icon-transparency  clear background: the edge of every cell is fully transparent, every
//                      cell shows something, and a transparent pixel hides no colour
//   icon-palette       every visible pixel is a palette slot colour (rendered icons: in one of
//                      the three icon tones; glyphs: the slot colour itself). Text, gradients,
//                      photographs and blended edges cannot pass.
//   icon-index         the two index files are readable, every file they name exists, and the
//                      icons directory holds no other file

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GLYPH, ICON } from "@rc/asset-kit";
import { PNG } from "pngjs";
import { listFiles } from "./files.js";
import { GLYPH_DIR, type GlyphIndex } from "./glyphs.js";
import { iconColourSet, type IconIndex } from "./icons.js";
import { relativePosix } from "./paths.js";

export type IconLintRule = "icon-size" | "icon-transparency" | "icon-palette" | "icon-index";

export interface IconLintIssue {
  readonly rule: IconLintRule;
  readonly message: string;
}

export interface IconExpectation {
  readonly width: number;
  readonly height: number;
  /** Side of one cell: the whole image for an icon, one glyph for an atlas. */
  readonly cell: number;
  /** How many cells are in use, row by row. */
  readonly cells: number;
  /** How many of the icon tones are allowed: 3 for rendered icons, 1 for glyphs. */
  readonly tones: number;
}

export function iconExpectation(size: number): IconExpectation {
  return { width: size, height: size, cell: size, cells: 1, tones: ICON.tones.length };
}

/** Lints one icon or atlas PNG. */
export function lintIconPng(bytes: Uint8Array, expect: IconExpectation): IconLintIssue[] {
  const issues: IconLintIssue[] = [];
  let png: PNG;
  try {
    png = PNG.sync.read(Buffer.from(bytes));
  } catch (e) {
    return [{ rule: "icon-size", message: `not a readable PNG: ${(e as Error).message}` }];
  }
  if (png.width !== expect.width || png.height !== expect.height) {
    return [{ rule: "icon-size", message: `${png.width}x${png.height} pixels; expected ${expect.width}x${expect.height}` }];
  }
  const { data, width } = png;
  const allowed = iconColourSet(expect.tones);
  let offPalette = 0;
  let example = "";
  let hidden = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] ?? 0, g = data[i + 1] ?? 0, b = data[i + 2] ?? 0, a = data[i + 3] ?? 0;
    if (a === 0) {
      if (r !== 0 || g !== 0 || b !== 0) hidden += 1;
    } else if (!allowed.has((r << 16) | (g << 8) | b)) {
      offPalette += 1;
      if (example === "") {
        const hex = [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
        example = `#${hex} at (${(i / 4) % width}, ${Math.floor(i / 4 / width)})`;
      }
    }
  }
  if (offPalette > 0) {
    const what = expect.tones === 1 ? "a palette slot colour" : `a palette slot colour in one of the ${expect.tones} icon tones`;
    issues.push({ rule: "icon-palette", message: `${offPalette} visible pixels are not ${what} (${example})` });
  }
  if (hidden > 0) {
    issues.push({ rule: "icon-transparency", message: `${hidden} fully transparent pixels still carry a colour` });
  }
  const columns = expect.width / expect.cell;
  for (let c = 0; c < expect.cells; c++) {
    const x0 = (c % columns) * expect.cell;
    const y0 = Math.floor(c / columns) * expect.cell;
    let onEdge = 0;
    let visible = 0;
    for (let y = 0; y < expect.cell; y++) {
      for (let x = 0; x < expect.cell; x++) {
        if ((data[((y0 + y) * width + x0 + x) * 4 + 3] ?? 0) === 0) continue;
        visible += 1;
        if (x === 0 || y === 0 || x === expect.cell - 1 || y === expect.cell - 1) onEdge += 1;
      }
    }
    const where = expect.cells === 1 ? "" : `cell ${c}: `;
    if (visible === 0) issues.push({ rule: "icon-transparency", message: `${where}nothing is drawn` });
    if (onEdge > 0) {
      issues.push({ rule: "icon-transparency", message: `${where}${onEdge} edge pixels are not transparent; the background must be clear` });
    }
  }
  return issues;
}

export interface IconLintResult {
  readonly file: string;
  readonly bytes: number;
  readonly issues: readonly IconLintIssue[];
}

export interface IconLintReport {
  readonly files: number;
  readonly errors: number;
  readonly results: readonly IconLintResult[];
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8")) as unknown;
}

/** Lints the icons directory: both index files and every image they name. */
export function lintIconsDirectory(iconsDir: string): IconLintReport {
  const results: IconLintResult[] = [];
  const expected = new Map<string, IconExpectation | null>();
  const indexIssues: IconLintIssue[] = [];
  const fail = (message: string): void => {
    indexIssues.push({ rule: "icon-index", message });
  };

  expected.set("index.json", null);
  try {
    const index = readJson(join(iconsDir, "index.json")) as IconIndex;
    if (JSON.stringify(index.sizes) !== JSON.stringify(ICON.sizes)) fail(`index.json: sizes must be ${JSON.stringify(ICON.sizes)}`);
    for (const [category, entries] of Object.entries(index.categories)) {
      for (const [id, entry] of Object.entries(entries)) {
        if (!entry.all.includes(entry.icon)) fail(`index.json: ${category}/${id} names the icon "${entry.icon}", which is not one of its outputs`);
        for (const name of entry.all) {
          for (const size of ICON.sizes) {
            expected.set(index.file.replace("{category}", category).replace("{size}", String(size)).replace("{name}", name), iconExpectation(size));
          }
        }
      }
    }
  } catch (e) {
    fail(`index.json is missing or unreadable: ${(e as Error).message}`);
  }

  expected.set(`${GLYPH_DIR}/glyphs.json`, null);
  try {
    const glyphs = readJson(join(iconsDir, GLYPH_DIR, "glyphs.json")) as GlyphIndex;
    if (glyphs.grid !== GLYPH.grid || glyphs.stroke !== GLYPH.stroke) fail("glyphs.json: grid and stroke must be the style guide's");
    if (new Set(glyphs.glyphs.map((g) => g.name)).size !== glyphs.glyphs.length) fail("glyphs.json: a glyph name is used twice");
    for (const atlas of glyphs.atlases) {
      if (atlas.width !== glyphs.columns * atlas.cell || atlas.height !== glyphs.rows * atlas.cell) {
        fail(`glyphs.json: ${atlas.file} is not ${glyphs.columns} by ${glyphs.rows} cells of ${atlas.cell} pixels`);
      }
      expected.set(`${GLYPH_DIR}/${atlas.file}`, { width: atlas.width, height: atlas.height, cell: atlas.cell, cells: glyphs.glyphs.length, tones: 1 });
    }
  } catch (e) {
    fail(`${GLYPH_DIR}/glyphs.json is missing or unreadable: ${(e as Error).message}`);
  }

  for (const [rel, expect] of [...expected].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const full = join(iconsDir, rel);
    if (!existsSync(full)) {
      if (expect !== null) fail(`${rel}: named by an index but missing`);
      continue;
    }
    const bytes = new Uint8Array(readFileSync(full));
    results.push({ file: rel, bytes: bytes.length, issues: expect === null ? [] : lintIconPng(bytes, expect) });
  }
  for (const file of listFiles(iconsDir, "")) {
    const rel = relativePosix(iconsDir, file);
    if (!expected.has(rel)) fail(`${rel}: not named by an index`);
  }
  if (indexIssues.length > 0) results.unshift({ file: "(index)", bytes: 0, issues: indexIssues });
  const errors = results.reduce((sum, r) => sum + r.issues.length, 0);
  return { files: results.filter((r) => r.file !== "(index)").length, errors, results };
}

export function formatIconLintReport(report: IconLintReport): string {
  const lines: string[] = [];
  for (const r of report.results) {
    if (r.issues.length === 0) continue;
    lines.push(`FAIL icons/${r.file}`);
    for (const issue of r.issues) lines.push(`       [${issue.rule}] ${issue.message}`);
  }
  lines.push(`icon lint: ${report.files} files, ${report.errors} errors`);
  return lines.join("\n");
}
