// @rc/asset-build: recipes -> `.glb`, rendered icons and glyph atlases, asset lint and contact
// sheets, all in Node.

export { ICONS_FOLDER, buildAssets, listFiles, palettePng, readRecipeFile } from "./build.js";
export type { BuildOptions, BuiltAsset } from "./build.js";
export { GENERATOR, loadGlbMesh, readGlbDocument, writeGlb } from "./glb.js";
export type { AssetMeta, LoadedMesh } from "./glb.js";
export { formatLintReport, lintDirectory, lintGlb } from "./lint.js";
export type { LintIssue, LintReport, LintResult, LintRule } from "./lint.js";
export { categoryItems, encodePng, kitItems, renderSheet, toRasterMesh } from "./sheet.js";
export type { SheetImage, SheetItem } from "./sheet.js";
export { Canvas, cameraBasis, shade } from "./raster.js";
export { ICON_CATEGORIES, buildIcons, iconColour, iconColourSet, iconTone, renderIcon } from "./icons.js";
export type { BuiltIcon, IconEntry, IconIndex } from "./icons.js";
export { GLYPHS, glyphIndex, renderGlyph, renderGlyphAtlas } from "./glyphs.js";
export type { Glyph, GlyphGroup, GlyphIndex } from "./glyphs.js";
export { formatIconLintReport, lintIconPng, lintIconsDirectory } from "./icon-lint.js";
export type { IconLintIssue, IconLintReport, IconLintRule } from "./icon-lint.js";
