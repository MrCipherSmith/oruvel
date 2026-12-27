// The Keepers in a played town (D_keepers; docs/planning/keepers.md, 8). No mission of the game has
// them yet, so this is mission 2's town with the Keepers laid over it: the same ground, goods and
// purse, and Ummelu and Kesti have arrived. Mission 2 grows no lentils and catches no fish, and Kesti is offered the one and
// Ummelu gives of the other, so the set gets a plot of lentils and a jetty as well (OWN_KINDS). What is measured is how many
// of the residents a number of shrines reaches, what the shrines take of the hands and do to the purse, and what the bond
// gives back, in four ways of playing (WAYS).
import { compileContent } from "@rc/content";
import type { ContentDb, RawContent } from "@rc/content";
import { withKeepers } from "@rc/content/keepers";
import { rawMission2Content } from "@rc/content/mission-2";
import type { FeastHeldEvent, KeeperAnswer, ReckoningHeldEvent, SimView } from "@rc/sim-core";
import type { SettlerPlan } from "./plan";
import { runSettler } from "./run";
import type { RunReport } from "./run";
import { loadWorld } from "./world";
import type { World } from "./world";

type Json = Record<string, unknown>;

export const KEEPERS_ON = "m02_clay_and_reed";
export const SHRINES = ["shrine_ummelu", "shrine_kesti"] as const;

/**
 * What a mission with Keepers brings itself and mission 2 does not have: the kinds are those of tools/drafts (shared/later-kinds.json,
 * the jetty) and of mission 3's draft (the lentils), starting values that no player has met yet.
 */
export const LENTILS = "lentil_plot";
export const JETTY = "fishing_jetty";
export const OWN_KINDS = {
  _note: "Test data of the settler, no rule of the game: a plot of lentils and a fishing jetty for the town with Keepers.",
  kinds: [
    {
      id: LENTILS, nameKey: "building.lentil_plot.name", footprint: { w: 2, h: 2 }, role: "farm_plot", sector: "water_food", roadAccess: { rule: "within", distance: 2 }, placeOn: ["floodplain"],
      plot: {
        minSide: 2, maxSide: 6, costPerTile: 2, tilesPerWorker: 4, growSeason: "greening", harvestMonth: "sickle", carter: "carter", tilesPerCarter: 4, harvestSpendPercent: 50,
        crops: [{ good: "lentils", yieldPerTile: 5 }],
      },
    },
    {
      id: JETTY, nameKey: "building.fishing_jetty.name", footprint: { w: 2, h: 2 }, role: "producer", cost: 55, workers: 5, sector: "water_food", roadAccess: { rule: "adjacent" }, placeOn: ["land"],
      fireRisePerMonth: 2, site: { resources: [], terrain: ["river"], distance: 6 }, desirability: { amount: -4, reach: 2 },
      producer: { recipes: [{ cycleDays: 4, inputs: [], output: { good: "fish", units: 1 } }], inputRoom: 0, outputRoom: 24, carter: "carter", carters: 1 },
    },
  ],
};

/**
 * Mission 2's documents with the Keepers on top, both of them arrived, and the knot Heard. `change` lays fields over a shrine's kind, to
 * try other rounds; `keepers` over the table of the Keepers, to try other numbers.
 */
export function rawKeepersContent(change: Json = {}, keepers: Json = {}): RawContent {
  const raw = withKeepers(rawMission2Content);
  const mission = raw.missions[0] as Json;
  const rules = raw.buildingRules.map((file, i) => {
    if (i < raw.buildingRules.length - 1) return file;
    const doc = file as { kinds: Json[] };
    return { ...doc, kinds: doc.kinds.map((kind) => ({ ...kind, ...change })) };
  });
  const list = (name: string, ...more: string[]): Json => ({ [name]: [...(mission[name] as string[]), ...more] });
  return {
    ...raw, buildingRules: [...rules, OWN_KINDS], keepers: { ...(raw.keepers as Json), ...keepers },
    missions: [{ ...mission, ...list("allowedBuildings", ...SHRINES, LENTILS, JETTY), ...list("allowedCrops", "lentils"), ...list("knots", "heard"), keepers: { arrived: ["ummelu", "kesti"] } }],
  };
}

/** When the settler builds shrines: the first at so many residents, then one for every so many, of each Keeper. */
export interface ShrinePlan { readonly atResidents: number; readonly residentsEach: number; readonly most: number; readonly keeps?: number }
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

/** Plots of a town with jetties, where mission 2's town ends with twelve: the fish feed so many that with twelve the granaries fill, the crop stays on the plots and the hands that wait for it are missing elsewhere. */
const MIXED_PLOTS = 8;
/** A jetty or a shrine is bought out of the town's own purse, with a month's wages left in it: a steward in debt builds neither. */
const OWN_RINGS = 60;
/** Two shrines of a Keeper up to 650 residents, three beyond: what keepers.md, 2.10 found to be enough. */
const WAY_SHRINES: ShrinePlan = { atResidents: 200, residentsEach: 325, most: 3, keeps: OWN_RINGS };

/** The plan of a town that also eats lentils and fish: one plot of four is of lentils from the fifth on, and a jetty stands for every 250 residents. The town without a shrine has them too. */
export function mixedPlan(plan: SettlerPlan): SettlerPlan {
  const chains = plan.chains ?? [];
  const at = chains.findIndex((entry) => entry.building === BEFORE);
  return {
    ...plan, plots: { ...plan.plots, max: MIXED_PLOTS, restAbove: 4, second: { building: LENTILS, from: 4, every: 4, most: 4 } },
    chains: [...chains.slice(0, at), { building: JETTY, atResidents: 200, residentsEach: 250, most: 3, keeps: OWN_RINGS }, ...chains.slice(at)],
  };
}

/**
 * The ways of playing the bounds are about (docs/planning/keepers.md, 8). "without": no shrine is ever built. "steady": shrines, with hands
 * early, and their offerings. "neglect": the shrines are built and then left without a hand and without an offering. "festive":
 * as "steady", and a feast for every day of a Keeper that the purse can pay for (D_keepers_feast).
 */
export const WAYS = ["without", "steady", "festive", "neglect"] as const;
export type Way = (typeof WAYS)[number];
export function wayPlan(plan: SettlerPlan, way: Way): SettlerPlan {
  const mixed = mixedPlan(plan);
  if (way === "without") return mixed;
  const kept = shrinePlan(mixed, WAY_SHRINES);
  if (kept.sectors === undefined) throw new Error("the plan of a town with Keepers has to order its sectors");
  // While the houses lack baskets the weavers go before the shrines; else every shrine costs a house its tier.
  const whenShort = kept.sectors.whenShort.filter((id) => id !== "worship");
  whenShort.splice(whenShort.indexOf("workshops") + 1, 0, "worship");
  return { ...kept, sectors: { ...kept.sectors, whenShort }, ...(way === "neglect" ? { forsakes: "worship" } : way === "festive" ? { feasts: { keeps: OWN_RINGS } } : {}) };
}

/** The same for a mission whose plan builds shrines itself (mission 3): with the plan as it is, or with feasts on top. */
export const feastPlan = (plan: SettlerPlan, way: Way): SettlerPlan => (way === "festive" ? { ...plan, feasts: { keeps: OWN_RINGS } } : plan);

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
  /** Hands in the shrines and hands in town; units of food made in the month, and of those fish. */
  readonly shrineHands: number;
  readonly hands: number;
  readonly food: number;
  readonly fish: number;
  /** What the food made would have cost at the goods' base prices, in rings, and of that what came from the plots; plots, and those of them that are not switched off. */
  readonly foodRings: number;
  readonly fieldRings: number;
  readonly plots: number;
  readonly sown: number;
  readonly mood: number;
  readonly heard: boolean;
}

/** A Keeper's day, with the month (from 1) on whose first tick it came. */
export type HeldDay = Omit<ReckoningHeldEvent, "kind"> & { readonly month: number };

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

export interface KeepersResult { readonly seed: number; readonly report: RunReport; readonly months: readonly ShrineMonth[]; readonly years: readonly TendedYear[]; readonly held: readonly HeldDay[]; readonly feasts: readonly FeastHeldEvent[]; /** Rings paid for them. */ readonly feastRings: number }

function lookAt(view: SimView, content: ContentDb, month: number): ShrineMonth {
  const b = view.buildings;
  let houses = 0;
  let shrineHands = 0;
  let plots = 0;
  let sown = 0;
  for (let i = 0; i < b.slots; i++) {
    const kind = content.buildings[b.kind[i] as number];
    if (b.alive[i] !== 1 || kind === undefined) continue;
    if (kind.plot !== null) plots++;
    if (kind.plot !== null && b.switchedOff(i) === null) sown++;
    if (kind.role === "house" && (b.residents[i] as number) > 0) houses++;
    if ((SHRINES as readonly string[]).includes(kind.id)) shrineHands += b.workers(i);
  }
  const city = view.city();
  const made = view.goodsBook().filter(({ good }) => content.goods[good]?.category === "food");
  const cropGoods = new Set(content.buildings.flatMap(({ plot }) => plot?.crops.map(({ good }) => good) ?? []));
  const worth = (rows: typeof made): number => rows.reduce((sum, { good, madeNow }) => sum + madeNow * (content.goods[good]?.basePrice ?? 0), 0);
  return {
    month, residents: city.population, houses, funds: view.funds, keepers: view.mission.keepers(), shrineHands, hands: city.workforce, mood: city.mood,
    plots, sown, foodRings: worth(made), fieldRings: worth(made.filter(({ good }) => cropGoods.has(good))),
    food: made.reduce((sum, { madeNow }) => sum + madeNow, 0), fish: made.find(({ good }) => content.goods[good]?.id === "fish")?.madeNow ?? 0,
    heard: view.mission.strands().some(({ knots }) => knots.some(({ knot, tied }) => tied && content.strands?.knots[knot]?.id === "heard")),
  };
}

export function measureKeepers(world: World, seed: number, years: number, plan: SettlerPlan): KeepersResult {
  const { content, mission } = world.start;
  const { daysPerMonth, months: yearMonths } = content.calendar;
  const months: ShrineMonth[] = [];
  const tended: TendedYear[] = [];
  const held: HeldDay[] = [];
  const feasts: FeastHeldEvent[] = [];
  let feastRings = 0;
  let days = 0;
  const { report } = runSettler(world, seed, {
    years, plan,
    onEvent: (event) => {
      if (event.kind === "reckoningHeld") held.push({ ...event, month: months.length + 1 });
      else if (event.kind === "feastHeld") feasts.push(event);
      else if (event.kind === "feastSet") feastRings += event.rings;
    },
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
  return { seed, report, months, years: tended, held, feasts, feastRings };
}
