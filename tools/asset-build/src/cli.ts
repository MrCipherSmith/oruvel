// Command line of the asset build: `build`, `lint`, `sheet`.
//   pnpm assets        -> build   recipes -> assets/built/**.glb, palette.png and icons/**
//   pnpm assets:lint   -> lint    every built .glb, icon and glyph atlas against the style guide's limits
//   pnpm assets:sheet  -> sheet   one contact-sheet PNG per category, plus icons and glyphs, in assets/built/sheets

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ASSET_CATEGORIES } from "@rc/asset-kit";
import { buildAssets, listFiles } from "./build.js";
import { formatIconLintReport, lintIconsDirectory } from "./icon-lint.js";
import { glyphSheetEntries, iconSheetEntries, renderIconSheet } from "./icon-sheet.js";
import { formatLintReport, lintDirectory } from "./lint.js";
import { BUILT_DIR, ICONS_DIR, RECIPES_DIR, REPO_ROOT, REPORTS_DIR, SHEETS_DIR, relativePosix } from "./paths.js";
import {
  FIGURE_SHEET_SCALES, SHEET_SCALES, categoryItems, encodePng, figureLineupItems, kitItems, renderSheet, setItems, tilingItems, tradeItems,
  type SheetItem,
} from "./sheet.js";
import { STYLE_GUIDE, withPaletteTable } from "./style-guide.js";

async function build(): Promise<number> {
  const built = await buildAssets({ recipesDir: RECIPES_DIR, outDir: BUILT_DIR, labelRoot: REPO_ROOT });
  for (const asset of built) {
    console.log(`built ${asset.category}/${asset.name}.glb  ${asset.triangles} triangles, ${asset.vertices} vertices, ${asset.bytes} bytes`);
  }
  console.log(`asset build: ${built.length} meshes and palette.png written to ${relativePosix(REPO_ROOT, BUILT_DIR)}`);
  if (built.length === 0) {
    console.error("asset build: no recipes found");
    return 1;
  }
  console.log(`icon build: ${listFiles(ICONS_DIR, ".png").length} images and two index files written to ${relativePosix(REPO_ROOT, ICONS_DIR)}`);
  return 0;
}

async function lint(): Promise<number> {
  const report = await lintDirectory(BUILT_DIR);
  mkdirSync(REPORTS_DIR, { recursive: true });
  writeFileSync(join(REPORTS_DIR, "lint-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(formatLintReport(report));
  const icons = lintIconsDirectory(ICONS_DIR);
  writeFileSync(join(REPORTS_DIR, "icon-lint-report.json"), `${JSON.stringify(icons, null, 2)}\n`);
  console.log(formatIconLintReport(icons));
  if (report.files === 0 || icons.files === 0) {
    console.error("asset lint: nothing to check; run `pnpm assets` first");
    return 1;
  }
  return report.errors === 0 && icons.errors === 0 ? 0 : 1;
}

async function sheet(): Promise<number> {
  mkdirSync(SHEETS_DIR, { recursive: true });
  let written = 0;
  for (const category of ASSET_CATEGORIES) {
    const items = await categoryItems(BUILT_DIR, category);
    if (items.length === 0) continue;
    const file = join(SHEETS_DIR, `${category}.png`);
    const scales = category === "figures" ? FIGURE_SHEET_SCALES : SHEET_SCALES;
    writeFileSync(file, encodePng(renderSheet(`SILT AND SUN - ${category} - CONTACT SHEET`, items, category === "figures" ? 4 : 3, scales)));
    console.log(`contact sheet: ${file} (${items.length} items)`);
    written += 1;
  }
  const previews: readonly (readonly [string, string, readonly SheetItem[], number])[] = [
    ["tiling.png", "SILT AND SUN - TILING PREVIEWS - CONTACT SHEET", await tilingItems(BUILT_DIR), 3],
    ["set_m1.png", "SILT AND SUN - MISSION 1 SET - CONTACT SHEET", await setItems(BUILT_DIR), 1],
    ["set_trades.png", "SILT AND SUN - RIVER TRADES OF MISSION 2 AMONG THEIR NEIGHBOURS - CONTACT SHEET", await tradeItems(BUILT_DIR), 1],
    ["figures_lineup.png", "SILT AND SUN - WALKER ROLES SIDE BY SIDE - CONTACT SHEET", await figureLineupItems(BUILT_DIR), 1],
  ];
  for (const [name, heading, items, columns] of previews) {
    if (items.length === 0) continue;
    const file = join(SHEETS_DIR, name);
    writeFileSync(file, encodePng(renderSheet(heading, items, columns)));
    console.log(`contact sheet: ${file} (${items.length} items)`);
  }
  const iconSheets: readonly (readonly [string, string, ReturnType<typeof iconSheetEntries>, number])[] = [
    ["icons.png", "SILT AND SUN - RENDERED ICONS - CONTACT SHEET", iconSheetEntries(ICONS_DIR), 4],
    ["glyphs.png", "SILT AND SUN - GLYPH SHEET V1 - CONTACT SHEET", glyphSheetEntries(ICONS_DIR), 4],
  ];
  for (const [name, heading, entries, columns] of iconSheets) {
    if (entries.length === 0) continue;
    const file = join(SHEETS_DIR, name);
    writeFileSync(file, encodePng(renderIconSheet(heading, entries, columns)));
    console.log(`contact sheet: ${file} (${entries.length} items)`);
  }
  const kitFile = join(SHEETS_DIR, "kit.png");
  const kit = kitItems();
  writeFileSync(kitFile, encodePng(renderSheet("SILT AND SUN - KIT PARTS - CONTACT SHEET", kit, 4)));
  console.log(`contact sheet: ${kitFile} (${kit.length} items)`);
  if (written === 0) {
    console.error("contact sheet: no built meshes found; run `pnpm assets` first");
    return 1;
  }
  return 0;
}

/** Rewrites the palette table of docs/style-guide.md from the palette file (the single colour source). */
function paletteTable(): Promise<number> {
  writeFileSync(STYLE_GUIDE, withPaletteTable(readFileSync(STYLE_GUIDE, "utf8")));
  console.log(`palette table rewritten in ${relativePosix(REPO_ROOT, STYLE_GUIDE)}`);
  return Promise.resolve(0);
}

const commands: Readonly<Record<string, () => Promise<number>>> = { build, lint, sheet, "palette-table": paletteTable };
const command = commands[process.argv[2] ?? ""];
if (command === undefined) {
  console.error("usage: tsx src/cli.ts <build|lint|sheet|palette-table>");
  process.exitCode = 2;
} else {
  process.exitCode = await command();
}
