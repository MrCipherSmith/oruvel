// CHECK 1 of mission 2 (docs/planning/m2-build-plan.md): does a town of tier 3 pay for itself?
// Plays the settler and measures what the table of the check asks for, beside the report every
// run gives. The bounds are the plan's; what each figure means is said at its field.
import type { SimView } from "@rc/sim-core";
import { runSettler } from "./run";
import type { RunReport } from "./run";
import type { SettlerPlan } from "./plan";
import type { World } from "./world";

/** The tier the check is about, the goal it is cut to, and from how many residents of that tier tax must cover wages. */
export const UPKEEP_TIER = "brick_cottage";
export const UPKEEP_RESIDENTS = 300;
export const UPKEEP_FROM = 150;
/** The ledger's lines for help from the Council: a town that pays for itself does so without them. */
const HELP = ["gifts", "allowance", "steps", "questions"];

export interface UpkeepResult {
  readonly seed: number;
  readonly report: RunReport;
  /** Calendar year that first closed with more in the purse than it opened, and the same with the Council's help left out; or null. */
  readonly gainYear: number | null;
  readonly gainYearUnhelped: number | null;
  /** Month of play (from 1) in which the first house of the tier stood, and in which UPKEEP_FROM people lived in such houses. */
  readonly firstHouseMonth: number | null;
  /** The same first house in days of play (from 0). */
  readonly firstHouseDay: number | null;
  readonly upkeepFromMonth: number | null;
  /** Whole months after that one, and those of them whose tax did not cover the wages due. */
  readonly monthsAfter: number;
  readonly shortMonths: number;
  /** Those months: month of play, residents, tax, wages due. */
  readonly short: readonly (readonly [number, number, number, number])[];
  /** Tax and wages due over those months. */
  readonly taxAfter: number;
  readonly wagesAfter: number;
  /** Longest run of months whose wages the purse could not pay in full. */
  readonly longestAtFloor: number;
  readonly endResidents: number;
  readonly endOfTier: number;
  readonly mostOfTier: number;
  readonly makers: readonly MakerDays[];
}

/** The days of all workshops of a kind. */
export interface MakerDays {
  readonly building: string;
  days: number;
  /** Days on which it stood still, by reason. */
  readonly idle: Record<string, number>;
  /** Of those, days on which only the way was missing: the good it lacks lay ready elsewhere, or what it made had a taker. */
  noCarter: number;
}

/** The world with its goals cut to what the check asks. */
export function upkeepWorld(world: World): World {
  return { plan: world.plan, start: { ...world.start, mission: { ...world.start.mission, goals: [{ kind: "population", atLeast: UPKEEP_RESIDENTS }] } } };
}

/** The same town without a single workshop or healer: a town of huts. */
export function hutsPlan(plan: SettlerPlan): SettlerPlan {
  return { ...plan, chains: [] };
}

export function measureUpkeep(world: World, seed: number, years: number, plan: SettlerPlan = world.plan): UpkeepResult {
  const { content } = world.start;
  const tier = content.housing.tiers.findIndex((entry) => entry.id === UPKEEP_TIER);
  const { calendar } = content;
  let firstHouseMonth: number | null = null;
  let firstHouseDay: number | null = null;
  let upkeepFromMonth: number | null = null;
  let ofTier = 0;
  let mostOfTier = 0;
  let days = 0;
  const makers = new Map<number, MakerDays>();

  /** True when some store or maker holds a unit of the good for others. */
  const liesReady = (view: SimView, good: number): boolean => {
    const b = view.buildings;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1 || b.stock(i, good) === 0) continue;
      const kind = content.buildings[b.kind[i] as number];
      if (kind?.role === "storage" || b.producer(i)?.output.good === good) return true;
    }
    return false;
  };

  const onDay = (view: SimView): void => {
    const month = Math.trunc(days / calendar.daysPerMonth) + 1;
    days++;
    const b = view.buildings;
    ofTier = 0;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1) continue;
      const kind = b.kind[i] as number;
      if (content.buildings[kind]?.role === "house" && (b.tier[i] as number) >= tier) {
        ofTier += b.residents[i] as number;
        firstHouseMonth ??= month;
        firstHouseDay ??= days - 1;
      }
      const maker = b.producer(i);
      if (maker === null) continue;
      let row = makers.get(kind);
      if (row === undefined) makers.set(kind, row = { building: content.buildings[kind]?.id ?? "?", days: 0, idle: {}, noCarter: 0 });
      row.days++;
      if (maker.idle === null) continue;
      row.idle[maker.idle] = (row.idle[maker.idle] ?? 0) + 1;
      if (maker.block === null && (maker.idle === "outputFull" || (maker.idle === "noInput" && liesReady(view, maker.waitsFor)))) row.noCarter++;
    }
    mostOfTier = Math.max(mostOfTier, ofTier);
    if (ofTier >= UPKEEP_FROM) upkeepFromMonth ??= month;
  };

  const { sim, report } = runSettler(world, seed, { years, plan, onDay });
  const sum = (ledger: Readonly<Record<string, number>>, without: readonly string[]): number =>
    Object.entries(ledger).reduce((all, [line, rings]) => (without.some((word) => line.toLowerCase().includes(word)) ? all : all + rings), 0);
  const gain = (without: readonly string[]): number | null => report.yearly.find((year) => sum(year.ledger, without) > 0)?.year ?? null;
  const rows = sim.view.annals();
  const after = upkeepFromMonth === null ? [] : rows.slice(upkeepFromMonth);
  let atFloor = 0;
  let longestAtFloor = 0;
  for (const row of rows) {
    atFloor = row.wagesUnpaid > 0 ? atFloor + 1 : 0;
    longestAtFloor = Math.max(longestAtFloor, atFloor);
  }
  const total = (list: typeof rows, of: (row: (typeof rows)[number]) => number): number => list.reduce((all, row) => all + of(row), 0);
  return {
    seed, report, gainYear: gain([]), gainYearUnhelped: gain(HELP), firstHouseMonth, firstHouseDay, upkeepFromMonth,
    monthsAfter: after.length, shortMonths: after.filter((row) => row.tax < row.wages + row.wagesUnpaid).length,
    short: rows.flatMap((row, k) => (upkeepFromMonth !== null && k >= upkeepFromMonth && row.tax < row.wages + row.wagesUnpaid ? [[k + 1, row.residents, row.tax, row.wages + row.wagesUnpaid] as const] : [])),
    taxAfter: total(after, (row) => row.tax), wagesAfter: total(after, (row) => row.wages + row.wagesUnpaid),
    longestAtFloor, endResidents: sim.view.city().population, endOfTier: ofTier, mostOfTier, makers: [...makers.values()],
  };
}
