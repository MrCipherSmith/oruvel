// CHECK 2 of mission 2 (docs/planning/m2-build-plan.md; docs/planning/campaign-mechanics.md 6.6):
// can the mission be won, and what do the towns beside the good one come to? Plays the settler and
// measures what the table of the check asks for, beside the report every run gives.
import type { SimEvent, SimView } from "@rc/sim-core";
import { UPKEEP_FROM, UPKEEP_TIER } from "./upkeep";
import { runSettler } from "./run";
import type { RunReport } from "./run";
import type { SettlerPlan } from "./plan";
import type { World } from "./world";

/** Rings over the settler's own reserve, and hands without work, from which a day counts as one on which something could be built. */
export const IDLE_RINGS = 100;
export const IDLE_HANDS = 5;

export interface OrderResult { readonly year: number; readonly asked: number; readonly taken: number; readonly sent: number; readonly rings: number }

export interface KnotResult {
  readonly knot: string;
  /** Month of play (from 1) of the first tie, or null; and the months it was tied. */
  readonly firstMonth: number | null;
  readonly months: number;
  /** Months it did not hold after its first tie, by what held it loose. */
  readonly holds: Readonly<Record<string, number>>;
}

export interface CrownResult {
  readonly seed: number;
  readonly report: RunReport;
  /** Years of play until the victory, in tenths; or null. */
  readonly wonYearsTenths: number | null;
  readonly status: string;
  /** Longest run of months whose wages the purse could not pay in full. */
  readonly longestAtFloor: number;
  /** Months from the first with UPKEEP_FROM people of tier 3 on, and those of them whose tax did not cover the wages due. */
  readonly monthsAfter: number;
  readonly shortMonths: number;
  /** Longest run of days before the victory with rings and hands to spare on which the settler gave no command that builds. */
  readonly longestIdle: number;
  readonly longestIdleFromDay: number;
  readonly orders: readonly OrderResult[];
  readonly knots: readonly KnotResult[];
  /** The families who came together: how many were announced and came, with the day of play of the notice and of their coming. */
  readonly wave: { readonly told: number; readonly came: number | null; readonly toldDay: number; readonly cameDay: number | null } | null;
  readonly endResidents: number;
  readonly peakResidents: number;
  /** Residents of the mission's best tier at the end, and the most on any day. */
  readonly endOfBest: number;
  readonly mostOfBest: number;
  /** The lowest the residents stood after the town had first reached 100. */
  readonly lowestAfterHundred: number | null;
  /** Month ends on which hall or reckoners had fewer hands than they need. */
  readonly taxHandsShortMonths: number;
  /** Month ends on which the town counted a month of hunger. */
  readonly hungerMonths: number;
  /** Months the purse was in debt, by the length of each spell; the last one is still open when `endedInDebt`. */
  readonly debts: readonly number[];
  readonly endedInDebt: boolean;
  /** Days of play on which the stages of the monument were done; empty in a mission without one. */
  readonly stages: readonly number[];
  /** The moments of the scripted thin year as they came, each with its year of play. */
  readonly lowYear: readonly string[];
  /** Buildings by content id, and units of each good outside the houses, at the end. */
  readonly standing: Readonly<Record<string, number>>;
  readonly stores: readonly number[];
}

export interface CrownOptions { readonly plan?: SettlerPlan; readonly floods?: readonly { readonly year: number; readonly strength: string }[]; readonly playOn?: boolean }

export function measureCrown(world: World, seed: number, years: number, options: CrownOptions = {}): CrownResult {
  const { content, mission } = world.start;
  const plan = options.plan ?? world.plan;
  const { calendar } = content;
  const cottage = content.housing.tiers.findIndex((entry) => entry.id === UPKEEP_TIER);
  const administration = content.labour.sectors.findIndex((entry) => entry.id === "administration");
  const orders: OrderResult[] = [];
  const knots = new Map<number, { knot: string; firstMonth: number | null; months: number; holds: Record<string, number> }>();
  let wave: { told: number; came: number | null; toldDay: number; cameDay: number | null } | null = null;
  let day = 0;
  let built = 0;
  let idle = 0;
  let longestIdle = 0;
  let longestIdleFromDay = 0;
  let upkeepFromMonth: number | null = null;
  let ofBest = 0;
  let mostOfBest = 0;
  let hundred = false;
  let lowestAfterHundred: number | null = null;
  let taxHandsShortMonths = 0;
  let hungerMonths = 0;
  const debts: number[] = [];
  let inDebt = false;
  const stages: number[] = [];
  const lowYear: string[] = [];
  const waves = { get: () => wave };

  const onEvent = (event: SimEvent, tick: number): void => {
    switch (event.kind) {
      case "buildingAdded": case "roadsChanged": built++; break;
      case "wareOrderClosed": orders.push({ year: Math.trunc((tick - 1) / (calendar.ticksPerDay * calendar.daysPerMonth * calendar.months.length)) + 1, asked: event.asked, taken: event.taken, sent: event.sent, rings: event.amount }); break;
      case "familyWaveAnnounced": wave = { told: event.families, came: null, toldDay: day, cameDay: null }; break;
      case "familyWaveCame": wave = { told: event.announced, came: event.families, toldDay: waves.get()?.toldDay ?? -1, cameDay: day }; break;
      case "monumentStageDone": stages.push(day); break;
      case "lowYear": lowYear.push(`${event.moment}@${((day + 1) / (calendar.daysPerMonth * calendar.months.length)).toFixed(1)}`); break;
      default:
    }
  };
  const onDay = (view: SimView): void => {
    const city = view.city();
    if (built === 0 && view.mission.wonTick < 0 && view.funds >= plan.reserveFunds + IDLE_RINGS && city.unemployed >= IDLE_HANDS) {
      idle++;
      if (idle > longestIdle) { longestIdle = idle; longestIdleFromDay = day - idle + 1; }
    } else idle = 0;
    built = 0;
    day++;
    if (city.population >= 100) hundred = true;
    if (hundred && (lowestAfterHundred === null || city.population < lowestAfterHundred)) lowestAfterHundred = city.population;
    let ofCottage = 0;
    ofBest = 0;
    const b = view.buildings;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1 || content.buildings[b.kind[i] as number]?.role !== "house") continue;
      if ((b.tier[i] as number) >= cottage) ofCottage += b.residents[i] as number;
      if ((b.tier[i] as number) >= mission.maxHousingTier) ofBest += b.residents[i] as number;
    }
    mostOfBest = Math.max(mostOfBest, ofBest);
    const month = Math.trunc((day - 1) / calendar.daysPerMonth) + 1;
    if (ofCottage >= UPKEEP_FROM) upkeepFromMonth ??= month;
    if (day % calendar.daysPerMonth !== 0) return;
    if (view.trouble.famineMonths > 0) hungerMonths++;
    if (view.funds < 0) debts.push(inDebt ? (debts.pop() ?? 0) + 1 : 1);
    inDebt = view.funds < 0;
    const hands = view.labour().sectors.find((row) => row.sector === administration);
    if (hands !== undefined && hands.employed < hands.jobs) taxHandsShortMonths++;
    for (const strand of view.mission.strands()) for (const entry of strand.knots) {
      let row = knots.get(entry.knot);
      if (row === undefined) knots.set(entry.knot, row = { knot: content.strands?.knots[entry.knot]?.id ?? "?", firstMonth: null, months: 0, holds: {} });
      if (entry.tied) { row.firstMonth ??= month; row.months++; }
      if (entry.hold !== null) row.holds[entry.hold] = (row.holds[entry.hold] ?? 0) + 1;
    }
  };
  const { sim, report } = runSettler(world, seed, {
    years, plan, onDay, onEvent, ...(options.floods === undefined ? {} : { floods: options.floods }),
    ...(options.playOn === true ? {} : { until: (view: SimView) => view.mission.wonTick >= 0 || view.mission.status === "lost" }),
  });
  const rows = sim.view.annals();
  let atFloor = 0;
  let longestAtFloor = 0;
  for (const row of rows) {
    atFloor = row.wagesUnpaid > 0 ? atFloor + 1 : 0;
    longestAtFloor = Math.max(longestAtFloor, atFloor);
  }
  const after = upkeepFromMonth === null ? [] : rows.slice(upkeepFromMonth);
  const standing: Record<string, number> = {};
  const stores = content.goods.map(() => 0);
  const town = sim.view.buildings;
  for (let i = 0; i < town.slots; i++) {
    const kind = content.buildings[town.kind[i] as number];
    if (town.alive[i] !== 1 || kind === undefined) continue;
    standing[kind.id] = (standing[kind.id] ?? 0) + 1;
    if (kind.role !== "house") for (let good = 0; good < stores.length; good++) stores[good] = (stores[good] as number) + town.stock(i, good);
  }
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  return {
    seed, report, wonYearsTenths: report.wonDay === null ? null : Math.round(((report.wonDay + 1) * 10) / daysPerYear), status: sim.view.mission.status,
    longestAtFloor, monthsAfter: after.length, shortMonths: after.filter((row) => row.tax < row.wages + row.wagesUnpaid).length,
    longestIdle, longestIdleFromDay, orders, knots: [...knots.values()], wave, endResidents: sim.view.city().population, peakResidents: report.peakPopulation,
    endOfBest: ofBest, mostOfBest, lowestAfterHundred, taxHandsShortMonths, hungerMonths, debts, endedInDebt: inDebt, stages, lowYear, standing, stores,
  };
}
