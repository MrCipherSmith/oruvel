// The balance tool's tables (M1-47): pure functions from run reports to CSV, JSON and the
// printed summary. Nothing here knows the time: timings go to a file of their own.
import { EARLY_DAYS, EARLY_MARKS } from "./run";
import type { RunReport, RunTiming } from "./run";

export interface Band { readonly min: number; readonly median: number; readonly max: number }

/** Lowest, middle and highest value; the middle of an even count is the lower of the two. Null for no values. */
export function band(values: readonly number[]): Band | null {
  if (values.length === 0) return null;
  const list = [...values].sort((a, b) => a - b);
  return { min: list[0] as number, median: list[(list.length - 1) >> 1] as number, max: list[list.length - 1] as number };
}

/** A CSV cell: quoted only when it has to be. */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header: readonly string[], rows: readonly (readonly (string | number | null)[])[]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

const goalName = (goal: RunReport["goals"][number]): string => (goal.good === null ? goal.kind : `${goal.kind}_${goal.good}`);

/** Every key of the runs' count tables, in alphabetical order, so that a column never depends on a seed. */
function keysOf(reports: readonly RunReport[], pick: (report: RunReport) => Readonly<Record<string, number>>): string[] {
  return [...new Set(reports.flatMap((report) => Object.keys(pick(report))))].sort();
}

/** One row per seed; yearly values in columns `<value>_y<year>`. */
export function balanceCsv(reports: readonly RunReport[]): string {
  const first = reports[0];
  if (first === undefined) return "";
  const refusals = keysOf(reports, (r) => r.refusedPlaces);
  const blocked = keysOf(reports, (r) => r.blockedRules);
  const commandReasons = keysOf(reports, (r) => r.refusedCommands);
  const perYear = ["flood", "population", "stored", "surplus", "harvested", "need", "handedOut", "funds", "mood"] as const;
  const ledger = Object.keys(first.yearly[0]?.ledger ?? {});
  const fires = Object.keys(first.fires) as (keyof RunReport["fires"])[];
  const harm = Object.keys(first.fireHarm) as (keyof RunReport["fireHarm"])[];
  const early = (Object.keys(first.early) as (keyof RunReport["early"])[]).filter((key) => key !== "residentsAfter");
  const header = [
    "seed", ...first.goals.map((g) => `day_${goalName(g)}`), "day_all_goals", "tick_won", "lowest_funds", "final_funds", ...fires.map((key) => `fires_${key}`),
    ...harm.map((key) => `fire_${key}`), ...early.map((key) => `early_${key}`), ...EARLY_MARKS.map((day) => `residents_day${String(day)}`),
    ...ledger.flatMap((line) => first.yearly.map((y) => `ledger_${line}_y${String(y.year)}`)),
    ...perYear.flatMap((key) => first.yearly.map((y) => `${key}_y${String(y.year)}`)),
    ...first.yearly.flatMap((y) => y.tiers.map((_, tier) => `tier${String(tier + 1)}_y${String(y.year)}`)),
    "peak_buildings", "peak_figures", "peak_figures_walkers", "peak_figures_posts", "peak_figures_townspeople", "peak_walkers", "peak_population", "house_rises", "house_falls", "houses_abandoned", "stranded_harvests", "commands",
    ...refusals.map((r) => `place:${r}`), ...blocked.map((r) => `rule:${r}`), ...commandReasons.map((r) => `command:${r}`),
    "invariant_problems", "hash",
  ];
  const rows = reports.map((r) => [
    r.seed, ...r.goals.map((g) => g.day), r.wonDay, r.wonTick, r.lowestFunds, r.finalFunds, ...fires.map((key) => r.fires[key]),
    ...harm.map((key) => r.fireHarm[key]), ...early.map((key) => r.early[key] as number | null), ...EARLY_MARKS.map((_, i) => r.early.residentsAfter[i] ?? null),
    ...ledger.flatMap((line) => r.yearly.map((y) => y.ledger[line] ?? 0)),
    ...perYear.flatMap((key) => r.yearly.map((y) => y[key])),
    ...r.yearly.flatMap((y) => y.tiers),
    r.peakBuildings, r.peakFigures.all, r.peakFigures.walkers, r.peakFigures.posts, r.peakFigures.townspeople, r.peakWalkers, r.peakPopulation, r.houseRises, r.houseFalls, r.housesAbandoned, r.stranded.length, r.commands,
    ...refusals.map((k) => r.refusedPlaces[k] ?? 0), ...blocked.map((k) => r.blockedRules[k] ?? 0), ...commandReasons.map((k) => r.refusedCommands[k] ?? 0),
    r.invariantProblems.length, r.hash,
  ]);
  return toCsv(header, rows);
}

export interface TimedSeed { readonly seed: number; readonly timing: RunTiming | null }

export function timingCsv(rows: readonly TimedSeed[]): string {
  return toCsv(["seed", "mean_step_ms", "max_step_ms", "total_ms"], rows.map(({ seed, timing }) => (
    timing === null ? [seed, null, null, null] : [seed, timing.meanStepMs.toFixed(4), timing.maxStepMs.toFixed(2), timing.totalMs.toFixed(0)])));
}

export interface SummaryLine { readonly name: string; readonly band: Band | null; readonly note: string }

/** The bands of a sweep, in a fixed order. Goal times are in days and count only the seeds that got there. */
export function summarise(reports: readonly RunReport[], daysPerYear: number): SummaryLine[] {
  const first = reports[0];
  if (first === undefined) return [];
  const total = String(reports.length);
  const years = (day: number): string => ((day + 1) / daysPerYear).toFixed(2);
  const days = (name: string, values: readonly (number | null)[]): SummaryLine => {
    const reached = values.filter((v): v is number => v !== null);
    const range = band(reached);
    return { name, band: range, note: `${String(reached.length)}/${total} seeds${range === null ? "" : `; years ${years(range.min)} / ${years(range.median)} / ${years(range.max)}`}` };
  };
  const lines: SummaryLine[] = first.goals.map((g, i) => days(`day of goal ${goalName(g)} ${String(g.atLeast)}`, reports.map((r) => r.goals[i]?.day ?? null)));
  lines.push(days("day of victory (missionWon)", reports.map((r) => r.wonDay)));
  const plain = (name: string, values: readonly number[], note = ""): void => { lines.push({ name, band: band(values), note }); };
  // Two other readings of a goal, measured and not built (decision D_food_and_fields).
  lines.push(days("day of victory if stalls counted for a goods goal", reports.map((r) => r.goalsRead.wonDayIfStallsCount)));
  lines.push(days("day of victory if a goal once met stayed met", reports.map((r) => r.goalsRead.wonDayIfKept)));
  plain("times a goal that held stopped holding", reports.map((r) => r.goalsRead.lost));
  // The first year of play: when food reached the houses, and how the town grew before its first harvest.
  lines.push(days("day the Council's grain arrived", reports.map((r) => r.early.councilGrainDay)));
  lines.push(days("day of the first fed house", reports.map((r) => r.early.firstFedDay)));
  lines.push(days("day every resident's house held food", reports.map((r) => r.early.allFedDay)));
  lines.push(days("day of the first harvest", reports.map((r) => r.early.firstHarvestDay)));
  plain("residents on the eve of the first harvest", reports.flatMap((r) => (r.early.residentsAtFirstHarvest === null ? [] : [r.early.residentsAtFirstHarvest])));
  plain("food in store on the eve of the first harvest", reports.flatMap((r) => (r.early.storedBeforeFirstHarvest === null ? [] : [r.early.storedBeforeFirstHarvest])));
  EARLY_MARKS.forEach((day, i) => { plain(`residents after ${String(day)} days of play`, reports.flatMap((r) => { const v = r.early.residentsAfter[i]; return v === undefined ? [] : [v]; })); });
  plain(`mood, mean of the first ${String(EARLY_DAYS)} days`, reports.map((r) => r.early.meanMood));
  plain(`fed residents in percent, mean of the first ${String(EARLY_DAYS)} days`, reports.map((r) => r.early.meanFedPercent));
  plain("purse at the end", reports.map((r) => r.finalFunds));
  first.yearly.forEach((y, i) => {
    const pick = (get: (row: RunReport["yearly"][number]) => number): number[] => reports.flatMap((r) => { const row = r.yearly[i]; return row === undefined ? [] : [get(row)]; });
    const tag = `y${String(y.year)}`;
    plain(`population ${tag}`, pick((row) => row.population));
    plain(`food harvested ${tag}`, pick((row) => row.harvested));
    plain(`food stored ${tag}`, pick((row) => row.stored));
    plain(`food surplus ${tag}`, pick((row) => row.surplus));
    plain(`funds ${tag}`, pick((row) => row.funds));
    plain(`mood ${tag}`, pick((row) => row.mood));
    y.tiers.forEach((_, tier) => { plain(`residents in tier ${String(tier + 1)} ${tag}`, pick((row) => row.tiers[tier] ?? 0)); });
  });
  plain("lowest purse on any day", reports.map((r) => r.lowestFunds));
  for (const line of Object.keys(first.yearly[0]?.ledger ?? {})) {
    plain(`ledger ${line}, all years`, reports.map((r) => r.yearly.reduce((sum, y) => sum + (y.ledger[line] ?? 0), 0)));
  }
  for (const key of Object.keys(first.fires) as (keyof RunReport["fires"])[]) plain(`fires: ${key}`, reports.map((r) => r.fires[key]));
  // What fire did to the people. Only the seeds in which a building burnt down count.
  const burnt = reports.filter((r) => r.fireHarm.firstBurntDay !== null);
  const note = `${String(burnt.length)}/${total} seeds had a building burn down`;
  lines.push(days("fire harm: day of the first fire", reports.map((r) => r.fireHarm.firstFireDay)));
  plain("fire harm: houses burnt", reports.map((r) => r.fireHarm.housesBurnt));
  plain("fire harm: residents on the eve of the first loss", burnt.map((r) => r.fireHarm.residentsBefore ?? 0), note);
  plain("fire harm: fewest residents after it", burnt.map((r) => r.fireHarm.lowestAfter ?? 0), note);
  plain("fire harm: largest fall in residents", reports.map((r) => r.fireHarm.worstFall));
  plain("residents at the end", reports.map((r) => r.yearly.at(-1)?.population ?? 0));
  const strengths = [...new Set(reports.flatMap((r) => r.harvests.map((h) => h.flood)))].sort();
  for (const flood of strengths) {
    const units = reports.flatMap((r) => r.harvests.filter((h) => h.flood === flood).map((h) => Math.round((h.units * 16) / h.tiles)));
    plain(`units per 16 tiles after a ${flood} flood`, units, `${String(units.length)} harvests`);
  }
  plain("peak building instances", reports.map((r) => r.peakBuildings));
  plain("peak rendered figures", reports.map((r) => r.peakFigures.all));
  plain("peak walkers", reports.map((r) => r.peakWalkers));
  plain("house falls", reports.map((r) => r.houseFalls));
  plain("houses abandoned", reports.map((r) => r.housesAbandoned));
  plain("stranded harvests", reports.map((r) => r.stranded.length));
  plain("invariant problems", reports.map((r) => r.invariantProblems.length));
  return lines;
}

/** Sums a count table over the runs, largest first. */
export function totals(reports: readonly RunReport[], pick: (report: RunReport) => Readonly<Record<string, number>>): [string, number][] {
  return keysOf(reports, pick)
    .map((key): [string, number] => [key, reports.reduce((sum, r) => sum + (pick(r)[key] ?? 0), 0)])
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

export function printSummary(lines: readonly SummaryLine[]): string {
  const width = Math.max(4, ...lines.map((line) => line.name.length));
  const cell = (value: string): string => value.padStart(8);
  return [
    `${"".padEnd(width)}${cell("min")}${cell("median")}${cell("max")}`,
    ...lines.map((line) => {
      const b = line.band;
      const cells = b === null ? cell("-").repeat(3) : cell(String(b.min)) + cell(String(b.median)) + cell(String(b.max));
      return `${line.name.padEnd(width)}${cells}${line.note === "" ? "" : `  ${line.note}`}`;
    }),
  ].join("\n");
}

/** What became of the Council's questions, a line for each kind before and after the victory. */
export function questionLines(reports: readonly RunReport[]): string[] {
  const rows = new Map<string, { asked: number; met: number; missed: number; declined: number; open: number; rings: number }>();
  for (const question of reports.flatMap((r) => r.questions)) {
    const key = `${question.kind}${question.afterVictory ? " (after the victory)" : ""}`;
    const row = rows.get(key) ?? { asked: 0, met: 0, missed: 0, declined: 0, open: 0, rings: 0 };
    rows.set(key, row);
    row.asked++;
    if (question.end === "met") { row.met++; row.rings += question.rings; }
    else if (question.end === "missed") row.missed++;
    else if (question.end === "declined") row.declined++;
    else row.open++;
  }
  return [...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([kind, r]) => `${kind}: put ${String(r.asked)}, met ${String(r.met)}, missed ${String(r.missed)}, declined ${String(r.declined)}, open ${String(r.open)}; ${String(r.rings)} rings`);
}
