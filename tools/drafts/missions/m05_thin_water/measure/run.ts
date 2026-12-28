// `pnpm exec tsx missions/m05_thin_water/measure/run.ts --seeds 1,2 --years 20 [--style thrifty] [--floods '{"4":"meagre"}'] [--plan '{...}'] [--mission '{...}'] [--load 60] [--detail]`
// (from tools/drafts). The settler on this draft, as `pnpm draft settle` runs it, but with a played style laid over the
// plan, with floods set by hand, and with one short row a year: what the town ate, earned and lacked.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parsePlan, runSettler } from "@rc/settler";
import { restful } from "./restful";
import { readDraft } from "../../../src/draft";
import { worldOf } from "../../../src/world";

type Json = Record<string, unknown>;
const HERE = dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "1" }, years: { type: "string", default: "20" }, style: { type: "string" }, floods: { type: "string", default: "{}" },
    plan: { type: "string", default: "{}" }, mission: { type: "string", default: "{}" }, load: { type: "string" }, detail: { type: "boolean", default: false }, quick: { type: "boolean", default: false },
  },
});

/** Objects are laid over each other part by part; everything else is replaced. */
function over(base: unknown, more: unknown): unknown {
  if (typeof base !== "object" || base === null || Array.isArray(base) || typeof more !== "object" || more === null || Array.isArray(more)) return more;
  const out: Json = { ...(base as Json) };
  for (const [key, value] of Object.entries(more as Json)) out[key] = over(out[key], value);
  return out;
}

const draft = readDraft("m05_thin_water");
const read = worldOf(draft);
const { content } = read.start;
const styleFile = values.style === undefined ? null : resolve(HERE, `${values.style}.json`);
if (styleFile !== null && !existsSync(styleFile)) throw new Error(`no style "${String(values.style)}"`);
const style = styleFile === null ? {} : (JSON.parse(readFileSync(styleFile, "utf8")) as Json);
// `lines` of a style replace single lines of the plan's chains, by building; `before` moves the first line of a building up to
// stand before the first line of another. The settler pays for the chains in their order, so a lower threshold alone changes nothing.
const { lines = {}, before = {}, ...changes } = style as { lines?: Record<string, Json>; before?: Record<string, string>; _note?: string };
const basePlan = JSON.parse(readFileSync(resolve(draft.folder, "settler-plan.json"), "utf8")) as Json;
const chains = (basePlan["chains"] as Json[]).map((line) => ({ ...line, ...lines[String(line["building"])] }));
for (const [moved, other] of Object.entries(before)) {
  const from = chains.findIndex((line) => (line as Json)["building"] === moved);
  const [line] = from < 0 ? [] : chains.splice(from, 1);
  const to = chains.findIndex((entry) => (entry as Json)["building"] === other);
  if (line === undefined || to < 0) throw new Error(`the plan has no line for ${moved} or ${other}`);
  chains.splice(to, 0, line);
}
const lined = { ...basePlan, chains };
const plan = parsePlan(over(over(lined, changes), JSON.parse(values.plan)));
const visitors = read.start.mission.visitors;
const smaller = values.load === undefined || visitors === undefined || visitors === null ? {} : { visitors: { ...visitors, wares: visitors.wares.map((ware) => ({ ...ware, load: Number(values.load) })) } };
const world = { plan, start: { ...read.start, mission: { ...read.start.mission, ...smaller, ...(JSON.parse(values.mission) as Json) } } };
const floods = Object.entries(JSON.parse(values.floods) as Record<string, string>).map(([year, id]) => ({ year: Number(year), strength: id }));
const perYear = content.calendar.daysPerMonth * content.calendar.months.length;

const RESIDENTS = [900, 1000, 1100, 1200, 1300];

for (const seed of values.seeds.split(",").map(Number)) {
  const counts: string[] = [];
  /** The first day on which all goals hold at once, with other numbers of residents in place of the mission's. */
  const together = new Map<number, number>();
  /** The pair of thin years: each of its moments with the year it came in. */
  const pair: string[] = [];
  const { report, log } = runSettler(world, seed, {
    years: Number(values.years), ...(values.quick ? { by: restful(world.start, plan, seed) } : {}), ...(floods.length === 0 ? {} : { floods }),
    onEvent: (event, tick) => { if (event.kind === "thinPair") pair.push(`${event.moment}@${(tick / content.calendar.ticksPerDay / perYear + 1).toFixed(1)}`); },
    onDay: (view) => {
      const goals = view.goals();
      const others = goals.length > 0 && goals.every((goal) => goal.kind === "population" || goal.met);
      if (others) for (const people of RESIDENTS) if (!together.has(people) && view.city().population >= people) together.set(people, (Math.trunc(view.tick / content.calendar.ticksPerDay) - Math.trunc(view.start.startTick / content.calendar.ticksPerDay)) / perYear + 1);
      if (!values.detail || (view.tick / content.calendar.ticksPerDay) % perYear !== perYear - 1) return;
      const by = new Map<string, number>();
      const b = view.buildings;
      for (let i = 0; i < b.slots; i++) if (b.alive[i] === 1) { const id = content.buildings[b.kind[i] as number]?.id ?? ""; by.set(id, (by.get(id) ?? 0) + 1); }
      counts.push([...by].map(([id, n]) => `${id} ${String(n)}`).join(", "));
    },
  });
  report.yearly.forEach((y, i) => {
    const money = Object.entries(y.ledger).filter(([, rings]) => rings !== 0).map(([line, rings]) => `${line} ${String(rings)}`).join(" ");
    console.log(`s${String(seed)} y${String(y.year).padStart(2)} ${y.flood.padEnd(8)} people ${String(y.population).padStart(4)} rings ${String(y.funds).padStart(5)} stored ${String(y.stored).padStart(4)} (peak ${String(y.storedPeak)}) cut ${String(y.harvested)} need ${String(y.need)} mood ${String(y.mood)} hands ${String(y.employed)}/${String(y.workforce)} jobs ${String(y.jobs)} tiers ${y.tiers.join("/")} | ${money}`);
    if (!values.detail) return;
    console.log(`      ${counts[i] ?? ""}`);
    const [from, to] = [i * perYear * content.calendar.ticksPerDay, (i + 1) * perYear * content.calendar.ticksPerDay];
    console.log(`      blocked: ${log.filter((d) => d.command === null && d.tick >= from && d.tick < to).map((d) => `${d.rule}: ${String(d.verdict)}`).filter((s, k, all) => all.indexOf(s) === k).join("; ")}`);
  });
  // The mission's own victory: every goal met at the same time, not each of them once.
  const won = report.wonDay === null ? "-" : (report.wonDay / perYear + 1).toFixed(1);
  console.log(`s${String(seed)} WON ${won}  goals ${report.goals.map((goal) => `${goal.kind} ${String(goal.best)}/${String(goal.atLeast)}@${goal.day === null ? "-" : (goal.day / perYear + 1).toFixed(1)}`).join("  ")}  debt ${String(report.yearly.filter((y) => y.funds < 0).length)}  empty ${String(report.yearly.filter((y) => y.year > 1 && y.stored === 0).length)}`);
  console.log(`s${String(seed)} PAIR ${pair.join(" ") || "-"}`);
  console.log(`s${String(seed)} TOGETHER ${RESIDENTS.map((people) => `${String(people)}@${together.get(people)?.toFixed(1) ?? "-"}`).join(" ")}`);
}
