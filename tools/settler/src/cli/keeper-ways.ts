// `pnpm --filter @rc/settler keeper-ways [--seeds 1,2,3] [--years 12] [--ways without,steady,festive,neglect] [--boons on|off] [--harvest 10] [--fish 20] [--mission m03_keepers_hill] [--detail]`
// What the Keepers cost and bring a played town (D_keepers; docs/planning/keepers.md, 2.11 and 8): the same town without a
// shrine, with shrines and offerings, with a feast for every day of a Keeper on top, and with shrines left to themselves. `--boons off` plays the bond without what it brings,
// which shows the price of the shrines alone; `--mission` plays that mission with its own plan, "steady" as it is and "festive" with feasts; `--harvest` and `--fish` try other amounts.
import { parseArgs } from "node:util";
import { WAYS, feastPlan, keepersWorld, measureKeepers, rawKeepersContent, wayPlan } from "../keepers";
import type { KeepersResult, Way } from "../keepers";
import type { SettlerPlan } from "../plan";
import { loadWorld } from "../world";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: {
    seeds: { type: "string", default: "1,2,3,4,5" }, years: { type: "string", default: "12" }, ways: { type: "string", default: WAYS.join(",") }, boons: { type: "string", default: "on" }, harvest: { type: "string", default: "" }, fish: { type: "string", default: "" }, mission: { type: "string", default: "" }, detail: { type: "boolean", default: false },
  },
});
const years = Number(values.years);
const plain = rawKeepersContent();
// A boon asks for five cords and gives a hundredth: as near to none as the data allows.
const boons = { keepers: (plain.keepers as { keepers: object[] }).keepers.map((keeper) => ({
  ...keeper, boons: values.boons === "off" ? [{ what: "harvest", amount: 1, cords: 5 }] : (keeper as { boons: { what: string }[] }).boons.map((boon) => {
    const other = boon.what === "harvest" ? values.harvest : boon.what === "output" ? values.fish : "";
    return other === "" ? boon : { ...boon, amount: Number(other) };
  }),
})) };
const world = values.mission === "" ? await keepersWorld(rawKeepersContent({}, boons)) : await loadWorld(values.mission);
const planOf = (way: Way): SettlerPlan => (values.mission === "" ? wayPlan(world.plan, way) : feastPlan(world.plan, way));
const YEAR = world.start.content.calendar.months.length;

/** Food made and rings gained in the whole years from `from` on (years of play, from 1), a year of play on average. */
function yearly({ months }: KeepersResult, from: number): { food: number; fish: number; rings: number; foodRings: number; sown: number; worth: number } {
  const span = months.slice((from - 1) * YEAR, years * YEAR);
  const sum = (pick: (row: (typeof span)[number]) => number): number => span.reduce((all, row) => all + pick(row), 0);
  const aYear = (pick: (row: (typeof span)[number]) => number): number => (sum(pick) * YEAR) / span.length;
  const rings = (((span.at(-1)?.funds ?? 0) - (months[(from - 1) * YEAR - 1]?.funds ?? 0)) * YEAR) / span.length;
  const [foodRings, sown] = [aYear((row) => row.foodRings), sum((row) => row.sown) / span.length];
  // A field at rest counts with what a sown one brought: a town that needs fewer fields has gained them.
  const rested = (aYear((row) => row.fieldRings) / Math.max(1, sown)) * (sum((row) => row.plots) / span.length - sown);
  return { food: aYear((row) => row.food), fish: aYear((row) => row.fish), rings, foodRings, sown, worth: rings + foodRings + rested };
}
/** Percent of the town's hands that work in shrines, over the months with so many residents. */
function share(months: KeepersResult["months"], from: number, to: number): string {
  const span = months.filter(({ residents, keepers }) => residents >= from && residents <= to && keepers.some(({ shrines }) => shrines > 0));
  return span.length === 0 ? "-" : ((100 * span.reduce((sum, row) => sum + row.shrineHands, 0)) / span.reduce((sum, row) => sum + row.hands, 0)).toFixed(1);
}
const name = (keeper: number): string => world.start.content.keepers?.keepers[keeper]?.id ?? "";
const rows: Record<string, unknown>[] = [];
for (const seed of values.seeds.split(",").map(Number)) for (const way of values.ways.split(",") as Way[]) {
  const run = measureKeepers(world, seed, years, planOf(way));
  const { report, months, held, feasts, feastRings } = run;
  const judged = held.filter((day) => (months[day.month - 2]?.residents ?? 0) >= 300);
  const cords = [0, 1].map((keeper) => held.filter((day) => day.keeper === keeper).map((day) => day.after).join(""));
  const boon = [0, 1].map((keeper) => { const at = held.filter((day) => day.keeper === keeper).findIndex((day) => day.after >= 3); return at < 0 ? "-" : String(at + 1); });
  const heard = months.find((row) => row.heard)?.month;
  const from5 = yearly(run, 5);
  rows.push({
    seed, way, residents: months.at(-1)?.residents, "at year 10": months[10 * YEAR - 1]?.residents ?? "-", lowest: report.lowestFunds, purse: report.finalFunds,
    won: report.goals.every((goal) => goal.day !== null) ? Math.max(...report.goals.map((goal) => goal.day ?? 0)) : "-",
    "food/y": Math.round(from5.food), "fish/y": Math.round(from5.fish), "rings/y": Math.round(from5.rings), "food worth": Math.round(from5.foodRings), sown: from5.sown.toFixed(1), worth: Math.round(from5.worth),
    "hands % at 300": share(months, 270, 330), "at 600": share(months, 570, 630), "at 700": share(months, 670, 760),
    tended: `${String(judged.filter((day) => day.tended).length)}/${String(judged.length)}`, offered: `${String(judged.filter((day) => day.offered).length)}/${String(judged.length)}`,
    feasts: `${String(feasts.filter(({ reached }) => reached).length)}/${String(feasts.length)}`, "feast rings": feastRings, mood: Math.round(months.slice(4 * YEAR).reduce((sum, row) => sum + row.mood, 0) / Math.max(1, months.length - 4 * YEAR)),
    cords: cords.join(" "), "boon at": boon.join(" "), "heard y": heard === undefined ? "-" : (heard / YEAR).toFixed(1),
  });
  if (report.invariantProblems.length > 0) console.log(`seed ${String(seed)} ${way}: ${report.invariantProblems.join("; ")}`);
  if (values.detail) {
    for (const day of held) console.log(`  ${way} month ${String(day.month)}: ${name(day.keeper)} ${day.tended ? "tended" : "-"} ${day.offered ? `offered ${String(day.taken)}` : "-"}, cords ${String(day.before)} to ${String(day.after)}`);
    for (const row of months) console.log(`  ${way} ${String(row.month)}: ${String(row.residents)} residents, purse ${String(row.funds)}, food ${String(row.food)}, fish ${String(row.fish)}, mood ${String(row.mood)}; ${row.keepers.map((k) => `${name(k.keeper)} ${String(k.manned)}/${String(k.shrines)} ${String(k.offering.held)}/${String(k.offering.amount)} ${k.offering.wait} (${String(k.offering.stored)} stored)`).join("; ")}`);
  }
}
console.table(rows);
console.table((values.ways.split(",") as Way[]).map((way) => {
  const mine = rows.filter((row) => row["way"] === way);
  const mean = (key: string): number => Math.round(mine.reduce((sum, row) => sum + Number(row[key]), 0) / mine.length);
  return { way, residents: mean("residents"), "at year 10": mean("at year 10"), mood: mean("mood"), "feast rings": mean("feast rings"), lowest: mean("lowest"), purse: mean("purse"), won: mean("won"), "food/y": mean("food/y"), "fish/y": mean("fish/y"), "rings/y": mean("rings/y"), "food worth": mean("food worth"), sown: (mine.reduce((sum, row) => sum + Number(row["sown"]), 0) / mine.length).toFixed(1), worth: mean("worth") };
}));
