// `pnpm --filter @rc/settler families [--plan normal] [--seeds 1,2,3] [--years 24] [--modes off,offer] [--after 12] [--detail]`
// The same town with and without families and ages (D_families_and_ages): who lives there, the hands, the purse, hunger and
// debt, year by year. `--plan` is a town of check 2 (plan.ts, CROWN_VARIANTS): "huts", "all-on-lots" and the like live in debt.
// `--modes founding` gives the town the rule from its first day. `--after` offers it after so many
// years instead of those of the data, for towns that do not live that long. `--json` writes one line a town for other tools.
import { parseArgs } from "node:util";
import { FAMILY_MODES, familiesWorld, measureFamilies, sumOf } from "../families";
import type { FamiliesResult, FamilyMode, FamilyRow } from "../families";
import { CROWN_VARIANTS, crownVariant } from "../plan";
import type { CrownVariant } from "../plan";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    plan: { type: "string", default: "normal" }, seeds: { type: "string", default: "1,2,3" }, years: { type: "string", default: "24" },
    modes: { type: "string", default: "off,offer" }, after: { type: "string" }, detail: { type: "boolean", default: false }, json: { type: "boolean", default: false },
  },
});
const modes = values.modes.split(",") as FamilyMode[];
if (!modes.every((mode) => FAMILY_MODES.includes(mode))) throw new Error(`--modes: any of ${FAMILY_MODES.join(", ")}`);
if (!CROWN_VARIANTS.includes(values.plan as CrownVariant)) throw new Error(`--plan: one of ${CROWN_VARIANTS.join(", ")}`);

for (const seed of values.seeds.split(",").map(Number)) {
  // The years that are compared begin where the rule does in the town that has it.
  let from: number | null = null;
  const played: FamiliesResult[] = [];
  for (const mode of modes) {
    const world = await familiesWorld(mode, values.after === undefined ? null : Number(values.after));
    const town = measureFamilies(world, seed, Number(values.years), mode, crownVariant(world.plan, values.plan as CrownVariant));
    from ??= town.since;
    played.push(town);
  }
  for (const { mode, report, since, lost, rows, problems } of played) {
    const after = from === null ? [] : rows.filter((row) => row.year >= (from as number));
    const total = (of: (row: FamilyRow) => number): number => sumOf(after, of);
    const line = {
      plan: values.plan, seed, mode, won: report.wonDay === null ? null : Math.round((report.wonDay + 1) / 24) / 10, since, lost,
      residents: rows.at(-1)?.residents, places: rows.at(-1)?.places, funds: rows.at(-1)?.funds, hands: rows.at(-1)?.hands,
      debtAfter: total((row) => row.debt), hungerAfter: total((row) => row.hunger), lowestAfter: after.length === 0 ? null : Math.min(...after.map((row) => row.residents)),
      lowestHands: after.length === 0 ? null : Math.min(...after.map((row) => row.hands)),
      born: total((row) => row.counts?.born ?? 0), farewells: total((row) => row.counts?.farewells ?? 0), settled: total((row) => row.counts?.settled ?? 0), gone: total((row) => row.counts?.gone ?? 0),
      problems: problems.length,
    };
    console.log(JSON.stringify(values.json ? { ...line, rows } : line));
    if (values.detail) console.table(rows.map(({ counts, ...row }) => ({ ...row, ...(counts ?? {}) })));
    for (const problem of problems.slice(0, 3)) console.log(`  ${problem}`);
  }
}
