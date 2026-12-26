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

/** Tools a site wears down while it works (PRD 8.3; decision D_hill_rules). No input of a cycle: without them it works on, slowly. */
export interface UpkeepDef {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  /** Units worn down in a year of work with every hand. */
  readonly perYear: number;
  /** Units it keeps in hand. */
  readonly room: number;
  /** Share of its pace that is left while it has none. */
  readonly withoutPercent: number;
}

/** What a service post uses up with every round (PRD 8.3; decision D_hill_rules). */
export interface ConsumesDef {
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  readonly units: number;
  /** Units it keeps in hand. */
  readonly room: number;
  /** Index into `ContentDb.services`: what a round gives that set out without the good, in place of the post's own service. */
  readonly without: number;
}

/** What lies in the ground of one tile of a resource, and how it grows back (PRD FR-PROD-05; decision D_hill_rules). */
export interface DepositDef {
  /** Resource id as maps name it; also the id of the good. A resource without an entry never runs out. */
  readonly resource: string;
  /** Index into `ContentDb.goods`. */
  readonly good: number;
  /** Units in an untouched tile. */
  readonly perTile: number;
  /** A tile that is not full gains one unit every so many months, unless a building covers it; 0 = never. */
  readonly regrowMonths: number;
}

export interface DepositsDef {
  /** A site is said to run low while less is left in its reach than it takes in so many years. */
  readonly lowYears: number;
  readonly kinds: readonly DepositDef[];
}

export interface ProducerDef {
  /** The first is the default (PRD FR-PROD-07). */
  readonly recipes: readonly RecipeDef[];
  /** Units it holds of each input; 0 without inputs. */
  readonly inputRoom: number;
  /** Units it holds of what it made. */
  readonly outputRoom: number;
  /** Null for a building that wears no tools. */
  readonly upkeep: UpkeepDef | null;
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
  /** Months of bread beyond the next harvest that "all" of a caravan's shop does not sell (sim-core, systems/mission/deal.ts). */
  readonly saleReserveMonths: number;
}

/** Wear and collapse (PRD FR-RISK-01, 02, 04). The mark, the full value and the price of rebuilding are RiskDef's. */
export interface WearDef {
  /** Index into `ContentDb.services`: the service whose walker sets the wear of what it passes back to 0. */
  readonly service: number;
  /** Per building kind: points of wear a month; 0 for a kind that never wears. */
  readonly risePerMonth: readonly number[];
  /** Monthly chance that a building at `RiskDef.eventAt` comes down. */
  readonly collapseChancePercent: number;
}

/** The health of a town and sickness (PRD FR-RISK-06, 07). The healer's service is `TownDef.healService`. */
export interface HealthDef {
  /** Points of each part of the score when it is as good as it can be; they sum to 100. */
  readonly healerPoints: number;
  readonly waterPoints: number;
  readonly foodPoints: number;
  readonly roomPoints: number;
  /** The water level and the number of food kinds that bring the full points. */
  readonly goodWaterLevel: number;
  readonly goodFoodKinds: number;
  /** Free places, in percent of all, that bring the full points for room. */
  readonly roomPercent: number;
  /** A month that ends with a score below this counts towards sickness ... */
  readonly sickBelow: number;
  /** ... which may begin once so many in a row have ended. */
  readonly noticeMonths: number;
  /** Chance at a month's check that a house without a healer's care falls sick. */
  readonly sickChancePercent: number;
  readonly sickDays: number;
  /** Days a healer's first visit takes off the sickness. */
  readonly visitSavesDays: number;
  /** Share of the residents who leave at the end when no healer came. */
  readonly leavePercent: number;
  /** The most lived-in houses that are sick at once, in percent. */
  readonly maxSickPercent: number;
  /** Chance per touching house without care per day, in thousandths. */
  readonly spreadPerThousand: number;
}

/** Families leave a town they are unhappy in (PRD FR-RISK-09). */
export interface DiscontentDef {
  /** A month that begins with a mood below this counts ... */
  readonly belowMood: number;
  /** ... and families leave from the so manieth in a row on. */
  readonly noticeMonths: number;
  /** Residents who leave in a month at mood 0, in percent; in a straight line to none at `belowMood`. */
  readonly leavePercentAtZero: number;
}

export interface TownRiskDef {
  readonly wear: WearDef;
  readonly health: HealthDef;
  readonly discontent: DiscontentDef;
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
  | { readonly kind: "years_in_gain"; readonly years: number }
  /** Every Keeper who has arrived has asked at least once and has `cords` or more. */
  | { readonly kind: "keepers_heard"; readonly cords: number }
  /** At least `kinds` different crafted goods or luxuries were made in the town in the last `months` months. */
  | { readonly kind: "crafts_made"; readonly kinds: number; readonly months: number };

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
