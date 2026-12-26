// Helpers shared by the asset-build tests. Tests write only into fresh temporary directories,
// which go when the test file that made them is through, passed or failed.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Document } from "@gltf-transform/core";
import { NodeIO } from "@gltf-transform/core";
import { evaluateRecipe, listOutputs, parseRecipe } from "@rc/asset-kit";
import { afterAll } from "vitest";
import { writeGlb } from "./glb.js";

const made: string[] = [];
afterAll(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

export function tempDir(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), `rc-${label}-`));
  made.push(dir);
  return dir;
}

export const HUT_RECIPE = {
  schema: 1,
  id: "test_hut",
  category: "buildings",
  footprint: [1, 1],
  attach: { door: [0, 0, 0.5] },
  parts: [
    { part: "battered_wall", params: { w: 0.8, d: 0.8, h: 0.6 } },
    { part: "flat_roof", at: [0, 0.6, 0], params: { w: 0.76, d: 0.76 } },
    { part: "doorway", at: [0, 0, 0.4], params: { w: 0.2, h: 0.36, depth: 0.06, frame: 0.05 } },
    { part: "palm", at: [-0.3, 0, 0.3], params: { h: 0.5, spread: 0.18, lean: 0.02 } },
  ],
};

/** Writes recipes (objects) into `<dir>/<category>/<id>.json` and returns the directory. */
export function writeRecipes(dir: string, recipes: readonly ({ id: string; category: string } & Record<string, unknown>)[]): string {
  for (const recipe of recipes) {
    mkdirSync(join(dir, recipe.category), { recursive: true });
    writeFileSync(join(dir, recipe.category, `${recipe.id}.json`), JSON.stringify(recipe, null, 2));
  }
  return dir;
}

/** Builds the first output of a recipe object straight to bytes. */
export async function glbOf(recipeJson: unknown): Promise<Uint8Array> {
  const recipe = parseRecipe(JSON.parse(JSON.stringify(recipeJson)));
  const output = listOutputs(recipe)[0];
  if (output === undefined) throw new Error("no output");
  return writeGlb(evaluateRecipe(recipe, output), {
    name: output.name,
    id: recipe.id,
    variant: output.variant,
    slice: output.slice,
    category: recipe.category,
    footprint: recipe.footprint,
    recipe: `assets/recipes/${recipe.category}/${recipe.id}.json`,
    attach: recipe.attach ?? {},
  });
}

/** Reads a `.glb`, lets the test damage it, and writes it back. */
export async function tamper(bytes: Uint8Array, change: (doc: Document) => void): Promise<Uint8Array> {
  const io = new NodeIO();
  const doc = await io.readBinary(bytes);
  change(doc);
  return io.writeBinary(doc);
}
