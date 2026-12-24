// Recipes: the data files that describe a building, prop or monument as placements of kit parts.
//
// A recipe may have variants (housing tiers, emblem variants: AST-M9) and `progress` slices
// (monument stages). One mesh is built per (variant, slice). A recipe never contains a raw
// colour: placements name palette slots, and a variant may swap one slot for another.
//
// Frame of a recipe: +Y up, origin at the centre of the footprint on the ground, front (the
// default road side) towards +Z. A footprint of [w, d] tiles spans x in [-w/2, w/2] and
// z in [-d/2, d/2].

import { finalize, Soup, type Geometry, type Vec3 } from "./geometry.js";
import { isSlotName, type SlotName } from "./palette.js";
import { buildPart, getPart, resolveParams, resolveSlots } from "./parts/index.js";
import { ASSET_CATEGORIES, type AssetCategory } from "./style.js";
import { PATH_PIECES, pathPlacement } from "./tiling.js";

export const RECIPE_SCHEMA_VERSION = 1;

export interface Placement {
  readonly part: string;
  /** Position of the part's local origin. Default [0, 0, 0]. */
  readonly at?: Vec3;
  /** Rotation about +Y in degrees (positive turns +Z towards +X). */
  readonly rotY?: number;
  /** Uniform scale. Prefer params; scale is for small props. */
  readonly scale?: number;
  readonly params?: Readonly<Record<string, number>>;
  /** Colour role of the part -> palette slot name. */
  readonly slots?: Readonly<Record<string, SlotName>>;
  readonly seed?: number;
  /** If present, the placement exists only in these variants. */
  readonly only?: readonly string[];
  /** If present, the placement exists in slices `from` (default 1) up to but not including `until`. */
  readonly progress?: { readonly from?: number; readonly until?: number };
  readonly note?: string;
}

export interface Variant {
  readonly id: string;
  readonly note?: string;
  /** Palette slot -> palette slot, applied to every placement of this variant. */
  readonly swap?: Readonly<Record<string, SlotName>>;
}

export interface Recipe {
  readonly schema: typeof RECIPE_SCHEMA_VERSION;
  /** Catalogue id of the building, prop or monument. */
  readonly id: string;
  readonly category: AssetCategory;
  /** Footprint in tiles: [width along X, depth along Z]. */
  readonly footprint: readonly [number, number];
  readonly note?: string;
  readonly variants?: readonly Variant[];
  /** Number of progress slices (monument stages). */
  readonly progress?: { readonly slices: number };
  /**
   * What stands for the whole recipe in the interface (its icon); one of the two. `variant`: that
   * variant (default: the first). `path`: for a path kind, a small map of path tiles ("#") and
   * empty tiles ("."), first row farthest (-Z), laid with the recipe's six pieces by `pathPlacement`.
   */
  readonly icon?: { readonly variant?: string; readonly path?: readonly string[] };
  /** Named points for the renderer: door tile side, smoke, flag and so on. */
  readonly attach?: Readonly<Record<string, Vec3>>;
  readonly parts: readonly Placement[];
}

/** One mesh a recipe produces. */
export interface RecipeOutput {
  /** File name without extension: `id`, `id_variant`, `id_p2`, `id_variant_p2`. */
  readonly name: string;
  readonly variant: string | null;
  readonly slice: number | null;
}

const ID = /^[a-z][a-z0-9_]*$/;

class RecipeError extends Error {}

function fail(path: string, message: string): never {
  throw new RecipeError(`Recipe ${path}: ${message}`);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function checkKeys(obj: Record<string, unknown>, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) fail(path, `unknown key "${key}" (allowed: ${allowed.join(", ")})`);
  }
}

function readNumber(v: unknown, path: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) fail(path, "must be a number");
  return v;
}

function readVec3(v: unknown, path: string): Vec3 {
  if (!Array.isArray(v) || v.length !== 3) fail(path, "must be [x, y, z]");
  return [readNumber(v[0], `${path}[0]`), readNumber(v[1], `${path}[1]`), readNumber(v[2], `${path}[2]`)];
}

function readSlotName(v: unknown, path: string): SlotName {
  if (typeof v !== "string" || !isSlotName(v)) {
    fail(path, `${JSON.stringify(v)} is not a palette slot name (raw colours are not allowed in recipes)`);
  }
  return v;
}

function readOptionalNote(obj: Record<string, unknown>, path: string): { note?: string } {
  if (obj["note"] === undefined) return {};
  if (typeof obj["note"] !== "string") fail(`${path}.note`, "must be a string");
  return { note: obj["note"] };
}

function readVariant(v: unknown, path: string): Variant {
  if (!isRecord(v)) fail(path, "must be an object");
  checkKeys(v, ["id", "note", "swap"], path);
  const id = v["id"];
  if (typeof id !== "string" || !ID.test(id)) fail(`${path}.id`, "must be lower-case letters, digits and underscores");
  let swap: Record<string, SlotName> | undefined;
  if (v["swap"] !== undefined) {
    if (!isRecord(v["swap"])) fail(`${path}.swap`, "must be an object of slot -> slot");
    swap = {};
    for (const [from, to] of Object.entries(v["swap"])) {
      readSlotName(from, `${path}.swap key`);
      swap[from] = readSlotName(to, `${path}.swap.${from}`);
    }
  }
  return { id, ...readOptionalNote(v, path), ...(swap === undefined ? {} : { swap }) };
}

function readPlacement(v: unknown, path: string, variantIds: readonly string[], slices: number | null): Placement {
  if (!isRecord(v)) fail(path, "must be an object");
  checkKeys(v, ["part", "at", "rotY", "scale", "params", "slots", "seed", "only", "progress", "note"], path);
  const part = v["part"];
  if (typeof part !== "string") fail(`${path}.part`, "must be a part name");
  let def;
  try {
    def = getPart(part);
  } catch (e) {
    fail(`${path}.part`, (e as Error).message);
  }
  const out: { -readonly [K in keyof Placement]: Placement[K] } = { part };
  if (v["at"] !== undefined) out.at = readVec3(v["at"], `${path}.at`);
  if (v["rotY"] !== undefined) out.rotY = readNumber(v["rotY"], `${path}.rotY`);
  if (v["scale"] !== undefined) {
    const scale = readNumber(v["scale"], `${path}.scale`);
    if (scale <= 0) fail(`${path}.scale`, "must be greater than zero");
    out.scale = scale;
  }
  if (v["seed"] !== undefined) {
    const seed = readNumber(v["seed"], `${path}.seed`);
    if (!Number.isInteger(seed) || seed < 0) fail(`${path}.seed`, "must be a whole number, zero or more");
    out.seed = seed;
  }
  if (v["params"] !== undefined) {
    if (!isRecord(v["params"])) fail(`${path}.params`, "must be an object");
    const params: Record<string, number> = {};
    for (const [key, value] of Object.entries(v["params"])) params[key] = readNumber(value, `${path}.params.${key}`);
    try {
      resolveParams(def, params);
    } catch (e) {
      fail(`${path}.params`, (e as Error).message);
    }
    out.params = params;
  }
  if (v["slots"] !== undefined) {
    if (!isRecord(v["slots"])) fail(`${path}.slots`, "must be an object");
    const slots: Record<string, SlotName> = {};
    for (const [role, value] of Object.entries(v["slots"])) slots[role] = readSlotName(value, `${path}.slots.${role}`);
    try {
      resolveSlots(def, slots);
    } catch (e) {
      fail(`${path}.slots`, (e as Error).message);
    }
    out.slots = slots;
  }
  if (v["only"] !== undefined) {
    const only = v["only"];
    if (!Array.isArray(only) || only.length === 0) fail(`${path}.only`, "must be a non-empty list of variant ids");
    const ids: string[] = [];
    for (const id of only) {
      if (typeof id !== "string" || !variantIds.includes(id)) fail(`${path}.only`, `"${String(id)}" is not a variant of this recipe`);
      ids.push(id);
    }
    out.only = ids;
  }
  if (v["progress"] !== undefined) {
    const pr = v["progress"];
    if (slices === null) fail(`${path}.progress`, "the recipe has no progress slices");
    if (!isRecord(pr)) fail(`${path}.progress`, "must be an object");
    checkKeys(pr, ["from", "until"], `${path}.progress`);
    const from = pr["from"] === undefined ? 1 : readNumber(pr["from"], `${path}.progress.from`);
    const until = pr["until"] === undefined ? slices + 1 : readNumber(pr["until"], `${path}.progress.until`);
    if (!Number.isInteger(from) || !Number.isInteger(until) || from < 1 || until > slices + 1 || from >= until) {
      fail(`${path}.progress`, `needs 1 <= from < until <= ${slices + 1}`);
    }
    out.progress = { from, until };
  }
  return { ...out, ...readOptionalNote(v, path) };
}

/** Validates parsed JSON against the recipe schema. Throws an error that names the faulty field. */
export function parseRecipe(json: unknown): Recipe {
  if (!isRecord(json)) fail("(root)", "must be an object");
  checkKeys(json, ["schema", "id", "category", "footprint", "note", "variants", "progress", "icon", "attach", "parts"], "(root)");
  if (json["schema"] !== RECIPE_SCHEMA_VERSION) fail("schema", `must be ${RECIPE_SCHEMA_VERSION}`);
  const id = json["id"];
  if (typeof id !== "string" || !ID.test(id)) fail("id", "must be lower-case letters, digits and underscores");
  const category = json["category"];
  if (typeof category !== "string" || !(ASSET_CATEGORIES as readonly string[]).includes(category)) {
    fail("category", `must be one of ${ASSET_CATEGORIES.join(", ")}`);
  }
  const fp = json["footprint"];
  if (!Array.isArray(fp) || fp.length !== 2) fail("footprint", "must be [width, depth] in tiles");
  const w = readNumber(fp[0], "footprint[0]");
  const d = readNumber(fp[1], "footprint[1]");
  if (!Number.isInteger(w) || !Number.isInteger(d) || w < 1 || d < 1 || w > 16 || d > 16) {
    fail("footprint", "width and depth must be whole numbers from 1 to 16");
  }

  const variants: Variant[] = [];
  if (json["variants"] !== undefined) {
    if (!Array.isArray(json["variants"]) || json["variants"].length === 0) fail("variants", "must be a non-empty list");
    json["variants"].forEach((v: unknown, i: number) => {
      const variant = readVariant(v, `variants[${i}]`);
      if (variants.some((other) => other.id === variant.id)) fail(`variants[${i}].id`, `"${variant.id}" is used twice`);
      variants.push(variant);
    });
  }

  let slices: number | null = null;
  if (json["progress"] !== undefined) {
    const pr = json["progress"];
    if (!isRecord(pr)) fail("progress", "must be an object");
    checkKeys(pr, ["slices"], "progress");
    slices = readNumber(pr["slices"], "progress.slices");
    if (!Number.isInteger(slices) || slices < 2 || slices > 12) fail("progress.slices", "must be a whole number from 2 to 12");
  }

  let icon: { variant?: string; path?: readonly string[] } | undefined;
  if (json["icon"] !== undefined) {
    const ic = json["icon"];
    if (!isRecord(ic)) fail("icon", "must be an object");
    checkKeys(ic, ["variant", "path"], "icon");
    if ((ic["variant"] === undefined) === (ic["path"] === undefined)) fail("icon", "needs exactly one of variant and path");
    if (ic["variant"] !== undefined) {
      const variant = ic["variant"];
      if (typeof variant !== "string" || !variants.some((v) => v.id === variant)) fail("icon.variant", "must be a variant of this recipe");
      icon = { variant };
    } else {
      const rows = ic["path"];
      if (!Array.isArray(rows) || rows.length === 0 || rows.length > 5) fail("icon.path", "must be 1 to 5 rows of text");
      const path: string[] = [];
      for (const row of rows as unknown[]) {
        if (typeof row !== "string" || !/^[#.]{1,5}$/.test(row) || row.length !== (rows[0] as string).length) {
          fail("icon.path", 'rows must be equally long, 1 to 5 characters of "#" (path) and "." (empty)');
        }
        path.push(row);
      }
      if (!path.some((row) => row.includes("#"))) fail("icon.path", "has no path tile");
      if (w !== 1 || d !== 1) fail("icon.path", "needs a 1x1 footprint");
      for (const piece of PATH_PIECES) {
        if (!variants.some((v) => v.id === piece)) fail("icon.path", `needs the six path pieces as variants; "${piece}" is missing`);
      }
      icon = { path };
    }
  }

  let attach: Record<string, Vec3> | undefined;
  if (json["attach"] !== undefined) {
    if (!isRecord(json["attach"])) fail("attach", "must be an object of name -> [x, y, z]");
    attach = {};
    for (const [name, point] of Object.entries(json["attach"])) {
      if (!ID.test(name)) fail(`attach.${name}`, "name must be lower-case letters, digits and underscores");
      attach[name] = readVec3(point, `attach.${name}`);
    }
  }

  if (!Array.isArray(json["parts"]) || json["parts"].length === 0) fail("parts", "must be a non-empty list");
  const variantIds = variants.map((v) => v.id);
  const parts = json["parts"].map((p: unknown, i: number) => readPlacement(p, `parts[${i}]`, variantIds, slices));

  return {
    schema: RECIPE_SCHEMA_VERSION,
    id,
    category: category as AssetCategory,
    footprint: [w, d],
    ...readOptionalNote(json, "(root)"),
    ...(variants.length === 0 ? {} : { variants }),
    ...(slices === null ? {} : { progress: { slices } }),
    ...(icon === undefined ? {} : { icon }),
    ...(attach === undefined ? {} : { attach }),
    parts,
  };
}

/** The meshes a recipe produces, in a fixed order: variants in file order, slices ascending. */
export function listOutputs(recipe: Recipe): RecipeOutput[] {
  const variants: (string | null)[] = recipe.variants === undefined ? [null] : recipe.variants.map((v) => v.id);
  const slices: (number | null)[] = recipe.progress === undefined
    ? [null]
    : Array.from({ length: recipe.progress.slices }, (_, i) => i + 1);
  const out: RecipeOutput[] = [];
  for (const variant of variants) {
    for (const slice of slices) {
      const name = recipe.id + (variant === null ? "" : `_${variant}`) + (slice === null ? "" : `_p${slice}`);
      out.push({ name, variant, slice });
    }
  }
  return out;
}

/**
 * The output that stands for the whole recipe in the interface: the `icon` variant, else the
 * first variant; of a recipe with progress slices, the finished one.
 */
export function iconOutput(recipe: Recipe): RecipeOutput {
  const outputs = listOutputs(recipe);
  const variant = recipe.icon?.variant ?? outputs[0]?.variant ?? null;
  const output = outputs.filter((o) => o.variant === variant).at(-1);
  if (output === undefined) throw new Error(`Recipe ${recipe.id} has no output`);
  return output;
}

/** Builds the triangle soup of one output of a recipe. */
export function evaluateRecipeSoup(recipe: Recipe, output: Pick<RecipeOutput, "variant" | "slice">): Soup {
  const variant = output.variant === null ? undefined : recipe.variants?.find((v) => v.id === output.variant);
  if (output.variant !== null && variant === undefined) throw new Error(`Recipe ${recipe.id} has no variant "${output.variant}"`);
  if ((output.slice === null) !== (recipe.progress === undefined)) {
    throw new Error(`Recipe ${recipe.id}: a slice is needed exactly when the recipe has progress slices`);
  }
  const soup = new Soup();
  recipe.parts.forEach((placement, i) => {
    if (placement.only !== undefined && (output.variant === null || !placement.only.includes(output.variant))) return;
    if (placement.progress !== undefined && output.slice !== null) {
      const from = placement.progress.from ?? 1;
      const until = placement.progress.until ?? Infinity;
      if (output.slice < from || output.slice >= until) return;
    }
    let part: Soup;
    try {
      part = buildPart(
        placement.part,
        {
          ...(placement.params === undefined ? {} : { params: placement.params }),
          ...(placement.slots === undefined ? {} : { slots: placement.slots }),
          seed: placement.seed ?? i + 1,
        },
        variant?.swap ?? {},
      );
    } catch (e) {
      throw new Error(`Recipe ${recipe.id} parts[${i}] (${placement.part}): ${(e as Error).message}`, { cause: e });
    }
    soup.append(part, {
      ...(placement.at === undefined ? {} : { at: placement.at }),
      ...(placement.rotY === undefined ? {} : { rotY: placement.rotY }),
      ...(placement.scale === undefined ? {} : { scale: placement.scale }),
    });
  });
  if (soup.triangleCount === 0) throw new Error(`Recipe ${recipe.id}: output has no geometry`);
  return soup;
}

/** Builds the finished mesh of one output of a recipe. */
export function evaluateRecipe(recipe: Recipe, output: Pick<RecipeOutput, "variant" | "slice">): Geometry {
  return finalize(evaluateRecipeSoup(recipe, output));
}

/**
 * The picture that stands for a whole recipe in the interface. Usually it is one of the
 * recipe's outputs (`iconOutput`); a path kind is shown as a short stretch of path laid from
 * its pieces, under the recipe's bare id.
 */
export function evaluateRecipeIcon(recipe: Recipe): { readonly name: string; readonly geometry: Geometry } {
  const rows = recipe.icon?.path;
  if (rows === undefined) {
    const output = iconOutput(recipe);
    return { name: output.name, geometry: evaluateRecipe(recipe, output) };
  }
  const depth = rows.length;
  const width = rows[0]?.length ?? 0;
  const isPath = (i: number, j: number): boolean => rows[j]?.[i] === "#";
  const soup = new Soup();
  for (let j = 0; j < depth; j++) {
    for (let i = 0; i < width; i++) {
      if (!isPath(i, j)) continue;
      const { piece, rotY } = pathPlacement(isPath(i, j + 1), isPath(i + 1, j), isPath(i, j - 1), isPath(i - 1, j));
      soup.append(evaluateRecipeSoup(recipe, { variant: piece, slice: null }), { at: [-width / 2 + i + 0.5, 0, -depth / 2 + j + 0.5], rotY });
    }
  }
  return { name: recipe.id, geometry: finalize(soup) };
}
