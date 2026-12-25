// `pnpm --filter @rc/settler early [--case shipped|guide|frugal|huts|all-on-lots|recorded|all] [--seeds 5] [--years 3] [--detail] [--days] [--what-if '{"foundingFamilies":8}']`
// The empty stretches of mission 2's first years (idle.ts, decision D_m2_early_years): how long a
// player has nothing to do, in days and in real time, and what stands in the way.
import { parseArgs } from "node:util";
import { idleBook, isIdle, longestWithoutDeed, secondsOf, stretchesOf } from "../idle";
import type { IdleDay, Stretch } from "../idle";
import { EARLY_VARIANTS, earlyVariant } from "../plan";
import type { EarlyVariant } from "../plan";
import { EVENING_DAYS, recordedPlayer } from "../recorded";
import { runSettler } from "../run";
import { loadWorld, whatIf } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    case: { type: "string", default: "all" }, seeds: { type: "string", default: "5" }, "first-seed": { type: "string", default: "1" }, years: { type: "string", default: "3" },
    "what-if": { type: "string" }, detail: { type: "boolean", default: false }, days: { type: "boolean", default: false },
  },
});
const world = whatIf(await loadWorld("m02_clay_and_reed"), values["what-if"]);
const { content } = world.start;
/** Two real minutes at speed 1: the longest wait the opening should have. */
const LONG_DAYS = 30;
const cases = values.case === "all" ? [...EARLY_VARIANTS, "recorded"] : values.case.split(",");
const clock = (days: number, speed: number): string => { const s = Math.round(secondsOf(content, days, speed)); return `${String(Math.trunc(s / 60))}:${String(s % 60).padStart(2, "0")}`; };
const tell = (row: Stretch): string => `day ${String(row.from)}+${String(row.days)} (${row.why})`;

for (const name of cases) {
  const recorded = name === "recorded";
  if (!recorded && !(EARLY_VARIANTS as readonly string[]).includes(name)) throw new Error(`no case "${name}": ${EARLY_VARIANTS.join(", ")}, recorded`);
  const plan = recorded ? world.plan : earlyVariant(world.plan, name as EarlyVariant);
  const all: { rows: readonly IdleDay[]; idle: Stretch[]; quiet: Stretch[] }[] = [];
  for (let seed = Number(values["first-seed"]); seed < Number(values["first-seed"]) + Number(values.seeds); seed++) {
    const book = idleBook(content);
    const { report } = runSettler(world, seed, {
      years: Number(values.years) + 1, plan, onDay: book.onDay, onEvent: book.onEvent, ...(recorded ? { by: recordedPlayer(plan) } : {}),
      until: () => book.rows.length >= (recorded ? EVENING_DAYS : Number(values.years) * 240),
    });
    const idle = stretchesOf(book.rows);
    const quiet = stretchesOf(book.rows, true);
    all.push({ rows: book.rows, idle, quiet });
    if (values.detail) {
      console.log(`${name} ${String(seed)}: ${String(book.rows.filter(isIdle).length)} idle days of ${String(book.rows.length)}; longest ${idle.slice(0, 5).map(tell).join(", ")}; quiet ${quiet.slice(0, 3).map(tell).join(", ")}`);
      console.log(`  steps ${report.steps.map((step) => `${step.kind} ${String(step.target)} on ${String(step.day)}`).join("; ")}; residents by half year ${[119, 239, 359, 479, 599, 719].map((day) => String(book.rows[day]?.population ?? "-")).join("/")}; lowest purse ${String(report.lowestFunds)}`);
    }
    if (values.days) for (const row of book.rows) if (row.day % 6 === 0) console.log(`  ${String(row.day)} ${isIdle(row) ? "idle" : "    "} funds ${String(row.funds)} people ${String(row.population)} free ${String(row.free)}${row.acted ? " acted" : ""}${row.moment ? " moment" : ""} ${row.wants.map(({ what, lack }) => `${what}:${lack}`).join(" ")}`);
  }
  for (const [label, from, to] of [["year of play 1", 0, 240], ["year of play 2", 240, 480], ["year of play 3", 480, 720]] as const) {
    const parts = all.map(({ rows }) => rows.slice(from, to)).filter((rows) => rows.length > 0);
    if (parts.length === 0) continue;
    const longest = parts.map((rows) => stretchesOf(rows)[0]?.days ?? 0).sort((p, q) => p - q);
    const quietest = parts.map((rows) => stretchesOf(rows, true)[0]?.days ?? 0).sort((p, q) => p - q);
    const share = Math.round((100 * parts.reduce((sum, rows) => sum + rows.filter(isIdle).length, 0)) / parts.reduce((sum, rows) => sum + rows.length, 0));
    const over = parts.reduce((sum, rows) => sum + stretchesOf(rows).filter(({ days }) => days > LONG_DAYS).length, 0) / parts.length;
    const mid = (list: readonly number[]): number => list[Math.trunc(list.length / 2)] as number;
    const show = (days: number): string => `${String(days)}d ${clock(days, 1)}/${clock(days, 2)}`;
    console.log(`${name}, ${label}: idle ${String(share)}% of days; longest stretch median ${show(mid(longest))}, worst ${show(longest.at(-1) as number)}; over ${String(LONG_DAYS)} days ${over.toFixed(1)} a town; quiet median ${show(mid(quietest))}, worst ${show(quietest.at(-1) as number)}; no deed for ${show(mid(parts.map(longestWithoutDeed).sort((p, q) => p - q)))}`);
  }
}
