// The build plan of the scripted settler: which kinds to build, how large, how many, and
// when. Numbers live in the plan file beside the mission; the heuristics live in rules.ts.

import { REQUEST_POLICIES } from "./market";
import type { MarketPlan } from "./market";
import { TRADE_POLICIES } from "./trade";
import type { TradePolicy } from "./trade";

export interface SettlerPlan {
  readonly version: 1;
  readonly mission: string;
  /** Content ids of the kinds the settler builds with. */
  readonly road: string;
  readonly house: string;
  readonly well: string;
  readonly granary: string;
  readonly stall: string;
  readonly post: string;
  readonly plot: string;
  /** Rings the settler never spends. */
  readonly reserveFunds: number;
  /** Placements in one decision step (one game day). */
  readonly commandsPerDay: number;
  readonly site: {
    readonly rowMin: number;
    readonly rowMax: number;
    /** How far the field road reaches into the floodplain, and how wide a strip on each side is scored. */
    readonly plainDepth: number;
    readonly plainHalfWidth: number;
    readonly pointsPerPlainTile: number;
    readonly pointsPerRoadTile: number;
    readonly pickFromBest: number;
    /** Most columns between the edge of the plain and the first homes: the land climbs in bands too narrow for a house. */
    readonly homesWithin: number;
    /** False: the street is not joined to the map's entry (families walk over open ground anyway). */
    readonly roadFromEntry: boolean;
  };
  readonly streets: {
    readonly length: number;
    /** Columns in the middle of a street kept free of lots, for granary, stalls and posts. */
    readonly civicColumns: number;
    /** Rows of the streets counted from the main street, in the order they are opened. The first is 0. */
    readonly offsets: readonly number[];
    /** Rows on either side of the main street in which wells are looked for. Absent: 16, too few for streets farther out than that. */
    readonly wellRows?: number;
  };
  readonly lots: { readonly perStep: number; readonly max: number; readonly vacancyBelow: number;
    /** With so many rings in the purse a town marks lots for more families at once. Absent: `vacancyBelow` always. */
    readonly withRings?: { readonly funds: number; readonly vacancyBelow: number };
  };
  readonly plots: {
    readonly side: number;
    /** Plots drawn on the first day, before anyone lives in the town. */
    readonly atStart: number;
    readonly max: number;
    readonly unitsPerPlot: number;
    /** Food aimed at, in percent of what the residents eat in a year. */
    readonly foodPercent: number;
    readonly pointsPerRoadTile: number;
    /**
     * Widths and heights tried for a plot, where the plain is too steep for squares of `side`:
     * a plot lies on level ground. Without it only squares are drawn.
     */
    readonly shapes?: readonly (readonly [number, number])[];
    /** Another field road is laid before a plot goes on ground that gets less than this share of the floods, in thousandths. */
    readonly leastWater?: number;
    /** Rows, counted from the main street, of the field roads laid when the ground beside the first is used up. */
    readonly moreRoads?: readonly number[];
    /** How far those reach into the plain; absent: as far as the first. */
    readonly moreDepth?: number;
    /** True: nothing else is built where these roads will meet the town, so that a yard by the river does not shut the fields in. */
    readonly keepRoads?: boolean;
    /**
     * Each year, before the sowing, the plots a town can do without rest: those without which the stores and the plots that are sown
     * still feed everybody until the harvest after next, and so many months more. Never more than half of them. Absent: all are sown.
     */
    readonly restAbove?: number;
    /** A second kind of plot: once `from` plots stand, one of every `every` more is of it, `most` at the most. It counts as a plot everywhere else. */
    readonly second?: { readonly building: string; readonly from: number; readonly every: number; readonly most: number };
  };
  readonly services: {
    readonly granaryResidentsEach: number;
    readonly stallResidentsEach: number;
    readonly postLotsEach: number;
    readonly firstPostAtResidents: number;
    readonly firstStallAtResidents: number;
  };
  /**
   * How the Council's questions are met (decision D_council_question; `pnpm balance --questions`),
   * absent in a mission's plan file: then no letter is ever answered, which declines it.
   *   decline   says no to every question;
   *   ignore    takes every question on and plays on as if nothing had been asked;
   *   take      takes every question on and works for it: see `pursuit` in settler.ts;
   *   weigh     takes a question on only where the town can spare what it asks for, and works for it.
   * With any of them the town is governed on after the victory.
   */
  readonly questions?: QuestionPolicy;
  /** Only the question of this year (from 1) is taken on, the others are declined: to measure one by itself. Absent: every year. */
  readonly questionYear?: number;
  /** What the settler asks of guests from a far land (0 or 1: the first or the second thing they offer). Absent: it lets them rest. */
  readonly guests?: 0 | 1;
  /** How the settler deals with a caravan that visits (trade.ts). Absent: it does not. */
  readonly trade?: TradePolicy;
  /** Rings that must stay in the purse after a deal that buys something; the plan's reserve if that is more. Absent: the reserve alone. */
  readonly tradeKeep?: number;
  /** The later mission whose town's caravan is admitted as soon as this one is won and governed on, as the page does when that mission is won too (D_soku_bend_caravan). Absent: nobody. */
  readonly admit?: string;
  /** The town plays on after its victory, and with `true` it raises its own as soon as that is offered (D_families_and_ages). Absent: as before, and no offer is taken. */
  readonly raise?: boolean;
  /**
   * Labour sectors that get their hands first, in this order, while the stores and the shops hold
   * at least so many units of a good, and those that do while they hold fewer. The sectors not
   * named follow in the order of the data; without this field the order is left alone.
   */
  readonly sectors?: { readonly first: readonly string[]; readonly whenShort: readonly string[]; readonly whileHeld: { readonly good: string; readonly atLeast: number } };
  /**
   * The buildings of a town that makes things (mission 2; decision D_m2_chains), in the order in
   * which they are wanted: the first at `atResidents`, then one for every `residentsEach`, and
   * never more than `most`. Where each one goes follows from its kind: beside the ground its site
   * rule names, clear of the homes it would spoil, or on the civic strip.
   */
  readonly chains?: readonly { readonly building: string; readonly atResidents: number; readonly residentsEach: number; readonly most: number;
    /** Bought only while so many rings are left in the purse afterwards, never on the Council's loan; nothing else waits for it. */
    readonly keeps?: number;
    /** True: near the far end of the field roads instead of near the town, for the yard whose blocks the crews carry to a monument there. */
    readonly byFields?: boolean;
    /** True: once the civic strip is full, beside the path from which most homes without its service are within a round, instead of as near the middle of the town as it fits. */
    readonly nearHomes?: boolean;
  }[];
  /**
   * The hall and the reckoners of a town that pays its own way (mission 2; decision D_m2_purse),
   * absent for a mission whose Council pays. The hall is built once so many live in the town,
   * then one reckoner for every so many residents. Neither waits for free hands: without them
   * no tax comes in. The settler leaves tax and wages at the default steps.
   */
  readonly purse?: { readonly hall: string; readonly reckoner: string; readonly hallAtResidents: number; readonly reckonerResidentsEach: number;
    /** Rings that lots, fields, wells and the like may not touch from the day the first workshop is due until the hall stands. */
    readonly keepForWorks?: number;
    /** The hall is bought with rings alone, as the guide's "save up" is taken by a newcomer, and never on the Council's loan. */
    readonly savesUp?: boolean;
  };
  /**
   * Good streets (mission 2; decision D_m2_streets_and_crown). Once so many people live in the
   * town, beds of `garden` are laid where they lift the most houses that carried water reaches to
   * what the best tier the mission allows asks for, until `homes` lots have it; then the road
   * beside such houses is paved with `paved`, out of a purse that keeps `keepForPaving` rings.
   */
  readonly streetsOfTheBest?: { readonly garden: string; readonly paved: string; readonly atResidents: number; readonly homes: number; readonly keepForPaving: number; readonly pavedTiles: number };
  /**
   * How the yearly order for household ware is met: the answer given on the day it is asked, and
   * the units of each good that stay in the stores for the town's own houses until the last month.
   * Absent: no order is ever answered.
   */
  readonly wareOrder?: { readonly answer: "all" | "half" | "none"; readonly keep: number;
    /** The goods the settler sends itself; absent: every good of the order. On the last day the stores send what is owed anyway. */
    readonly sends?: readonly string[];
  };
  /** A sector whose buildings are built and then left: its switch goes off as soon as one of them stands, and nothing is gathered for a Keeper (D_keepers). */
  readonly forsakes?: string;
  /** A feast for every Keeper, once for each of its days, ordered as soon as the notice was given and with so many rings left over (D_keepers_feast). Absent: none is ever held.
   * `great`: a great feast in its place wherever the stores hold what it asks for beside what is promised to a neighbour (D_dovar_and_great_feasts).
   * `onlyNeeded`: a small one only where visits and offering together would not tie a cord, as a steward does who reads the Keepers' page. */
  readonly feasts?: { readonly keeps: number; readonly great?: boolean; readonly onlyNeeded?: boolean };
  /**
   * A bridge to the other bank and a field road behind it (D_footbridge), once so many live in the town and the purse keeps so many rings after
   * all of it: where the way from the town's roads to a narrow place is shortest. `depth`: how far that road goes. Absent: the town keeps to its bank.
   */
  readonly bridge?: { readonly road: string; readonly atResidents: number; readonly keeps: number; readonly depth: number };
  /** The tax step (index) set on the first day; absent: the default stays. */
  readonly taxStep?: number;
  /** Years of play after which it goes to the default step after all. Absent: it never does. */
  readonly taxStepYears?: number;
  /**
   * Plots with another crop than the first one the mission allows (mission 3; decision D_works), by residents like `chains`. Those
   * that do not feed come on top of the plots the town eats from. Absent: every plot keeps its first crop.
   */
  readonly crops?: readonly { readonly good: string; readonly atResidents: number; readonly residentsEach: number; readonly most: number; readonly feeds: boolean }[];
  /** The towns the budget test plays (`pnpm budget`) in place of its three seeds and nine years, for a mission the settler does not win from every seed: the test asks for the size of a town that has won. */
  readonly budgetRuns?: { readonly seeds: readonly number[]; readonly years: number };
  /** The most a building of a kind may keep of a good: "keep at most", as a steward sets it so that one good does not fill the yards. */
  readonly limits?: readonly { readonly building: string; readonly good: string; readonly limit: number }[];
  /**
   * What the town does for lean years where its stores can keep a reserve and its fields take silt (D_granary_reserve,
   * D_silt_on_the_fields). `reserve`: units of food each granary keeps back, named once it holds half as much again; all are opened
   * when a tenth of the people have less than a month at home. `fieldsFirst`: silt goes to the fields before the workshops.
   */
  readonly lean?: { readonly reserve: number; readonly fieldsFirst: boolean };
  /** Trade with partner towns and the requests of neighbours (mission 4; market.ts). Absent: no route is opened and no request answered, which declines it. */
  readonly market?: MarketPlan;
  /** Jobs a new building may create beyond the present workforce. */
  readonly labourSlack: number;
  /**
   * Optional, and absent in a mission's plan file: how a careless town is played in the
   * balance tool's sweeps (`pnpm balance --plan`). `maxPosts` is the most watch posts ever
   * built; `postAtStreetEnd` puts a post where it watches least, at an end of a street,
   * instead of in the middle of the town; `rebuild` false leaves rubble as it lies.
   *
   * Where the fields go (decision D_food_and_fields; `pnpm balance --plan newcomer|guided`):
   * `fields` "edge" marks plots on the floodplain nearest the town and never looks at the
   * flood: a path along the edge of the plain, plots on the strip of green beside it, the
   * nearest to the street first. That is the guide's old wording taken literally ("on the green
   * floodplain by a road"). "sure" marks plots only on ground the flood covers in every year
   * of the mission, the nearest to the street first, beside a path into the plain: the new
   * wording taken literally. Absent: the plan's own choice, by how often the flood comes less
   * the length of the road.
   *
   * `maxStalls` is the most food stalls ever built (0: the town feeds nobody).
   * `stallsOffAtHarvest` clears every stall on the first day of the harvest month while the
   * goods goal is not met and builds none in that month: the trick the efficiency player of
   * browser round 2 found (D-1), so that it can be measured.
   *
   * How a purse is wasted (decision D_council_pays_for_deeds). `spree` is what the town does
   * with every ring it may spend, debt included, on its first two days: "houses" marks lots
   * for as long as the purse and the ground allow, before anything else is built (what the
   * owner did); "paths" lays paths far from the town, which bring nobody anything. From the
   * third day on the town is played with sense: `peopleFirst` puts the cheap things that bring
   * people (lots, then a well) before the fields and the granary, so that a town with next to
   * no rings reaches the Council's first step first.
   */
  readonly careless?: {
    readonly maxPosts?: number; readonly postAtStreetEnd?: boolean; readonly rebuild?: boolean;
    readonly fields?: "edge" | "sure"; readonly maxStalls?: number; readonly stallsOffAtHarvest?: boolean;
    readonly spree?: "houses" | "paths"; readonly peopleFirst?: boolean;
  };
}

/** The towns of check 2 (docs/planning/campaign-mechanics.md 6.6), by name. */
export const CROWN_VARIANTS = ["normal", "no-order", "huts", "all-on-lots", "highest-tax", "highest-tax-kept", "no-room", "workshops"] as const;
export type CrownVariant = (typeof CROWN_VARIANTS)[number];
/** The steepest tax step, and the lots of a town that is full before the families who come together do. */
const STEEPEST_TAX = 4;
/** Years after which a steward has seen that no house rises under it. */
const STEEP_YEARS = 2;
const FEW_LOTS = 28;
const MANY: readonly string[] = ["reed_camp", "basket_weaver"];
const MANY_TIMES = 3;

/**
 * A mission 2 plan as shipped or as one of the towns it is compared with: no order ever taken on;
 * huts without a workshop; every ring on lots in the first two days, then played with sense; the
 * steepest tax from the first day, for two years or for good; a town too small for the families who come together;
 * and one that builds the craft of baskets three times over, for the caravan that buys them (D_naveth_buys_wares).
 */
export function crownVariant(plan: SettlerPlan, variant: CrownVariant): SettlerPlan {
  switch (variant) {
    case "normal": return plan;
    case "no-order": return { ...plan, wareOrder: { answer: "none", keep: 0 } };
    case "huts": {
      const plain: { -readonly [K in keyof SettlerPlan]: SettlerPlan[K] } = { ...plan, chains: [] };
      delete plain.streetsOfTheBest;
      delete plain.wareOrder;
      return plain;
    }
    case "all-on-lots": return { ...plan, commandsPerDay: 1000, careless: { spree: "houses" } };
    case "highest-tax": return { ...plan, taxStep: STEEPEST_TAX, taxStepYears: STEEP_YEARS };
    case "highest-tax-kept": return { ...plan, taxStep: STEEPEST_TAX };
    case "no-room": return { ...plan, lots: { ...plan.lots, max: FEW_LOTS } };
    case "workshops": return { ...plan, chains: (plan.chains ?? []).map((entry) => (MANY.includes(entry.building) ? { ...entry, residentsEach: Math.max(1, Math.trunc(entry.residentsEach / MANY_TIMES)), most: entry.most * MANY_TIMES } : entry)) };
  }
}

/** The towns whose first years are looked at (idle.ts; decision D_m2_early_years). */
export const EARLY_VARIANTS = ["shipped", "guide", "frugal", "huts", "all-on-lots"] as const;
export type EarlyVariant = (typeof EARLY_VARIANTS)[number];

/**
 * "guide" does what the guide says in its order: every first building in the first days, the craft
 * of baskets with them, ten lots, and then it saves up for hall and counting house without a loan.
 * "frugal" is the shipped town that takes no loan for its hall. The others are those of check 2.
 */
export function earlyVariant(plan: SettlerPlan, variant: EarlyVariant): SettlerPlan {
  const purse = plan.purse === undefined ? {} : { purse: { ...plan.purse, savesUp: true } };
  switch (variant) {
    case "shipped": return plan;
    case "guide": return {
      ...plan, ...purse, lots: { ...plan.lots, perStep: 5, vacancyBelow: 8 }, plots: { ...plan.plots, atStart: 1, foodPercent: 100 }, services: { ...plan.services, firstPostAtResidents: 0 },
      chains: (plan.chains ?? []).map((entry, k) => (k < 3 ? { ...entry, atResidents: 1 } : entry)), labourSlack: 20,
    };
    case "frugal": return { ...plan, ...purse };
    case "huts": case "all-on-lots": return crownVariant(plan, variant);
  }
}

export const QUESTION_POLICIES = ["decline", "ignore", "take", "weigh"] as const;
export type QuestionPolicy = (typeof QUESTION_POLICIES)[number];

/** The plans `pnpm balance --plan` can play, by name. */
export const PLAN_VARIANTS = ["shipped", "no-post", "bad-post", "newcomer", "guided", "no-stall", "stalls-off", "newcomer-stalls-off", "spend-all-at-once", "waste-all-at-once"] as const;
export type PlanVariant = (typeof PLAN_VARIANTS)[number];

/**
 * Rows of the plain's edge the "edge" fields run along, north and south of the street: room
 * for the plan's plots in one row on each side (8 plots of 4 tiles: 16 rows each way).
 */
export function edgeRows(plan: SettlerPlan): number {
  return plan.plots.side * Math.ceil(plan.plots.max / 2);
}

/**
 * A mission's plan, played as shipped or as one of the towns the balance tool compares it
 * with: no watch post at all, one post at the end of a street; fields where the old guide
 * pointed ("newcomer") or where the new one points ("guided"); a town that never builds a
 * food stall ("no-stall": lots for the whole population goal at the first housing step,
 * since a house that is not fed never rises); and the shipped town and the newcomer's with
 * the stalls cleared for the harvest month ("stalls-off", "newcomer-stalls-off"); and the
 * two that spend every ring they may in the first two days, on house lots
 * ("spend-all-at-once") or on paths that lead nowhere ("waste-all-at-once").
 */
export function planVariant(plan: SettlerPlan, variant: PlanVariant, rebuild = true): SettlerPlan {
  const careless = {
    ...(variant === "no-post" ? { maxPosts: 0 } : variant === "bad-post" ? { maxPosts: 1, postAtStreetEnd: true } : {}),
    ...(variant === "newcomer" || variant === "newcomer-stalls-off" ? { fields: "edge" as const } : variant === "guided" ? { fields: "sure" as const } : {}),
    ...(variant === "no-stall" ? { maxStalls: 0 } : {}),
    ...(variant === "stalls-off" || variant === "newcomer-stalls-off" ? { stallsOffAtHarvest: true } : {}),
    ...(variant === "spend-all-at-once" ? { spree: "houses" as const, peopleFirst: true } : variant === "waste-all-at-once" ? { spree: "paths" as const, peopleFirst: true } : {}),
    ...(rebuild ? {} : { rebuild: false }),
  };
  if (Object.keys(careless).length === 0) return plan;
  if (variant === "waste-all-at-once") {
    // It has to live on very little: lots two at a time, and no road to the valley's entry, since families walk over open ground anyway.
    return { ...plan, reserveFunds: SPEND_ALL, lots: { ...plan.lots, perStep: 2 }, site: { ...plan.site, roadFromEntry: false }, careless };
  }
  if (variant === "no-stall" || variant === "spend-all-at-once") {
    // More streets along the plain as well: the lots must stand where a well reaches them, and the plan's own streets hold about 45.
    const step = plan.streets.offsets.reduce((least, offset) => (offset > 0 && offset < least ? offset : least), Infinity);
    const far = plan.streets.offsets.reduce((most, offset) => Math.max(most, Math.abs(offset)), 0);
    const more = Number.isFinite(step) ? [far + step, -(far + step), far + 2 * step, -(far + 2 * step)] : [];
    if (variant === "spend-all-at-once") {
      return {
        ...plan, reserveFunds: SPEND_ALL, commandsPerDay: 1000, lots: { ...plan.lots, perStep: 2, max: SPREE_LOTS },
        streets: { ...plan.streets, offsets: [...plan.streets.offsets, ...more] }, careless,
      };
    }
    return { ...plan, lots: { ...plan.lots, max: NO_STALL_LOTS }, streets: { ...plan.streets, offsets: [...plan.streets.offsets, ...more] }, careless };
  }
  return { ...plan, careless };
}

/** Lots of the town that feeds nobody: 250 residents at 5 to a reed shelter are 50 lots, and a few to spare. */
export const NO_STALL_LOTS = 56;
/** More lots than the ground beside the streets holds: the purse or the ground ends the spree, not the plan. */
const SPREE_LOTS = 1000;
/** A reserve far below any debt limit: the town spends until the simulation refuses. */
const SPEND_ALL = -100000;

const STRINGS = ["mission", "road", "house", "well", "granary", "stall", "post", "plot"] as const;
/** Every number of the plan with its lowest and highest accepted value (guards against slips, not game rules). */
const NUMBERS: readonly (readonly [string, number, number])[] = [
  ["reserveFunds", -100000, 100000], ["commandsPerDay", 1, 1000], ["labourSlack", 0, 1000],
  ["site.rowMin", 0, 4096], ["site.rowMax", 0, 4096], ["site.plainDepth", 1, 256], ["site.plainHalfWidth", 1, 64],
  ["site.pointsPerPlainTile", 0, 1000], ["site.pointsPerRoadTile", 0, 1000], ["site.pickFromBest", 1, 1000], ["site.homesWithin", 0, 64],
  ["streets.length", 6, 256], ["streets.civicColumns", 0, 64],
  ["lots.perStep", 1, 1000], ["lots.max", 1, 1000], ["lots.vacancyBelow", 0, 100000],
  ["plots.side", 1, 64], ["plots.atStart", 0, 1000], ["plots.max", 0, 1000], ["plots.unitsPerPlot", 1, 100000],
  ["plots.foodPercent", 1, 10000], ["plots.pointsPerRoadTile", 0, 1000],
  ["services.granaryResidentsEach", 1, 100000], ["services.stallResidentsEach", 1, 100000], ["services.postLotsEach", 1, 100000],
  ["services.firstPostAtResidents", 0, 100000], ["services.firstStallAtResidents", 0, 100000],
];

function read(doc: unknown, path: string): unknown {
  let at: unknown = doc;
  for (const part of path.split(".")) {
    if (typeof at !== "object" || at === null) return undefined;
    at = (at as Record<string, unknown>)[part];
  }
  return at;
}

/** Checks a plan document. Throws an Error that names the first bad field. */
export function parsePlan(doc: unknown): SettlerPlan {
  if (read(doc, "version") !== 1) throw new Error("settler plan: version must be 1");
  for (const key of STRINGS) {
    const value = read(doc, key);
    if (typeof value !== "string" || value === "") throw new Error(`settler plan: ${key} must be an id`);
  }
  for (const [path, low, high] of NUMBERS) {
    const value = read(doc, path);
    if (typeof value !== "number" || !Number.isInteger(value) || value < low || value > high) {
      throw new Error(`settler plan: ${path} must be a whole number from ${String(low)} to ${String(high)}`);
    }
  }
  if (typeof read(doc, "site.roadFromEntry") !== "boolean") throw new Error("settler plan: site.roadFromEntry must be true or false");
  const keepRoads = read(doc, "plots.keepRoads");
  if (keepRoads !== undefined && typeof keepRoads !== "boolean") throw new Error("settler plan: plots.keepRoads must be true or false");
  const wellRows = read(doc, "streets.wellRows");
  if (wellRows !== undefined && (typeof wellRows !== "number" || !Number.isInteger(wellRows) || wellRows < 1 || wellRows > 256)) throw new Error("settler plan: streets.wellRows must be a whole number from 1 to 256");
  const offsets = read(doc, "streets.offsets");
  if (!Array.isArray(offsets) || offsets[0] !== 0 || !offsets.every((v) => Number.isInteger(v))) {
    throw new Error("settler plan: streets.offsets must be whole numbers, the first of them 0");
  }
  const shapes = read(doc, "plots.shapes");
  if (shapes !== undefined && (!Array.isArray(shapes) || shapes.length === 0 || !shapes.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every((v) => Number.isInteger(v) && v > 0)))) {
    throw new Error("settler plan: plots.shapes must be a list of widths and heights");
  }
  const leastWater = read(doc, "plots.leastWater");
  if (leastWater !== undefined && (typeof leastWater !== "number" || !Number.isInteger(leastWater) || leastWater < 0 || leastWater > 1000)) throw new Error("settler plan: plots.leastWater must be a whole number from 0 to 1000");
  const moreRoads = read(doc, "plots.moreRoads");
  if (moreRoads !== undefined && (!Array.isArray(moreRoads) || !moreRoads.every((v) => Number.isInteger(v)))) throw new Error("settler plan: plots.moreRoads must be whole numbers");
  const moreDepth = read(doc, "plots.moreDepth");
  if (moreDepth !== undefined && (typeof moreDepth !== "number" || !Number.isInteger(moreDepth) || moreDepth < 1 || moreDepth > 256)) throw new Error("settler plan: plots.moreDepth must be a whole number from 1 to 256");
  const questions = read(doc, "questions");
  if (questions !== undefined && !(QUESTION_POLICIES as readonly unknown[]).includes(questions)) throw new Error(`settler plan: questions must be one of ${QUESTION_POLICIES.join(", ")}`);
  const trade = read(doc, "trade");
  if (trade !== undefined && !(TRADE_POLICIES as readonly unknown[]).includes(trade)) throw new Error(`settler plan: trade must be one of ${TRADE_POLICIES.join(", ")}`);
  const tradeKeep = read(doc, "tradeKeep");
  if (tradeKeep !== undefined && (typeof tradeKeep !== "number" || !Number.isInteger(tradeKeep) || tradeKeep < 0)) throw new Error("settler plan: tradeKeep must be a whole number from 0");
  if (read(doc, "purse") !== undefined) {
    for (const key of ["purse.hall", "purse.reckoner"]) if (typeof read(doc, key) !== "string") throw new Error(`settler plan: ${key} must be an id`);
    for (const key of ["purse.hallAtResidents", "purse.reckonerResidentsEach"]) {
      const value = read(doc, key);
      if (typeof value !== "number" || !Number.isInteger(value) || value < 1) throw new Error(`settler plan: ${key} must be a whole number from 1`);
    }
  }
  if (read(doc, "sectors") !== undefined) {
    const atLeast = read(doc, "sectors.whileHeld.atLeast");
    if (typeof read(doc, "sectors.whileHeld.good") !== "string") throw new Error("settler plan: sectors.whileHeld.good must be an id");
    if (typeof atLeast !== "number" || !Number.isInteger(atLeast) || atLeast < 0) throw new Error("settler plan: sectors.whileHeld.atLeast must be a whole number from 0");
    for (const key of ["sectors.first", "sectors.whenShort"]) {
      const list = read(doc, key);
      if (!Array.isArray(list) || !list.every((v) => typeof v === "string")) throw new Error(`settler plan: ${key} must be a list of ids`);
    }
  }
  const keep = read(doc, "purse.keepForWorks");
  if (keep !== undefined && (typeof keep !== "number" || !Number.isInteger(keep) || keep < 0)) throw new Error("settler plan: purse.keepForWorks must be a whole number from 0");
  const chains = read(doc, "chains");
  if (chains !== undefined) {
    if (!Array.isArray(chains)) throw new Error("settler plan: chains must be a list");
    chains.forEach((entry: unknown, k) => {
      if (typeof read(entry, "building") !== "string") throw new Error(`settler plan: chains[${String(k)}].building must be an id`);
      for (const key of ["byFields", "nearHomes"]) {
        const value = read(entry, key);
        if (value !== undefined && typeof value !== "boolean") throw new Error(`settler plan: chains[${String(k)}].${key} must be true or false`);
      }
      for (const key of ["atResidents", "residentsEach", "most"]) {
        const value = read(entry, key);
        if (typeof value !== "number" || !Number.isInteger(value) || value < 1) throw new Error(`settler plan: chains[${String(k)}].${key} must be a whole number from 1`);
      }
    });
  }
  if (read(doc, "budgetRuns") !== undefined) {
    const seeds = read(doc, "budgetRuns.seeds");
    const years = read(doc, "budgetRuns.years");
    if (!Array.isArray(seeds) || seeds.length < 3 || !seeds.every((seed) => typeof seed === "number" && Number.isInteger(seed) && seed >= 0)) throw new Error("settler plan: budgetRuns.seeds must be three seeds or more");
    if (typeof years !== "number" || !Number.isInteger(years) || years < 1) throw new Error("settler plan: budgetRuns.years must be a whole number from 1");
  }
  for (const [list, words, numbers] of [["crops", ["good"], ["atResidents", "residentsEach", "most"]], ["limits", ["building", "good"], ["limit"]]] as const) {
    const rows = read(doc, list);
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) throw new Error(`settler plan: ${list} must be a list`);
    rows.forEach((entry: unknown, k) => {
      for (const key of words) if (typeof read(entry, key) !== "string") throw new Error(`settler plan: ${list}[${String(k)}].${key} must be an id`);
      for (const key of numbers) {
        const value = read(entry, key);
        if (typeof value !== "number" || !Number.isInteger(value) || value < 1) throw new Error(`settler plan: ${list}[${String(k)}].${key} must be a whole number from 1`);
      }
      if (list === "crops" && typeof read(entry, "feeds") !== "boolean") throw new Error(`settler plan: crops[${String(k)}].feeds must be true or false`);
    });
  }
  if (read(doc, "lean") !== undefined) {
    const reserve = read(doc, "lean.reserve");
    if (typeof reserve !== "number" || !Number.isInteger(reserve) || reserve < 0) throw new Error("settler plan: lean.reserve must be a whole number from 0");
    if (typeof read(doc, "lean.fieldsFirst") !== "boolean") throw new Error("settler plan: lean.fieldsFirst must be true or false");
  }
  if (read(doc, "market") !== undefined) {
    if (!(REQUEST_POLICIES as readonly unknown[]).includes(read(doc, "market.requests"))) throw new Error(`settler plan: market.requests must be one of ${REQUEST_POLICIES.join(", ")}`);
    for (const [list, words, numbers] of [["market.routes", ["partner"], ["atResidents", "keeps"]], ["market.goods", ["good"], ["units", "perHundred", "atResidents"]]] as const) {
      const rows = read(doc, list);
      if (!Array.isArray(rows)) throw new Error(`settler plan: ${list} must be a list`);
      rows.forEach((entry: unknown, k) => {
        for (const key of words) if (typeof read(entry, key) !== "string") throw new Error(`settler plan: ${list}[${String(k)}].${key} must be an id`);
        for (const key of numbers) {
          const value = read(entry, key);
          if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new Error(`settler plan: ${list}[${String(k)}].${key} must be a whole number from 0`);
        }
        if (list === "market.goods" && !["import", "export"].includes(read(entry, "policy") as string)) throw new Error(`settler plan: ${list}[${String(k)}].policy must be "import" or "export"`);
      });
    }
  }
  if (read(doc, "streetsOfTheBest") !== undefined) {
    for (const key of ["garden", "paved"]) if (typeof read(doc, `streetsOfTheBest.${key}`) !== "string") throw new Error(`settler plan: streetsOfTheBest.${key} must be an id`);
    for (const key of ["atResidents", "homes", "keepForPaving", "pavedTiles"]) {
      const value = read(doc, `streetsOfTheBest.${key}`);
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new Error(`settler plan: streetsOfTheBest.${key} must be a whole number from 0`);
    }
  }
  if (read(doc, "wareOrder") !== undefined) {
    const keep = read(doc, "wareOrder.keep");
    if (!["all", "half", "none"].includes(read(doc, "wareOrder.answer") as string)) throw new Error('settler plan: wareOrder.answer must be "all", "half" or "none"');
    if (typeof keep !== "number" || !Number.isInteger(keep) || keep < 0) throw new Error("settler plan: wareOrder.keep must be a whole number from 0");
    const sends = read(doc, "wareOrder.sends");
    if (sends !== undefined && (!Array.isArray(sends) || !sends.every((v) => typeof v === "string"))) throw new Error("settler plan: wareOrder.sends must be a list of ids");
  }
  if (read(doc, "lots.withRings") !== undefined) {
    for (const key of ["lots.withRings.funds", "lots.withRings.vacancyBelow"]) {
      const value = read(doc, key);
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0) throw new Error(`settler plan: ${key} must be a whole number from 0`);
    }
  }
  for (const key of ["taxStep", "taxStepYears"]) {
    const value = read(doc, key);
    if (value !== undefined && (typeof value !== "number" || !Number.isInteger(value) || value < 0)) throw new Error(`settler plan: ${key} must be a whole number from 0`);
  }
  const careless = read(doc, "careless");
  if (careless !== undefined) {
    const maxPosts = read(doc, "careless.maxPosts");
    if (typeof careless !== "object" || careless === null) throw new Error("settler plan: careless must be an object");
    if (maxPosts !== undefined && (typeof maxPosts !== "number" || !Number.isInteger(maxPosts) || maxPosts < 0)) throw new Error("settler plan: careless.maxPosts must be a whole number from 0");
    const maxStalls = read(doc, "careless.maxStalls");
    if (maxStalls !== undefined && (typeof maxStalls !== "number" || !Number.isInteger(maxStalls) || maxStalls < 0)) throw new Error("settler plan: careless.maxStalls must be a whole number from 0");
    const fields = read(doc, "careless.fields");
    if (fields !== undefined && fields !== "edge" && fields !== "sure") throw new Error('settler plan: careless.fields must be "edge" or "sure"');
    const spree = read(doc, "careless.spree");
    if (spree !== undefined && spree !== "houses" && spree !== "paths") throw new Error('settler plan: careless.spree must be "houses" or "paths"');
    for (const key of ["postAtStreetEnd", "rebuild", "stallsOffAtHarvest", "peopleFirst"]) {
      const value = read(doc, `careless.${key}`);
      if (value !== undefined && typeof value !== "boolean") throw new Error(`settler plan: careless.${key} must be true or false`);
    }
  }
  const plan = doc as SettlerPlan;
  if (plan.site.rowMin > plan.site.rowMax) throw new Error("settler plan: site.rowMin is above site.rowMax");
  if (plan.streets.civicColumns > plan.streets.length - 4) throw new Error("settler plan: streets.civicColumns leaves no room for lots");
  return plan;
}
