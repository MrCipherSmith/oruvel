// Recipes -> `.glb` files and the palette texture.
//
// Output layout under the output directory:
//   palette.png                    the palette texture (one block per slot)
//   <category>/<name>.glb          one file per (recipe, variant, slice)
//   icons/**                       rendered icons and glyph atlases (see icons.ts)
//
// The build is reproducible (AST-S2): recipes are read in sorted order, geometry is snapped to
// a grid, and nothing depends on the clock, so the same input gives byte-identical output.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  ASSET_CATEGORIES, PALETTE_TEXTURE, evaluateRecipe, listOutputs, paletteTexturePixels, parseRecipe, triangleCount,
  type AssetCategory, type Recipe,
} from "@rc/asset-kit";
import { PNG } from "pngjs";
import { listFiles } from "./files.js";
import { writeGlb } from "./glb.js";
import { buildIcons } from "./icons.js";
import { relativePosix } from "./paths.js";

export { listFiles } from "./files.js";

export interface BuiltAsset {
  readonly name: string;
  readonly id: string;
  readonly variant: string | null;
  readonly slice: number | null;
  readonly category: AssetCategory;
  readonly footprint: readonly [number, number];
  /** Recipe path relative to `labelRoot`. */
  readonly recipe: string;
  /** Output path relative to the output directory. */
  readonly file: string;
  readonly triangles: number;
  readonly vertices: number;
  readonly bytes: number;
}

/** Folder of the icons inside the output directory. */
export const ICONS_FOLDER = "icons";

export interface BuildOptions {
  readonly recipesDir: string;
  readonly outDir: string;
  /** Recipe paths are recorded relative to this directory (the repository root). */
  readonly labelRoot: string;
}

export function readRecipeFile(file: string): Recipe {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`${file}: not valid JSON (${(e as Error).message})`, { cause: e });
  }
  try {
    return parseRecipe(json);
  } catch (e) {
    throw new Error(`${file}: ${(e as Error).message}`, { cause: e });
  }
}

export function palettePng(): Uint8Array {
  const png = new PNG({ width: PALETTE_TEXTURE.size, height: PALETTE_TEXTURE.size });
  png.data.set(paletteTexturePixels());
  return new Uint8Array(PNG.sync.write(png));
}

export async function buildAssets(options: BuildOptions): Promise<BuiltAsset[]> {
  const outDir = resolve(options.outDir);
  const built: BuiltAsset[] = [];
  const seen = new Map<string, string>();
  const recipes: Recipe[] = [];
  for (const file of listFiles(options.recipesDir, ".json")) {
    const recipe = readRecipeFile(file);
    recipes.push(recipe);
    const recipePath = relativePosix(options.labelRoot, file);
    if (!file.endsWith(`${recipe.id}.json`)) {
      throw new Error(`${recipePath}: the file name must be the recipe id ("${recipe.id}.json")`);
    }
    for (const output of listOutputs(recipe)) {
      const key = `${recipe.category}/${output.name}`;
      const other = seen.get(key);
      if (other !== undefined) throw new Error(`${recipePath}: output "${key}" is also produced by ${other}`);
      seen.set(key, recipePath);
      const geometry = evaluateRecipe(recipe, output);
      const bytes = await writeGlb(geometry, {
        name: output.name,
        id: recipe.id,
        variant: output.variant,
        slice: output.slice,
        category: recipe.category,
        footprint: recipe.footprint,
        recipe: recipePath,
        attach: recipe.attach ?? {},
      });
      const rel = `${key}.glb`;
      mkdirSync(join(outDir, recipe.category), { recursive: true });
      writeFileSync(join(outDir, rel), bytes);
      built.push({
        name: output.name,
        id: recipe.id,
        variant: output.variant,
        slice: output.slice,
        category: recipe.category,
        footprint: recipe.footprint,
        recipe: recipePath,
        file: rel,
        triangles: triangleCount(geometry),
        vertices: geometry.slots.length,
        bytes: bytes.length,
      });
    }
  }
  // A mesh whose recipe is gone must not stay behind: it would ship without a source.
  for (const category of ASSET_CATEGORIES) {
    for (const stale of listFiles(join(outDir, category), ".glb")) {
      if (!seen.has(relativePosix(outDir, stale).replace(/\.glb$/, ""))) rmSync(stale);
    }
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "palette.png"), palettePng());
  buildIcons(recipes, join(outDir, ICONS_FOLDER));
  return built;
}
