// `pnpm draft settle --mission <id> [--seeds 1,2,3] [--years 10] [--log] [--what-if '{"startFunds":1200}'] [--save]`
// The scripted settler plays the draft and prints every year of the town. `--save` keeps the first
// seed's town as it stands at the end of the last year, as a scene `pnpm draft shot` opens in the game.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { runSettler, sceneWriter } from "@rc/settler";
import { REPO_ROOT, readDraft } from "../draft";
import { worldOf } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { mission: { type: "string" }, seeds: { type: "string", default: "1" }, years: { type: "string", default: "8" }, log: { type: "boolean", default: false }, "what-if": { type: "string" }, save: { type: "boolean", default: false } },
});
if (values.mission === undefined) throw new Error("--mission <id> is needed");
const draft = readDraft(values.mission);
const read = worldOf(draft);
const change = JSON.parse(values["what-if"] ?? "{}") as Record<string, unknown>;
for (const key of Object.keys(change)) if (!(key in read.start.mission)) throw new Error(`the mission has no "${key}"`);
const world = { ...read, start: { ...read.start, mission: { ...read.start.mission, ...change } } };
const seeds = values.seeds.split(",").map(Number);
const daysPerYear = world.start.content.calendar.daysPerMonth * world.start.content.calendar.months.length;
const outcomes: Record<string, string | number>[] = [];
for (const [index, seed] of seeds.entries()) {
  const { report, log, sim } = runSettler(world, seed, { years: Number(values.years) });
  console.log(`\n${draft.id}, seed ${String(seed)}`);
  console.table(report.yearly.map((y) => ({ year: y.year, flood: y.flood, people: y.population, rings: y.funds, stored: y.stored, harvested: y.harvested, need: y.need, tiers: y.tiers.join("/"), mood: y.mood, employed: `${String(y.employed)}/${String(y.workforce)}`, jobs: y.jobs })));
  console.table(report.goals.map((goal) => ({ goal: goal.kind, atLeast: goal.atLeast, best: goal.best, metOnDay: goal.day })));
  const last = report.goals.every((goal) => goal.day !== null) ? Math.max(...report.goals.map((goal) => goal.day ?? 0)) : null;
  outcomes.push({
    seed, "won in year": last === null ? "-" : (last / daysPerYear + 1).toFixed(1), "most people": Math.max(...report.yearly.map((y) => y.population)),
    "lowest purse at a year's end": Math.min(...report.yearly.map((y) => y.funds)), "years ended in debt": report.yearly.filter((y) => y.funds < 0).length, "years ended with empty stores": report.yearly.filter((y) => y.year > 1 && y.stored === 0).length,
  });
  if (values.log) for (const d of log) console.log(d.tick, d.rule, d.command === null ? `- ${String(d.verdict)}` : JSON.stringify(d.command).slice(0, 130), d.applied ?? "", d.funds);
  if (values.save && index === 0) {
    const out = resolve(REPO_ROOT, "assets/built/drafts", draft.id);
    mkdirSync(out, { recursive: true });
    await sceneWriter(world.start.content, out)(`year-${values.years}`, { doc: sim.serialize(), population: sim.view.city().population, calendar: sim.view.date() });
  }
}
console.log("\nall seeds");
console.table(outcomes);
