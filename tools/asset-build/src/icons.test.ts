import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  GLYPH, ICON, PALETTE, heightLimit, parseRecipe, partGeometry, slotIndex, slotSrgb, triangleBudget, type Recipe,
} from "@rc/asset-kit";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { buildAssets } from "./build.js";
import { loadGlbMesh } from "./glb.js";
import { GLYPHS, glyphIndex, renderGlyph, renderGlyphAtlas, type GlyphIndex } from "./glyphs.js";
import { iconExpectation, lintIconPng, lintIconsDirectory, type IconLintRule } from "./icon-lint.js";
import { glyphSheetEntries, iconSheetEntries, renderIconSheet } from "./icon-sheet.js";
import { buildIcons, iconColour, iconColourSet, iconTone, renderIcon, type IconIndex } from "./icons.js";
import { encodeRgba, NO_KEY, resolveIndexed } from "./indexed.js";
import { RECIPES_DIR, REPO_ROOT } from "./paths.js";
import { FIGURE_LINEUP, figureLineupItems } from "./sheet.js";
import { HUT_RECIPE, tempDir } from "./testkit.js";

const HUT: Recipe = parseRecipe(JSON.parse(JSON.stringify(HUT_RECIPE)));

function decode(bytes: Uint8Array): PNG {
  return PNG.sync.read(Buffer.from(bytes));
}

/** Decodes, lets the test change pixels, and encodes again. */
function repaint(bytes: Uint8Array, change: (png: PNG) => void): Uint8Array {
  const png = decode(bytes);
  change(png);
  return new Uint8Array(PNG.sync.write(png));
}

function rules(bytes: Uint8Array, size = 64): IconLintRule[] {
  return [...new Set(lintIconPng(bytes, iconExpectation(size)).map((i) => i.rule))];
}

describe("flat-colour resolve", () => {
  it("gives every pixel one known colour and keeps soft edges in the alpha only", () => {
    // Two pixels of 2x2 samples: three samples of key 1 and one of key 0; then two samples of key 0.
    const samples = Int32Array.from([1, 1, 0, NO_KEY, 1, 0, NO_KEY, 0]);
    const rgba = resolveIndexed(samples, 2, 1, 2, (key) => (key === 1 ? [200, 100, 50] : [10, 20, 30]));
    expect(Array.from(rgba)).toEqual([200, 100, 50, 255, 10, 20, 30, 128]);
    const empty = resolveIndexed(new Int32Array(4).fill(NO_KEY), 1, 1, 2, () => [9, 9, 9]);
    expect(Array.from(empty)).toEqual([0, 0, 0, 0]);
  });
});

describe("rendered icons", () => {
  it("has three tones, the first of which is the palette colour itself", () => {
    expect(ICON.tones.length).toBe(3);
    for (let slot = 0; slot < PALETTE.length; slot++) expect([...iconColour(slot, 0)]).toEqual([...slotSrgb(slot)]);
    expect(iconColourSet().size).toBeLessThanOrEqual(PALETTE.length * 3);
    expect(iconColourSet(1).size).toBe(PALETTE.length);
    // The three faces of a block that the camera sees take the three tones.
    expect([iconTone(0, 1, 0), iconTone(0, 0, 1), iconTone(1, 0, 0)]).toEqual([0, 1, 2]);
  });

  it("draws a mesh in the fixed view, fitted to the square, on a clear background", () => {
    const block = partGeometry("block", { slots: { side: "accent_madder", top: "accent_turquoise" } });
    for (const size of ICON.sizes) {
      const rgba = renderIcon(block, size);
      expect(rgba.length).toBe(size * size * 4);
      const at = (x: number, y: number): number[] => Array.from(rgba.slice((y * size + x) * 4, (y * size + x) * 4 + 4));
      expect(at(0, 0)).toEqual([0, 0, 0, 0]);
      expect(at(size - 1, size - 1)).toEqual([0, 0, 0, 0]);
      // The top face is in the upper middle and has the slot colour unchanged; the two sides are darker tones.
      expect(at(size / 2, Math.round(size * 0.3))).toEqual([...slotSrgb(slotIndex("accent_turquoise")), 255]);
      expect(at(Math.round(size * 0.3), Math.round(size * 0.7))).toEqual([...iconColour(slotIndex("accent_madder"), 1), 255]);
      expect(at(Math.round(size * 0.7), Math.round(size * 0.7))).toEqual([...iconColour(slotIndex("accent_madder"), 2), 255]);
      // Fitted: the drawing reaches the margin on the left and on the right, and no further.
      const margin = Math.floor(size * ICON.margin);
      let left: number = size, right = -1;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          if ((rgba[(y * size + x) * 4 + 3] ?? 0) > 0) {
            left = Math.min(left, x);
            right = Math.max(right, x);
          }
        }
      }
      expect(left).toBeGreaterThanOrEqual(margin - 1);
      expect(left).toBeLessThanOrEqual(margin + 1);
      expect(right).toBe(size - 1 - left);
      expect(rules(encodeRgba(rgba, size, size), size)).toEqual([]);
    }
  });

  it("writes an icon per output and size, an index, and removes what no recipe makes", () => {
    const out = tempDir("icons");
    const tiers = parseRecipe({
      ...JSON.parse(JSON.stringify(HUT_RECIPE)), id: "test_tiers", variants: [{ id: "low" }, { id: "high" }], icon: { variant: "high" },
    });
    writeFileSync(join(out, "old.png"), "stale");
    const built = buildIcons([HUT, tiers, parseRecipe({ ...JSON.parse(JSON.stringify(HUT_RECIPE)), id: "test_palm", category: "props" })], out);
    expect(built.map((b) => b.file)).toEqual([
      "buildings/64/test_hut.png", "buildings/128/test_hut.png",
      "buildings/64/test_tiers_low.png", "buildings/128/test_tiers_low.png",
      "buildings/64/test_tiers_high.png", "buildings/128/test_tiers_high.png",
    ]);
    expect(existsSync(join(out, "old.png"))).toBe(false);
    const index = JSON.parse(readFileSync(join(out, "index.json"), "utf8")) as IconIndex;
    expect(index).toEqual({
      schema: 1,
      sizes: [64, 128],
      file: "{category}/{size}/{name}.png",
      categories: {
        buildings: {
          test_hut: { icon: "test_hut", all: ["test_hut"] },
          test_tiers: { icon: "test_tiers_high", all: ["test_tiers_low", "test_tiers_high"] },
        },
      },
    });
    const png = decode(new Uint8Array(readFileSync(join(out, "buildings/128/test_hut.png"))));
    expect([png.width, png.height]).toEqual([128, 128]);
    expect(lintIconsDirectory(out).errors).toBe(0);
    expect(lintIconsDirectory(out).files).toBe(6 + 4);
  });
});

describe("glyph sheet", () => {
  it("has the status, severity and control glyphs of sheet v1 under unique names", () => {
    const names = GLYPHS.map((g) => g.name);
    for (const name of [
      "pause", "speed_1", "speed_2", "speed_3", "warning", "info", "check", "cross", "coin", "people", "mood", "water_drop",
      "flame", "hammer", "undo", "arrow",
    ]) {
      expect(names, name).toContain(name);
    }
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(GLYPHS.map((g) => g.group))).toEqual(new Set(["control", "severity", "status"]));
  });

  it("draws every glyph inside the margin of the grid, in palette slot colours only", () => {
    const slots = iconColourSet(1);
    for (const glyph of GLYPHS) {
      for (const cell of GLYPH.sizes) {
        const rgba = renderGlyph(glyph, cell);
        const margin = (GLYPH.margin * cell) / GLYPH.grid;
        let visible = 0;
        for (let y = 0; y < cell; y++) {
          for (let x = 0; x < cell; x++) {
            const o = (y * cell + x) * 4;
            if ((rgba[o + 3] ?? 0) === 0) continue;
            visible += 1;
            expect(slots.has(((rgba[o] ?? 0) << 16) | ((rgba[o + 1] ?? 0) << 8) | (rgba[o + 2] ?? 0)), `${glyph.name} colour`).toBe(true);
            // One pixel of tolerance: a pixel counts as visible when any part of it is covered.
            const inside = x >= margin - 1 && y >= margin - 1 && x <= cell - margin && y <= cell - margin;
            expect(inside, `${glyph.name} at ${x},${y} of ${cell}`).toBe(true);
          }
        }
        expect(visible, glyph.name).toBeGreaterThan(cell);
      }
    }
  });

  it("draws every line with the one stroke width", () => {
    // The pause bars are plain vertical lines: their width in the picture is the stroke.
    const pause = GLYPHS.find((g) => g.name === "pause");
    if (pause === undefined) throw new Error("no pause glyph");
    const cell = 48;
    const rgba = renderGlyph(pause, cell);
    const row = cell / 2;
    let covered = 0;
    for (let x = 0; x < cell; x++) covered += (rgba[(row * cell + x) * 4 + 3] ?? 0) / 255;
    expect(covered).toBeCloseTo((2 * GLYPH.stroke * cell) / GLYPH.grid, 5);
  });

  it("packs the glyphs into atlases that the index describes", () => {
    const index = glyphIndex();
    expect(index.grid).toBe(24);
    expect(index.stroke).toBe(2);
    expect(index.atlases.map((a) => a.file)).toEqual(["glyphs_24.png", "glyphs_48.png"]);
    expect(index.glyphs[0]).toEqual({ name: "pause", group: "control", col: 0, row: 0 });
    expect(index.glyphs[7]).toEqual({ name: "notice", group: "severity", col: 1, row: 1 });
    const atlas = renderGlyphAtlas(24);
    expect([atlas.width, atlas.height]).toEqual([index.columns * 24, index.rows * 24]);
    // The glyph in cell (1, 1) of the atlas is the same picture as the glyph drawn alone.
    const notice = GLYPHS[7];
    if (notice === undefined) throw new Error("no glyph");
    const alone = renderGlyph(notice, 24);
    for (let y = 0; y < 24; y++) {
      const from = ((24 + y) * atlas.width + 24) * 4;
      expect(Array.from(atlas.rgba.slice(from, from + 96))).toEqual(Array.from(alone.slice(y * 96, (y + 1) * 96)));
    }
  });
});

describe("icon lint", () => {
  const good = encodeRgba(renderIcon(partGeometry("storage_jar"), 64), 64, 64);

  it("passes a rendered icon", () => {
    expect(lintIconPng(good, iconExpectation(64))).toEqual([]);
  });

  it("fails on the wrong size (negative test)", () => {
    expect(rules(good, 128)).toEqual(["icon-size"]);
    expect(rules(encodeRgba(renderIcon(partGeometry("storage_jar"), 60), 60, 60))).toEqual(["icon-size"]);
    expect(rules(new Uint8Array([1, 2, 3]))).toEqual(["icon-size"]);
  });

  it("fails on a background that is not clear (negative test)", () => {
    const [r, g, b] = slotSrgb(slotIndex("lime_wash"));
    const backed = repaint(good, (png) => {
      for (let i = 0; i < png.data.length; i += 4) {
        if (png.data[i + 3] === 0) png.data.set([r, g, b, 255], i);
      }
    });
    const issues = lintIconPng(backed, iconExpectation(64));
    expect(issues.map((i) => i.rule)).toEqual(["icon-transparency"]);
    expect(issues[0]?.message).toMatch(/252 edge pixels are not transparent/);

    const hiding = repaint(good, (png) => {
      png.data.set([255, 0, 255, 0], 0);
    });
    expect(lintIconPng(hiding, iconExpectation(64)).map((i) => i.message)).toEqual(["1 fully transparent pixels still carry a colour"]);
    const blank = encodeRgba(new Uint8Array(64 * 64 * 4), 64, 64);
    expect(lintIconPng(blank, iconExpectation(64)).map((i) => i.message)).toEqual(["nothing is drawn"]);
  });

  it("fails on a colour that is not from the palette (negative test)", () => {
    const centre = (32 * 64 + 32) * 4;
    const offPalette = repaint(good, (png) => {
      png.data.set([255, 0, 255, 255], centre);
    });
    const issues = lintIconPng(offPalette, iconExpectation(64));
    expect(issues.map((i) => i.rule)).toEqual(["icon-palette"]);
    expect(issues[0]?.message).toBe("1 visible pixels are not a palette slot colour in one of the 3 icon tones (#FF00FF at (32, 32))");
    // A smoothed edge inside the drawing, as an ordinary renderer or an image editor would leave it, fails too.
    const blended = repaint(good, (png) => {
      const a = slotSrgb(slotIndex("terracotta"));
      const b = slotSrgb(slotIndex("opening_dark"));
      png.data.set([Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2), Math.round((a[2] + b[2]) / 2), 255], centre);
    });
    expect(rules(blended)).toEqual(["icon-palette"]);
    // A glyph atlas allows the slot colours only, not the darker tones.
    const [r, g, b] = iconColour(slotIndex("terracotta"), 2);
    const toned = repaint(encodeRgba(renderGlyphAtlas(24).rgba, 144, 72), (png) => {
      png.data.set([r, g, b, 255], (12 * 144 + 12) * 4);
    });
    const expectAtlas = { width: 144, height: 72, cell: 24, cells: GLYPHS.length, tones: 1 };
    expect(lintIconPng(toned, expectAtlas).map((i) => i.rule)).toEqual(["icon-palette"]);
    expect(lintIconPng(encodeRgba(renderGlyphAtlas(24).rgba, 144, 72), expectAtlas)).toEqual([]);
  });

  it("fails when the directory and its indexes disagree (negative test)", () => {
    const out = tempDir("icon-lint");
    buildIcons([HUT], out);
    expect(lintIconsDirectory(out).errors).toBe(0);
    writeFileSync(join(out, "buildings/64/stray.png"), good);
    expect(lintIconsDirectory(out).results[0]?.issues).toEqual([{ rule: "icon-index", message: "buildings/64/stray.png: not named by an index" }]);
    rmSync(join(out, "buildings/64/stray.png"));
    rmSync(join(out, "buildings/128/test_hut.png"));
    expect(lintIconsDirectory(out).results[0]?.issues).toEqual([{ rule: "icon-index", message: "buildings/128/test_hut.png: named by an index but missing" }]);
    // An icon of the wrong size in the right place is found by its place in the index.
    writeFileSync(join(out, "buildings/128/test_hut.png"), good);
    const report = lintIconsDirectory(out);
    expect(report.errors).toBe(1);
    expect(report.results.find((r) => r.file === "buildings/128/test_hut.png")?.issues[0]?.rule).toBe("icon-size");
    expect(lintIconsDirectory(tempDir("icon-lint-empty")).errors).toBe(2);
  });
});

describe("this repository's icons and figures", () => {
  it("has icons for the seven kinds of mission 1 and for barley, glyphs, and seven role figures in budget", async () => {
    const out = tempDir("real-icons");
    await buildAssets({ recipesDir: RECIPES_DIR, outDir: out, labelRoot: REPO_ROOT });
    const icons = join(out, "icons");
    const report = lintIconsDirectory(icons);
    expect(report.results.flatMap((r) => r.issues)).toEqual([]);
    const index = JSON.parse(readFileSync(join(icons, "index.json"), "utf8")) as IconIndex;
    const kinds: readonly (readonly [string, string])[] = [
      ["ground", "road_dirt"], ["buildings", "house_lot"], ["buildings", "well"], ["ground", "flood_plot"], ["buildings", "granary"],
      ["buildings", "food_stall"], ["buildings", "watch_post"], ["goods", "barley"],
    ];
    for (const [category, id] of kinds) {
      const entry = index.categories[category]?.[id];
      expect(entry, id).toBeDefined();
      for (const size of index.sizes) expect(existsSync(join(icons, category, String(size), `${entry?.icon ?? ""}.png`)), id).toBe(true);
    }
    expect(index.categories["ground"]?.["road_dirt"]?.icon).toBe("road_dirt");
    expect(index.categories["buildings"]?.["house_lot"]?.icon).toBe("house_lot_tier2");
    expect(index.categories["props"]).toBeUndefined();
    const glyphs = JSON.parse(readFileSync(join(icons, "glyphs/glyphs.json"), "utf8")) as GlyphIndex;
    expect(glyphs.glyphs.length).toBe(GLYPHS.length);

    // People have portraits instead (tools/portraits).
    expect(index.categories["figures"]).toBeUndefined();
    for (const role of FIGURE_LINEUP) {
      const mesh = await loadGlbMesh(new Uint8Array(readFileSync(join(out, "figures", `${role}.glb`))));
      expect(mesh.indices.length / 3, role).toBeLessThanOrEqual(triangleBudget("figures", 1, 1));
      let top = 0;
      for (let i = 1; i < mesh.positions.length; i += 3) top = Math.max(top, mesh.positions[i] ?? 0);
      expect(top, role).toBeLessThanOrEqual(heightLimit("figures", 1, 1));
    }

    // The sheets that show them are drawn from these files.
    const lineup = await figureLineupItems(out);
    expect(lineup.map((i) => i.ground)).toEqual(["soil_dry", "floodplain_green", "dune_ochre"]);
    expect(lineup[0]?.footprint).toEqual([7, 2]);
    const iconEntries = iconSheetEntries(icons);
    expect(iconEntries.length).toBe(report.files / 2 - 2);
    expect(iconEntries.find((e) => e.title === "house_lot_tier2")?.detail).toBe("buildings  ICON OF house_lot");
    const glyphEntries = glyphSheetEntries(icons);
    expect(glyphEntries.map((e) => e.title)).toEqual(GLYPHS.map((g) => g.name));
    const sheet = renderIconSheet("TEST", glyphEntries.slice(0, 3), 2);
    expect(sheet.rgba.length).toBe(sheet.width * sheet.height * 4);
    expect(() => renderIconSheet("EMPTY", [], 2)).toThrow();
    expect(iconSheetEntries(tempDir("no-icons"))).toEqual([]);
    expect(await figureLineupItems(tempDir("no-figures"))).toEqual([]);
  });
});
