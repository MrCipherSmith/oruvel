import { partGeometry, slotIndex, slotLinear, linearToSrgbByte } from "@rc/asset-kit";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { Canvas, cameraBasis, shade } from "./raster.js";
import { buildAssets } from "./build.js";
import { RECIPES_DIR, REPO_ROOT } from "./paths.js";
import { categoryItems, encodePng, kitItems, mission2Items, renderSheet, setItems, tilingItems, toRasterMesh, tradeItems } from "./sheet.js";
import { tempDir } from "./testkit.js";

const QUAD = {
  positions: [-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1],
  normals: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  colours: [0.5, 0.4, 0.3, 0.5, 0.4, 0.3, 0.5, 0.4, 0.3, 0.5, 0.4, 0.3],
};

describe("contact-sheet rasteriser", () => {
  it("looks down from +X +Z at the style guide's tilt", () => {
    const basis = cameraBasis();
    expect(basis.toEye[0]).toBeCloseTo(basis.toEye[2], 9);
    expect(basis.toEye[1]).toBeCloseTo(Math.cos((55 * Math.PI) / 180), 9);
    expect(basis.up[1]).toBeGreaterThan(0);
    expect(basis.right[0]).toBeGreaterThan(0);
  });

  it("draws a face that looks at the camera, lit by the sun and ambient", () => {
    const canvas = new Canvas(40, 40, 1);
    canvas.draw({ ...QUAD, indices: [0, 1, 2, 0, 2, 3] }, { originX: 20, originY: 20, scale: 10 });
    const px = canvas.resolve();
    const o = (20 * 40 + 20) * 4;
    const lit = shade([0.5, 0.4, 0.3], 0, 1, 0);
    expect([px[o], px[o + 1], px[o + 2], px[o + 3]]).toEqual([...lit.map(linearToSrgbByte), 255]);
    expect(px[3]).toBe(0);
  });

  it("culls a face that looks away", () => {
    const canvas = new Canvas(40, 40, 1);
    canvas.draw({ ...QUAD, indices: [0, 2, 1, 0, 3, 2] }, { originX: 20, originY: 20, scale: 10 });
    expect(canvas.resolve().some((v) => v !== 0)).toBe(false);
  });

  it("keeps the nearer of two faces", () => {
    const canvas = new Canvas(40, 40, 1);
    const high = {
      positions: QUAD.positions.map((v, i) => (i % 3 === 1 ? 0.5 : v * 0.2)),
      normals: QUAD.normals,
      colours: QUAD.colours.map(() => 0.9),
      indices: [0, 1, 2, 0, 2, 3],
    };
    canvas.draw(high, { originX: 20, originY: 20, scale: 10 });
    canvas.draw({ ...QUAD, indices: [0, 1, 2, 0, 2, 3] }, { originX: 20, originY: 20, scale: 10 });
    const basis = cameraBasis();
    const y = Math.round(20 - basis.up[1] * 0.5 * 10);
    const px = canvas.resolve();
    expect(px[(y * 40 + 20) * 4]).toBe(linearToSrgbByte(shade([0.9, 0.9, 0.9], 0, 1, 0)[0]));
  });
});

describe("contact sheet", () => {
  it("draws every kit part into one PNG, the same each time", () => {
    const items = kitItems();
    expect(items.length).toBeGreaterThanOrEqual(10);
    const image = renderSheet("TEST SHEET", items.slice(0, 5), 3);
    const bytes = encodePng(image);
    expect(Array.from(bytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const png = PNG.sync.read(Buffer.from(bytes));
    expect([png.width, png.height]).toEqual([image.width, image.height]);
    expect(Buffer.from(encodePng(renderSheet("TEST SHEET", items.slice(0, 5), 3))).equals(Buffer.from(bytes))).toBe(true);
  });

  it("shows the item's palette colours", () => {
    const geometry = partGeometry("block", { slots: { side: "accent_madder", top: "accent_turquoise" } });
    const image = renderSheet("ONE", [{ title: "BLOCK", detail: "", mesh: toRasterMesh(geometry), footprint: [1, 1], road: true }]);
    const top = shade(slotLinear(slotIndex("accent_turquoise")), 0, 1, 0).map(linearToSrgbByte);
    let found = 0;
    for (let i = 0; i < image.rgba.length; i += 4) {
      if (image.rgba[i] === top[0] && image.rgba[i + 1] === top[1] && image.rgba[i + 2] === top[2]) found += 1;
    }
    expect(found).toBeGreaterThan(500);
    expect(() => renderSheet("EMPTY", [])).toThrow();
  });
});

describe("tiling previews", () => {
  it("lays the repository's ground pieces side by side and puts the mission 1 set in one scene", async () => {
    const out = tempDir("tiling");
    await buildAssets({ recipesDir: RECIPES_DIR, outDir: out, labelRoot: REPO_ROOT });
    const ground = await categoryItems(out, "ground");
    const triangles = (name: string): number => (ground.find((i) => i.title === name)?.mesh.indices.length ?? NaN) / 3;
    const tiling = await tilingItems(out);
    expect(tiling.map((i) => i.title)).toEqual([
      "road_dirt joined", "road_paved joined to road_dirt", "flood_plot_bare tiled", "flood_plot_sown tiled", "flood_plot_growing tiled", "flood_plot_ripe tiled",
    ]);
    // The path map has one lone patch, three dead ends, five straights, two corners, one tee and one crossing.
    expect((tiling[0]?.mesh.indices.length ?? 0) / 3).toBe(
      triangles("road_dirt_single") + 3 * triangles("road_dirt_end") + 5 * triangles("road_dirt_straight") +
      2 * triangles("road_dirt_corner") + triangles("road_dirt_tee") + triangles("road_dirt_cross"),
    );
    expect((tiling[5]?.mesh.indices.length ?? 0) / 3).toBe(6 * triangles("flood_plot_ripe"));
    expect(tiling[2]?.ground).toBe("floodplain_green");
    // Every stamp stays on its tiles: nothing reaches outside the preview's footprint.
    for (const item of [...tiling, ...(await setItems(out)), ...(await tradeItems(out)), ...(await mission2Items(out))]) {
      const p = item.mesh.positions;
      for (let i = 0; i < p.length; i += 3) {
        expect(Math.abs(p[i] ?? 0)).toBeLessThanOrEqual(item.footprint[0] / 2 + 1e-3);
        expect(Math.abs(p[i + 2] ?? 0)).toBeLessThanOrEqual(item.footprint[1] / 2 + 1e-3);
      }
    }
    expect((await setItems(out)).length).toBe(1);
    expect((await tradeItems(out)).length).toBe(1);
    expect((await mission2Items(out)).length).toBe(1);
  });

  it("leaves a preview out when its meshes are not built", async () => {
    const empty = tempDir("tiling-empty");
    expect(await tilingItems(empty)).toEqual([]);
    expect(await setItems(empty)).toEqual([]);
    expect(await tradeItems(empty)).toEqual([]);
    expect(await mission2Items(empty)).toEqual([]);
  });
});
