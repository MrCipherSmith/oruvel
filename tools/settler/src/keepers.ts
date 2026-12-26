// The Keepers in a played town (D_keepers; docs/planning/keepers.md, 8). No mission of the game has
// them yet, so this is mission 2's town with the Keepers laid over it: the same ground, goods and
// purse, and Ummelu and Kesti have arrived. What is measured is how many of the residents a number of
// shrines reaches, what the shrines take of the hands and what they do to the purse.
import { compileContent } from "@rc/content";
import type { ContentDb, RawContent } from "@rc/content";
import { withKeepers } from "@rc/content/keepers";
import { rawMission2Content } from "@rc/content/mission-2";
import type { KeeperAnswer, SimView } from "@rc/sim-core";
import type { SettlerPlan } from "./plan";
import { runSettler } from "./run";
import type { RunReport } from "./run";
import { loadWorld } from "./world";
import type { World } from "./world";

type Json = Record<string, unknown>;

export const KEEPERS_ON = "m02_clay_and_reed";
export const SHRINES = ["shrine_ummelu", "shrine_kesti"] as const;

/** Mission 2's documents with the Keepers on top, both of them arrived. `change` lays fields over a shrine's kind, to try other rounds. */
export function rawKeepersContent(change: Json = {}): RawContent {
  const raw = withKeepers(rawMission2Content);
  const mission = raw.missions[0] as Json;
  const rules = raw.buildingRules.map((file, i) => {
    if (i < raw.buildingRules.length - 1) return file;
    const doc = file as { kinds: Json[] };
    return { ...doc, kinds: doc.kinds.map((kind) => ({ ...kind, ...change })) };
  });
  return { ...raw, buildingRules: rules, missions: [{ ...mission, allowedBuildings: [...(mission["allowedBuildings"] as string[]), ...SHRINES], keepers: { arrived: ["ummelu", "kesti"] } }] };
}

/** When the settler builds shrines: the first at so many residents, then one for every so many, of each Keeper. */
export interface ShrinePlan { readonly atResidents: number; readonly residentsEach: number; readonly most: number }
export const SHRINE_PLAN: ShrinePlan = { atResidents: 200, residentsEach: 300, most: 3 };

/**
 * The plan with a line for each Keeper's shrine, before the first of its works that a town can put off
 * (`BEFORE`); `null` leaves the plan as it is. `ahead` puts the shrines' sector right behind food and watch, as a
 * steward does who wants them manned in the months of the fields; without it they stand near the
 * end of the order, where the data has them.
 */
export function shrinePlan(plan: SettlerPlan, shrines: ShrinePlan | null, ahead = true): SettlerPlan {
  if (shrines === null) return plan;
  const early = (order: readonly string[]): string[] => [...order.slice(0, 2), "worship", ...order.slice(2)];
  const sectors = plan.sectors === undefined || !ahead ? {} : { sectors: { ...plan.sectors, first: early(plan.sectors.first), whenShort: early(plan.sectors.whenShort) } };
  const chains = plan.chains ?? [];
  const at = chains.findIndex((entry) => entry.building === BEFORE);
  return { ...plan, ...sectors, chains: [...chains.slice(0, at), ...SHRINES.map((building) => ({ building, ...shrines })), ...chains.slice(at)] };
}
const BEFORE = "mender_yard";

export async function keepersWorld(raw: RawContent = rawKeepersContent()): Promise<World> {
  const world = await loadWorld(KEEPERS_ON);
  const content = compileContent(raw);
  return { ...world, start: { ...world.start, content, mission: content.missions[0] as World["start"]["mission"] } };
}

/** The town as it stood at the end of a month: who lives there and whom each Keeper's walker has reached. */
export interface ShrineMonth {
  readonly month: number;
  readonly residents: number;
  readonly houses: number;
  readonly funds: number;
  readonly keepers: readonly KeeperAnswer[];
}

/** A Keeper's whole time in one year, as "Tended" is judged by it, with the least and the most that stood in it. */
export interface TendedYear {
  readonly keeper: number;
  readonly month: number;
  readonly residents: number;
  readonly percent: number;
  readonly enough: boolean;
  /** Shrines that had stood since before the first of the months, and of those months the ones that ended without a hand in any shrine. */
  readonly shrines: number;
  readonly bare: number;
}

export interface KeepersResult { readonly seed: number; readonly report: RunReport; readonly months: readonly ShrineMonth[]; readonly years: readonly TendedYear[] }

function lookAt(view: SimView, content: ContentDb, month: number): ShrineMonth {
  const b = view.buildings;
  let houses = 0;
  for (let i = 0; i < b.slots; i++) if (b.alive[i] === 1 && content.buildings[b.kind[i] as number]?.role === "house" && (b.residents[i] as number) > 0) houses++;
  return { month, residents: view.city().population, houses, funds: view.funds, keepers: view.mission.keepers() };
}

export function measureKeepers(world: World, seed: number, years: number, plan: SettlerPlan): KeepersResult {
  const { content, mission } = world.start;
  const { daysPerMonth, months: yearMonths } = content.calendar;
  const months: ShrineMonth[] = [];
  const tended: TendedYear[] = [];
  let days = 0;
  const { report } = runSettler(world, seed, {
    years, plan,
    onDay: (view) => {
      days++;
      if (days % daysPerMonth === 0) months.push(lookAt(view, content, days / daysPerMonth));
      // The sums of a time that is over stand in the view from the first day of the next month on.
      if (days % daysPerMonth !== 1 || days === 1) return;
      const ended = (mission.startMonth + (days - 1) / daysPerMonth - 1) % yearMonths.length;
      for (const { keeper, last } of view.mission.keepers()) {
        const span = content.keepers?.keepers[keeper]?.months ?? [];
        if (last === null || span.at(-1) !== ended) continue;
        const seen = months.slice(-span.length).map((row) => row.keepers.find((k) => k.keeper === keeper));
        const before = months.at(-span.length - 1)?.keepers.find((k) => k.keeper === keeper)?.shrines ?? 0;
        tended.push({
          keeper, month: months.length, residents: Math.round(last.all / span.length), percent: (100 * last.served) / last.all, enough: last.enough,
          shrines: Math.min(before, ...seen.map((k) => k?.shrines ?? 0)), bare: seen.filter((k) => k !== undefined && k.manned === 0).length,
        });
      }
    },
  });
  return { seed, report, months, years: tended };
}
