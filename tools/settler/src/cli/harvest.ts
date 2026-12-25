// `pnpm --filter @rc/settler harvest [--mission m02_clay_and_reed] [--seed 1] [--years 4]`: who is
// seen at the harvest, plot by plot (harvestWatch.ts).
import { parseArgs } from "node:util";
import { watchHarvest } from "../harvestWatch";
import { DEFAULT_MISSION, loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { mission: { type: "string", default: DEFAULT_MISSION }, seed: { type: "string", default: "1" }, years: { type: "string", default: "4" } },
});
const { rows, peakFigures, population } = watchHarvest(await loadWorld(values.mission), Number(values.seed), Number(values.years));
for (const row of rows) {
  console.log(`year ${String(row.year)}, plot ${row.at.join(",")} (${row.size.join(" by ")}): hands ${String(row.handsNeeded)}; seen on ${String(row.seenDays)} of ${String(row.crewDays)} days with a crew, reaping on ${String(row.reapDays)}, `
    + `on ${String(row.seenOnEmptyDays)} of ${String(row.emptyDays)} without; at most ${String(row.most)} at once; hands changed ${String(row.changes)} times`);
}
const sum = (pick: (row: (typeof rows)[number]) => number): number => rows.reduce((all, row) => all + pick(row), 0);
console.log(`${String(rows.length)} harvests of plots, ${String(rows.filter((row) => row.crewDays > 0).length)} with a crew, ${String(rows.filter((row) => row.seenDays > 0).length)} of them ever with somebody; `
  + `seen on ${String(sum((row) => row.seenDays))} of ${String(sum((row) => row.crewDays))} days, reaping on ${String(sum((row) => row.reapDays))}; ${String(population)} residents at the end, at most ${String(peakFigures)} figures`);
