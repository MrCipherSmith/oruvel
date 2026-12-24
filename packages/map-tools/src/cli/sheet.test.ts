import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { generateMap } from "../generator/generate";
import { previewLegend, renderPreview } from "../preview";
import { rankSheets, scoreMap } from "../score";
import { HAND_RULES, SMALL_PARAMS, handMap, missionSpec } from "../test-support";
import { renderMapSheet } from "./map-sheet";
import { encodePng } from "./png";
import { renderContactSheet } from "./sheet";

describe("preview, score sheet and contact sheet", () => {
  it("draws a preview at the asked scale in palette colours", () => {
    const preview = renderPreview(handMap(), 4);
    expect([preview.width, preview.height]).toEqual([128, 128]);
    expect(preview.rgba.length).toBe(128 * 128 * 4);
    // A river tile away from any mark: the palette's clear-river blue, or a shade towards its mid blue.
    const o = (10 * 4 * 128 + 3 * 4 + 1) * 4;
    expect(preview.rgba[o + 2] as number).toBeGreaterThan(preview.rgba[o] as number);
    for (let i = 3; i < preview.rgba.length; i += 4) expect(preview.rgba[i]).toBe(255);
  });

  it("is the same picture on two runs", () => {
    const { map } = generateMap({ id: "small", nameKey: "map.small.name", seed: 12, params: SMALL_PARAMS });
    expect(renderPreview(map, 3).rgba).toEqual(renderPreview(map, 3).rgba);
  });

  it("scores a map from 0 to 100 and ranks valid maps first", () => {
    const weights = missionSpec("m01-naveth").score;
    const good = scoreMap(handMap(), "aaaaaaaa", HAND_RULES, { ...weights, floodplainTarget: 320 });
    expect(good.valid).toBe(true);
    expect(good.parts.plain).toBe(100);
    expect(good.parts.gentle).toBe(100);
    expect(good.total).toBeGreaterThan(0);
    expect(good.total).toBeLessThanOrEqual(100);
    const failed = { ...scoreMap(handMap(), "bbbbbbbb", { ...HAND_RULES, minBuildableRegion: 9999 }, weights), total: 100, seed: 1 };
    expect(failed.valid).toBe(false);
    const lower = { ...good, total: good.total - 1, seed: 2 };
    expect(rankSheets([failed, lower, good]).map((sheet) => sheet.seed)).toEqual([good.seed, 2, 1]);
  });

  it("puts every candidate on one sheet and writes it as a PNG", () => {
    const spec = missionSpec("m01-naveth");
    const entries = [3, 4, 5].map((seed) => {
      const { map } = generateMap({ id: "small", nameKey: "map.small.name", seed, params: SMALL_PARAMS });
      return { sheet: scoreMap(map, "00000000", spec.rules, spec.score), preview: renderPreview(map, 2) };
    });
    const sheet = renderContactSheet("TEST", entries, 2);
    expect(sheet.width).toBeGreaterThan(2 * 128);
    expect(sheet.height).toBeGreaterThan(2 * 96);
    const png = PNG.sync.read(Buffer.from(encodePng(sheet)));
    expect([png.width, png.height]).toEqual([sheet.width, sheet.height]);
  });

  it("lists in the legend what the map has, with tile counts", () => {
    const legend = previewLegend(handMap());
    const line = (start: string): { label: string; tiles: number } | undefined => legend.find((entry) => entry.label.startsWith(start));
    expect(line("RIVER")).toMatchObject({ label: "RIVER (LOW WATER AT STEP 3)", tiles: 4 * 32, mark: "ground" });
    expect(legend.filter((entry) => entry.label.startsWith("FLOODPLAIN")).map((entry) => entry.tiles)).toEqual([64, 64, 64, 64, 64]);
    expect(line("LOW BANK LAND")?.tiles).toBe(32);
    expect(line("DRY LAND")?.tiles).toBe(15 * 32);
    expect(line("ROCK")?.tiles).toBe(2 * 32);
    expect(line("RESOURCE: CLAY")).toMatchObject({ tiles: 6, mark: "spot" });
    expect(line("MONUMENT RESERVE")?.label).toBe("MONUMENT RESERVE 4X3");
    expect(line("ENTRY")?.label).toBe("ENTRY AT 24,0");
    expect(line("EXIT")?.label).toBe("EXIT AT 24,31");
    // Nothing the map lacks: the hand-written map has no marsh, dune or decor.
    expect(legend.some((entry) => /MARSH|DUNE|DECOR/.test(entry.label))).toBe(false);
    // Every ground tile is counted once.
    expect(legend.filter((entry) => entry.mark === "ground").reduce((sum, entry) => sum + entry.tiles, 0)).toBe(32 * 32);
  });

  it("draws one map with its legend on a sheet, the same on two runs", () => {
    const map = handMap();
    const sheet = renderMapSheet(map, "0123abcd", 8);
    expect(sheet.width).toBeGreaterThan(32 * 8);
    expect(sheet.height).toBeGreaterThan(32 * 8);
    expect(sheet.rgba.length).toBe(sheet.width * sheet.height * 4);
    for (let i = 3; i < sheet.rgba.length; i += 4) if (sheet.rgba[i] !== 255) throw new Error("a pixel of the sheet is not opaque");
    expect(renderMapSheet(map, "0123abcd", 8).rgba).toEqual(sheet.rgba);
    const png = PNG.sync.read(Buffer.from(encodePng(sheet)));
    expect([png.width, png.height]).toEqual([sheet.width, sheet.height]);
  });
});
