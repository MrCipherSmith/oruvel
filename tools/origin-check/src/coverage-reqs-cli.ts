// `pnpm coverage:reqs`: prints the requirement coverage of milestones M0 and M1 and writes it
// to docs/m1/requirement-coverage.md. Uncovered ids are the result, not an error: the exit
// code is 1 only when the documents could not be read as expected.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { walk } from "./check.js";
import { auditCoverage, formatCoverage } from "./coverage-reqs.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = "docs/m1/requirement-coverage.md";
const MILESTONES = ["M0", "M1"];

const read = (path: string): string => readFileSync(join(ROOT, path), "utf8");
const paths = [
  ...["packages", "tools", "apps"].flatMap((dir) => walk(ROOT, dir)).filter((path) => path.endsWith(".test.ts") && !path.includes("/dist/")),
  ...walk(ROOT, "tests").filter((path) => /\.(ts|json)$/.test(path)),
].sort();

const audit = auditCoverage(
  read("docs/planning/prd.md"),
  read("docs/planning/roadmap.md"),
  MILESTONES,
  paths.map((path) => ({ path, text: read(path) })),
);
const report = formatCoverage(audit, MILESTONES, paths.length);
console.log(report);
if (audit.rows.length === 0 || paths.length === 0) {
  console.error("coverage: no requirement ids or no tests found; has the layout of the documents changed?");
  process.exitCode = 1;
} else {
  writeFileSync(join(ROOT, OUT), report);
  console.log(`written to ${OUT}`);
}
