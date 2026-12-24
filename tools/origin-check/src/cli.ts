// `pnpm origin-check`: runs the five origin rules over the repository. Exit code 1 on any error.
// Built assets are not committed for now, so run `pnpm assets` first.

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatOriginReport, readConfig, runOriginCheck } from "./check.js";

// `--root <dir>` checks another tree with the same layout (used to try the check on a copy).
const here = dirname(fileURLToPath(import.meta.url));
const rootFlag = process.argv.indexOf("--root");
const root = resolve(rootFlag === -1 ? resolve(here, "../../..") : (process.argv[rootFlag + 1] ?? "."));
const config = readConfig(resolve(here, "../origin-check.config.json"));
const report = runOriginCheck(root, config);
console.log(formatOriginReport(report));
if (report.shippedFiles.length === 0) {
  console.error("origin check: no shipped files found; run `pnpm assets` first");
  process.exitCode = 1;
} else {
  process.exitCode = report.errors.length === 0 ? 0 : 1;
}
