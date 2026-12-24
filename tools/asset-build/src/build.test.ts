import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PALETTE, PALETTE_TEXTURE, slotSrgb } from "@rc/asset-kit";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import { buildAssets, listFiles } from "./build.js";
import { loadGlbMesh, readGlbDocument } from "./glb.js";
import { RECIPES_DIR, REPO_ROOT, relativePosix } from "./paths.js";
import { HUT_RECIPE, tempDir, writeRecipes } from "./testkit.js";

const TIERED = {
  ...HUT_RECIPE,
  id: "test_tiers",
  variants: [{ id: "low" }, { id: "high", swap: { mud_brick_mid: "lime_wash" } }],
  parts: [
    ...HUT_RECIPE.parts,
    { part: "block", at: [0.2, 0, -0.2], params: { w: 0.2, d: 0.2, h: 1.2 }, only: ["high"] },
  ],
};

async function buildFixture(): Promise<{ root: string; out: string; built: Awaited<ReturnType<typeof buildAssets>> }> {
  const root = tempDir("build");
  const recipesDir = writeRecipes(join(root, "assets/recipes"), [HUT_RECIPE, TIERED]);
  const out = join(root, "assets/built");
  return { root, out, built: await buildAssets({ recipesDir, outDir: out, labelRoot: root }) };
}

describe("asset build", () => {
  it("builds recipes to .glb from Node with glTF-Transform (AST-M1, AST-M2)", async () => {
    const { out, built } = await buildFixture();
    expect(built.map((b) => b.file)).toEqual(["buildings/test_hut.glb", "buildings/test_tiers_low.glb", "buildings/test_tiers_high.glb"]);
    const bytes = new Uint8Array(readFileSync(join(out, "buildings/test_hut.glb")));
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("glTF");
    expect(new DataView(bytes.buffer).getUint32(4, true)).toBe(2);
    expect(new DataView(bytes.buffer).getUint32(8, true)).toBe(bytes.length);

    const doc = await readGlbDocument(bytes);
    const root = doc.getRoot();
    expect(root.listMaterials().map((m) => m.getName())).toEqual(["palette-lit"]);
    expect(root.listTextures().length).toBe(0);
    const node = root.listNodes()[0];
    expect(node?.getExtras()["rc"]).toEqual({
      id: "test_hut", variant: null, slice: null, category: "buildings", footprint: [1, 1],
      recipe: "assets/recipes/buildings/test_hut.json", paletteVersion: 0, attach: { door: [0, 0, 0.5] },
    });
    const mesh = await loadGlbMesh(bytes);
    expect(mesh.indices.length / 3).toBe(built[0]?.triangles);
    expect(mesh.positions.length / 3).toBe(built[0]?.vertices);
    expect(mesh.footprint).toEqual([1, 1]);
  });

  it("gives byte-identical output for the same input (AST-S2)", async () => {
    const a = await buildFixture();
    const b = await buildFixture();
    const files = listFiles(a.out, "").map((f) => relativePosix(a.out, f));
    expect(files).toEqual([
      "buildings/test_hut.glb", "buildings/test_tiers_high.glb", "buildings/test_tiers_low.glb",
      "icons/buildings/128/test_hut.png", "icons/buildings/128/test_tiers_high.png", "icons/buildings/128/test_tiers_low.png",
      "icons/buildings/64/test_hut.png", "icons/buildings/64/test_tiers_high.png", "icons/buildings/64/test_tiers_low.png",
      "icons/glyphs/glyphs.json", "icons/glyphs/glyphs_24.png", "icons/glyphs/glyphs_48.png", "icons/index.json",
      "palette.png",
    ]);
    for (const file of files) {
      expect(readFileSync(join(a.out, file)).equals(readFileSync(join(b.out, file))), file).toBe(true);
    }
  });

  it("builds the repository's own recipes twice with identical bytes", async () => {
    const outA = tempDir("real-a");
    const outB = tempDir("real-b");
    const builtA = await buildAssets({ recipesDir: RECIPES_DIR, outDir: outA, labelRoot: REPO_ROOT });
    await buildAssets({ recipesDir: RECIPES_DIR, outDir: outB, labelRoot: REPO_ROOT });
    expect(builtA.length).toBeGreaterThanOrEqual(3);
    for (const asset of builtA) {
      expect(readFileSync(join(outA, asset.file)).equals(readFileSync(join(outB, asset.file))), asset.file).toBe(true);
    }
    expect(readFileSync(join(outA, "palette.png")).equals(readFileSync(join(outB, "palette.png")))).toBe(true);
    const icons = listFiles(join(outA, "icons"), "").map((f) => relativePosix(outA, f));
    expect(icons.length).toBeGreaterThan(20);
    expect(listFiles(join(outB, "icons"), "").map((f) => relativePosix(outB, f))).toEqual(icons);
    for (const file of icons) expect(readFileSync(join(outA, file)).equals(readFileSync(join(outB, file))), file).toBe(true);
  });

  it("writes the palette texture with one block per slot", async () => {
    const { out } = await buildFixture();
    const png = PNG.sync.read(readFileSync(join(out, "palette.png")));
    expect([png.width, png.height]).toEqual([PALETTE_TEXTURE.size, PALETTE_TEXTURE.size]);
    const last = PALETTE.length - 1;
    const x = (last % PALETTE_TEXTURE.columns) * PALETTE_TEXTURE.block + 1;
    const y = Math.floor(last / PALETTE_TEXTURE.columns) * PALETTE_TEXTURE.block + 1;
    const o = (y * png.width + x) * 4;
    expect([png.data[o], png.data[o + 1], png.data[o + 2]]).toEqual([...slotSrgb(last)]);
  });

  it("removes a mesh whose recipe is gone", async () => {
    const { root, out } = await buildFixture();
    const stale = join(out, "buildings/old_thing.glb");
    writeFileSync(stale, "stale");
    await buildAssets({ recipesDir: join(root, "assets/recipes"), outDir: out, labelRoot: root });
    expect(existsSync(stale)).toBe(false);
    expect(existsSync(join(out, "buildings/test_hut.glb"))).toBe(true);
  });

  it("stops on a bad recipe and names the file and the field", async () => {
    const root = tempDir("bad");
    const recipesDir = writeRecipes(join(root, "recipes"), [{ ...HUT_RECIPE, parts: [{ part: "battered_wall", slots: { wall: "#AA0000" } }] }]);
    await expect(buildAssets({ recipesDir, outDir: join(root, "out"), labelRoot: root }))
      .rejects.toThrow(/test_hut\.json: Recipe parts\[0\]\.slots\.wall: "#AA0000" is not a palette slot name/);

    const misnamed = tempDir("misnamed");
    writeRecipes(join(misnamed, "recipes"), [{ ...HUT_RECIPE, id: "other" }]);
    writeFileSync(join(misnamed, "recipes/buildings/wrong_name.json"), JSON.stringify(HUT_RECIPE));
    await expect(buildAssets({ recipesDir: join(misnamed, "recipes"), outDir: join(misnamed, "out"), labelRoot: misnamed }))
      .rejects.toThrow(/file name must be the recipe id/);
  });

  it("uses no engine exporter (AST-X4)", () => {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "tools/asset-build/package.json"), "utf8")) as {
      dependencies?: Record<string, string>; devDependencies?: Record<string, string>;
    };
    const names = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})];
    expect(names.some((n) => n.includes("babylon") || n.includes("three") || n.includes("godot"))).toBe(false);
  });
});
