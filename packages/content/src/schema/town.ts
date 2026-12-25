// Compiled types of data set 2 (roadmap M2-02): a town that makes things, pays its own way
// and wears a crown. They hang from the types in types.ts; a data set without these
// documents (mission 1) has null in their place. Plain, read-only data, indices as there.
import type { TextKey } from "./types";

/**
 * What a building or a road tile gives its surroundings (PRD FR-HOUS-09): `amount` on the
 * footprint, falling evenly to nothing beyond `reach` tiles. The same shape as the stamp that
 * sim-core systems/desirability reads.
 */
export interface StampDef {
  readonly amount: number;
  readonly reach: number;
}

/** Site rule (PRD FR-PROD-01): one of these must lie on the footprint or within `distance` tiles of it, diagonals as one. */
export interface SiteDef {
  /** Resource ids as maps name them (`MapDoc.resourceIds`); each is also the id of the good it gives. */
  readonly resources: readonly string[];
  /** Indices into `ContentDb.terrain`. */
  readonly terrain: readonly number[];
  readonly distance: number;
}

export interface GoodAmountDef {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  readonly units: number;
}

export interface RecipeDef {
  /** Working days of a cycle at full staff. */
  readonly cycleDays: number;
  /** Empty for a building that takes what the ground gives. */
  readonly inputs: readonly GoodAmountDef[];
  readonly output: GoodAmountDef;
}

export interface ProducerDef {
  /** The first is the default (PRD FR-PROD-07). */
  readonly recipes: readonly RecipeDef[];
  /** Units it holds of each input; 0 without inputs. */
  readonly inputRoom: number;
  /** Units it holds of what it made. */
  readonly outputRoom: number;
  readonly carters: number;
  /** Index into `ContentDb.walkers.kinds`. */
  readonly carterWalker: number;
}

export interface PavingDef {
  /** Index into `HousingDef.tiers`: a lived-in house of this tier or better must stand near. */
  readonly minTier: number;
  readonly radius: number;
}

export interface TownDef {
  /** Index into `ContentDb.buildings`: without this hall no tax is gathered. */
  readonly taxHall: number;
  /** Index into `ContentDb.services`: a house pays while this service's timer runs. */
  readonly taxService: number;
  /** One entry per `EconomyDef.taxStepsPercent`: monthly checks before a house rises, or -1 for "no house rises". */
  readonly riseDelayByTaxStep: readonly number[];
  /** True: a month's wages are counted on filled jobs. False: on the whole workforce. */
  readonly wagesForFilledJobsOnly: boolean;
  /** Mood part in place of the wage step's, until a month's wages are paid in full again. */
  readonly unpaidWagesMood: number;
  /** Whether field hands outside their season count as unemployed. */
  readonly seasonalHandsAreIdle: boolean;
  /** Index into `ContentDb.services`: a resident is in a healer's care while this service's timer of the house runs (`MoodDef.healedBonus`). */
  readonly healService: number;
  /** Indices into `ContentDb.buildings`, ascending: while none of the kind stands whole, its price is lent wherever the purse stands. */
  readonly lentWhenNone: readonly number[];
  /** Share of its output room at which a producer sends its carter. */
  readonly sendAtPercent: number;
  /** Share of its input room at or below which a workshop asks for more. */
  readonly askAtPercent: number;
  /** Food for so many months in store on the day of the Reading ... */
  readonly fullStoreMonths: number;
  /** ... lets so many more families a month come through the next year. */
  readonly fullStoreFamilies: number;
}

/** What a knot asks (PRD FR-MISS-06). A closed list: a new one needs a rule. */
export type KnotCondition =
  /** At least `percent` of the residents live in houses with water of `waterLevel` or better. */
  | { readonly kind: "water_share"; readonly waterLevel: number; readonly percent: number }
  /** At least `percent` of the residents live in houses that service reaches. */
  | { readonly kind: "service_share"; readonly service: number; readonly percent: number }
  /** No lived-in house stood without food in the last `months` months. */
  | { readonly kind: "no_empty_larder"; readonly months: number; /** Residents who had food at home at the end of each of them, in percent. */ readonly percent: number }
  /** Food in stores covers what the town eats in `months` months. */
  | { readonly kind: "food_in_store"; readonly months: number }
  /** Unemployment and shortage both under the warning levels of `LabourDef`. */
  | { readonly kind: "labour_in_balance" }
  /** The purse grew in each of the last `years` whole years. */
  | { readonly kind: "years_in_gain"; readonly years: number };

export interface StrandDef {
  readonly id: string;
  readonly nameKey: TextKey;
}

export interface KnotDef {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Index into `StrandsDef.strands`. */
  readonly strand: number;
  readonly condition: KnotCondition;
}

export interface StrandsDef {
  /** Monthly checks in a row a condition must hold before its knot is tied ... */
  readonly tieMonths: number;
  /** ... and must fail before a tied knot comes loose. */
  readonly looseMonths: number;
  readonly strands: readonly StrandDef[];
  /** Every knot, strand by strand in file order. */
  readonly knots: readonly KnotDef[];
}

/** Naveth's yearly order (PRD FR-TRAD-09): household ware, any mix of `goods`. */
export interface WareOrderDef {
  readonly goods: readonly number[];
  /** Year of the mission on whose first day the first order comes (2: after one whole turn of the year). */
  readonly fromYear: number;
  /** Index into `CalendarDef.months`: "send now" works until this month's last day. */
  readonly untilMonth: number;
  readonly firstUnits: number;
  readonly stepUnits: number;
  readonly mostUnits: number;
  readonly leastUnits: number;
  /** Paid per unit, in percent of the good's base price. */
  readonly pricePercent: number;
}

/** Families who come together, once: only as many as find a free place. */
export interface FamilyWaveDef {
  readonly families: number;
  /** The coming is announced at the month's end at which so many live here ... */
  readonly atResidents: number;
  /** ... and happens on the first day of a month, so many months later. */
  readonly leadMonths: number;
}

/** Reference values and bounds of closure lines B and C. Not game rules. */
export interface ClosureTownDef {
  /** One staffed workshop must supply at least so many residents with its good. */
  readonly minResidentsPerWorkshop: number;
  /** Buildings a town needs before a house pays the tax of tier 3 (line C4), as indices into `ContentDb.buildings`. */
  readonly firstTaxedHouse: readonly number[];
}
