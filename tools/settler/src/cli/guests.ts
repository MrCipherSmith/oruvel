// `pnpm --filter @rc/settler guests [--seeds 20] [--first-seed 1] [--years 10] [--choice none|rest|first|second] [--only ilmeshta]`
//          `[--what-if file.json] >> lines`, then `pnpm --filter @rc/settler guests --table lines`
// What the guests from far lands do to mission 2 (decision D_far_guests): the shipped town, which trades with
// Naveth's caravan as it needs, is played to its victory; one line of JSON for each town. "none": nobody comes;
// "rest": they come and nothing is asked of them; "first", "second": the same of the two choices every time.
// --only: only this people comes. --table compares every column with "rest", town by town.
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { crownVariant } from "../plan";
import { runSettler } from "../run";
import { loadWorld, whatIf } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "20" }, "first-seed": { type: "string", default: "1" }, years: { type: "string", default: "10" },
    choice: { type: "string", default: "rest" }, only: { type: "string" }, "what-if": { type: "string" }, table: { type: "string" },
  },
});

interface Line {
  readonly column: string;
  readonly seed: number;
  readonly won: number | null;
  readonly hunger: number;
  readonly purse: number;
  readonly marked: number;
  readonly fires: number;
  /** Units cut on the plots in all. */
  readonly harvest: number;
  /** Year, people and answer of every visit. */
  readonly visits: readonly string[];
}

const middle = (list: readonly number[]): number => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length === 0 ? Number.NaN : ((sorted[Math.trunc((sorted.length - 1) / 2)] as number) + (sorted[Math.trunc(sorted.length / 2)] as number)) / 2;
};
const mean = (list: readonly number[]): number => list.reduce((sum, value) => sum + value, 0) / list.length;

function table(lines: readonly Line[]): void {
  const columns = lines.map((line) => line.column).filter((name, i, all) => all.indexOf(name) === i);
  const of = (column: string): Line[] => lines.filter((line) => line.column === column);
  console.log("| column | towns | won | median day | mean day against rest (se) | hunger months | purse at the end | marked | fires | cut in all | visits |");
  console.log("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const column of columns) {
    const rows = of(column);
    const base = of(column.includes(" ") ? `rest ${column.split(" ")[1] ?? ""}` : "rest");
    const apart = rows.flatMap((row) => {
      const same = base.find((other) => other.seed === row.seed);
      return same === undefined || same.won === null || row.won === null ? [] : [row.won - same.won];
    });
    const m = mean(apart);
    const se = Math.sqrt(apart.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, apart.length - 1) / apart.length);
    const total = (pick: (line: Line) => number): string => String(rows.reduce((sum, row) => sum + pick(row), 0));
    console.log(`| ${column} | ${String(rows.length)} | ${String(rows.filter((row) => row.won !== null).length)} | ${String(middle(rows.flatMap((row) => row.won ?? [])))} | ${m.toFixed(0)} (${se.toFixed(0)}) | ${total((row) => row.hunger)} | ${String(middle(rows.map((row) => row.purse)))} | ${total((row) => row.marked)} | ${total((row) => row.fires)} | ${String(Math.round(mean(rows.map((row) => row.harvest))))} | ${total((row) => row.visits.length)} |`);
  }
}

if (values.table !== undefined) {
  table(readFileSync(values.table, "utf8").split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line) as Line));
} else {
  const shipped = whatIf(await loadWorld("m02_clay_and_reed"), values["what-if"]);
  const { mission, content } = shipped.start;
  const { choice, only } = values;
  if (!["none", "rest", "first", "second"].includes(choice)) throw new Error("--choice must be none, rest, first or second");
  const peoples = mission.guests?.peoples.filter(({ walker }) => only === undefined || content.walkers.kinds[walker]?.id === only) ?? [];
  if (peoples.length === 0) throw new Error(`no people "${String(only)}" comes to this mission`);
  const guests = choice === "none" || mission.guests === null ? null : { ...mission.guests, peoples };
  const world = { ...shipped, start: { ...shipped.start, mission: { ...mission, guests } } };
  const plan = { ...crownVariant(world.plan, "normal"), trade: "need" as const, ...(choice === "first" ? { guests: 0 as const } : choice === "second" ? { guests: 1 as const } : {}) };
  const first = Number(values["first-seed"]);
  for (let seed = first; seed < first + Number(values.seeds); seed++) {
    const visits: string[] = [];
    let last = "";
    let day = 0;
    let hunger = 0;
    const { sim, report } = runSettler(world, seed, {
      years: Number(values.years), plan, until: (view) => view.mission.wonTick >= 0 || view.mission.status === "lost",
      onDay: (view) => {
        if (++day % content.calendar.daysPerMonth === 0 && view.trouble.famineMonths > 0) hunger++;
        const here = view.mission.guests();
        if (here?.stage === "leaving" && last !== "leaving") visits.push(`y${String(view.date().yearIndex + 1)} ${content.walkers.kinds[here.walkerKind]?.id ?? "?"} ${String(here.answered)}`);
        last = here?.stage ?? "";
      },
    });
    const months = sim.view.annals();
    const sum = (pick: (month: (typeof months)[number]) => number): number => months.reduce((all, month) => all + pick(month), 0);
    const line: Line = {
      column: only === undefined ? choice : `${choice} ${only}`, seed, won: report.wonDay, hunger, purse: report.finalFunds,
      marked: sum((month) => month.marked), fires: sum((month) => month.fires), harvest: sum((month) => month.harvestCut), visits,
    };
    console.log(JSON.stringify(line));
    const problems = [...report.invariantProblems, ...Object.entries(report.refusedCommands).map(([why, n]) => `${why} ${String(n)}`)];
    if (problems.length > 0) console.error(`seed ${String(seed)}: ${problems.join("; ")}`);
  }
}
