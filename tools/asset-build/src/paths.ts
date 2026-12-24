import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Repository root, found from this file's place in it. */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

export const RECIPES_DIR = resolve(REPO_ROOT, "assets/recipes");
export const BUILT_DIR = resolve(REPO_ROOT, "assets/built");
export const SHEETS_DIR = resolve(BUILT_DIR, "sheets");
/** The same folder as `ICONS_FOLDER` of the build. */
export const ICONS_DIR = resolve(BUILT_DIR, "icons");
export const REPORTS_DIR = resolve(BUILT_DIR, "reports");

/** Forward-slash path of `file` relative to `root`, as written into built files and reports. */
export function relativePosix(root: string, file: string): string {
  const rel = resolve(file).slice(resolve(root).length + 1);
  return rel.split("\\").join("/");
}
