// `pnpm --filter @rc/settler settler --seed 1 --years 6 [--save-at <tick>] [--report file.json]`
// Plays one seed and prints its years, or writes the whole report with the decision log.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { runSettler } from "../run";
import { DEFAULT_MISSION, REPO_ROOT, loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    mission: { type: "string", default: DEFAULT_MISSION }, seed: { type: "string", default: "1" },
    years: { type: "string", default: "6" }, report: { type: "string" }, "save-at": { type: "string" },
  },
});
const saveAt = values["save-at"];
const result = runSettler(await loadWorld(values.mission), Number(values.seed), {
  years: Number(values.years), ...(saveAt === undefined ? {} : { saveAtTick: Number(saveAt) }),
});
const { yearly, ...rest } = result.report;
console.table(yearly.map((y) => ({ ...y, tiers: y.tiers.join("/") })));
console.log(JSON.stringify(rest, null, 1));
if (values.report !== undefined) {
  writeFileSync(resolve(REPO_ROOT, values.report), `${JSON.stringify({ report: result.report, log: result.log }, null, 1)}\n`);
} else {
  for (const d of result.log) console.log(d.tick, d.rule, d.command === null ? `- ${String(d.verdict)}` : JSON.stringify(d.command).slice(0, 130), d.applied ?? "", d.funds);
}
