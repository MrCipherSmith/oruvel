// @rc/asset-kit: the palette, the style constants, the kit of parts and the recipe schema.
// Pure TypeScript: no engine, DOM or Node imports (AST-M3), so the same code runs in the asset
// build and in a browser preview.

export * from "./palette.js";
export * from "./style.js";
export * from "./geometry.js";
export * from "./rng.js";
export * from "./recipe.js";
export * from "./tiling.js";
export { PARTS, PART_NAMES, getPart, buildPart, partGeometry, resolveParams, resolveSlots } from "./parts/index.js";
export type { ParamSpec, PartDef, PartCall } from "./parts/index.js";
