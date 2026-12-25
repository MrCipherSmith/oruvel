// `pnpm --filter @rc/settler verify [--seeds 5] [--years 6]`
// For each seed: the same run twice, and the run with a save and load at several moments
// (one of them in the middle of a day). All final hashes must be equal.
import { parseArgs } from "node:util";
import { runSettler } from "../run";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { seeds: { type: "string", default: "5" }, years: { type: "string", default: "6" } },
});
const world = await loadWorld();
const years = Number(values.years);
let bad = 0;
for (let seed = 1; seed <= Number(values.seeds); seed++) {
  const first = runSettler(world, seed, { years }).report;
  const again = runSettler(world, seed, { years }).report;
  const same = JSON.stringify(first) === JSON.stringify(again);
  if (!same) bad++;
  console.log(`seed ${String(seed)}: hash ${first.hash}; second run ${again.hash}, whole report ${same ? "equal" : "DIFFERENT"}`);
  // A quarter in, half way in the middle of a day, and near the end of a harvest month.
  for (const saveAtTick of [first.ticks >> 2, (first.ticks >> 1) + 17, first.ticks - 2400 + 5]) {
    const loaded = runSettler(world, seed, { years, saveAtTick }).report;
    if (loaded.hash !== first.hash) bad++;
    console.log(`  saved and loaded at tick ${String(saveAtTick)}: ${loaded.hash} ${loaded.hash === first.hash ? "equal" : "DIFFERENT"}`);
  }
}
console.log(bad === 0 ? "all equal" : `${String(bad)} differences`);
if (bad > 0) process.exitCode = 1;
